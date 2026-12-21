import fsNode from "fs";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

export type PhotoExtension = "webp" | "jpg" | "png";
export type VideoExtension = "mp4" | "webm" | "mov";
export type MediaExtension = PhotoExtension | VideoExtension;

export interface SavedMediaResult {
  filename: string;
  url: string;
}

export interface MediaMetadata {
  totalBytes: number;
}

export interface MediaStreamResult {
  stream: ReadableStream<Uint8Array>;
  totalBytes: number;
  contentLength: number;
  start: number;
  end: number;
  isPartial: boolean;
}

export interface PresignedUploadResult {
  uploadUrl: string;
  url: string;
  filename: string;
  contentType: string;
  expiresInSeconds: number;
}

export interface StorageAdapter {
  saveRoomPhoto(buffer: Buffer, extension: PhotoExtension): Promise<SavedMediaResult>;
  saveRoomVideo(buffer: Buffer, extension: VideoExtension): Promise<SavedMediaResult>;
  createPresignedVideoUpload(
    extension: VideoExtension,
    expiresInSeconds?: number
  ): Promise<PresignedUploadResult | null>;
  readRoomPhoto(filename: string): Promise<Buffer | null>;
  readRoomMedia(filename: string): Promise<Buffer | null>;
  statRoomMedia(filename: string): Promise<MediaMetadata | null>;
  readRoomMediaStream(
    filename: string,
    range?: { start: number; end: number }
  ): Promise<MediaStreamResult | null>;
}

const LOCAL_UPLOAD_ROOT = path.join(process.cwd(), "uploads", "rooms");

const MEDIA_CONTENT_TYPES: Record<MediaExtension, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  png: "image/png",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

function nodeReadStreamToWeb(nodeStream: fsNode.ReadStream): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      nodeStream.on("data", (chunk: Buffer | string) => {
        const bytes = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
        controller.enqueue(new Uint8Array(bytes));
      });
      nodeStream.on("end", () => {
        controller.close();
      });
      nodeStream.on("error", (err) => {
        controller.error(err);
      });
    },
    cancel() {
      nodeStream.destroy();
    },
  });
}

function getMissingStorageEnvVars(): string[] {
  const required = [
    "STORAGE_BUCKET",
    "STORAGE_ENDPOINT",
    "STORAGE_ACCESS_KEY_ID",
    "STORAGE_SECRET_ACCESS_KEY",
  ] as const;
  return required.filter((key) => !process.env[key]?.trim());
}

class LocalDiskStorageAdapter implements StorageAdapter {
  private async saveRoomAsset(
    buffer: Buffer,
    extension: MediaExtension
  ): Promise<SavedMediaResult> {
    const isProductionOrVercel =
      process.env.VERCEL === "1" || process.env.NODE_ENV === "production";
    const allowLocalDisk = process.env.ALLOW_LOCAL_DISK_STORAGE === "true";
    if (isProductionOrVercel && !allowLocalDisk) {
      const missing = getMissingStorageEnvVars();
      throw new Error(
        `Cloud object storage is required in production. Missing environment variables: ${missing.join(", ")}.`
      );
    }

    await fs.mkdir(LOCAL_UPLOAD_ROOT, { recursive: true });
    const filename = `${crypto.randomUUID()}.${extension}`;
    const fullPath = path.join(LOCAL_UPLOAD_ROOT, filename);
    await fs.writeFile(fullPath, buffer);
    return {
      filename,
      url: `/api/uploads/${filename}`,
    };
  }

  saveRoomPhoto(buffer: Buffer, extension: PhotoExtension) {
    return this.saveRoomAsset(buffer, extension);
  }

  saveRoomVideo(buffer: Buffer, extension: VideoExtension) {
    return this.saveRoomAsset(buffer, extension);
  }

  async createPresignedVideoUpload(): Promise<PresignedUploadResult | null> {
    const isProductionOrVercel =
      process.env.VERCEL === "1" || process.env.NODE_ENV === "production";
    const allowLocalDisk = process.env.ALLOW_LOCAL_DISK_STORAGE === "true";
    if (isProductionOrVercel && !allowLocalDisk) {
      const missing = getMissingStorageEnvVars();
      throw new Error(
        `Cloud object storage is required in production. Missing environment variables: ${missing.join(", ")}.`
      );
    }
    return null;
  }

  async readRoomMedia(filename: string): Promise<Buffer | null> {
    const safeName = path.basename(filename);
    const fullPath = path.join(LOCAL_UPLOAD_ROOT, safeName);
    try {
      return await fs.readFile(fullPath);
    } catch {
      return null;
    }
  }

  readRoomPhoto(filename: string): Promise<Buffer | null> {
    return this.readRoomMedia(filename);
  }

  async statRoomMedia(filename: string): Promise<MediaMetadata | null> {
    const safeName = path.basename(filename);
    const fullPath = path.join(LOCAL_UPLOAD_ROOT, safeName);
    try {
      const stat = await fs.stat(fullPath);
      return { totalBytes: stat.size };
    } catch {
      return null;
    }
  }

  async readRoomMediaStream(
    filename: string,
    range?: { start: number; end: number }
  ): Promise<MediaStreamResult | null> {
    const safeName = path.basename(filename);
    const fullPath = path.join(LOCAL_UPLOAD_ROOT, safeName);
    let totalBytes: number;
    try {
      const stat = await fs.stat(fullPath);
      totalBytes = stat.size;
    } catch {
      return null;
    }

    const start = range ? range.start : 0;
    const end = range ? Math.min(range.end, totalBytes - 1) : Math.max(0, totalBytes - 1);
    const nodeStream =
      totalBytes === 0
        ? fsNode.createReadStream(fullPath)
        : fsNode.createReadStream(fullPath, { start, end });

    return {
      stream: nodeReadStreamToWeb(nodeStream),
      totalBytes,
      contentLength: totalBytes === 0 ? 0 : end - start + 1,
      start,
      end,
      isPartial: Boolean(range),
    };
  }
}

function encodeRfc3986(str: string): string {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

class S3CompatibleStorageAdapter implements StorageAdapter {
  constructor(
    private readonly config: {
      bucket: string;
      endpoint: string;
      region: string;
      accessKeyId: string;
      secretAccessKey: string;
      publicBaseUrl?: string;
    }
  ) {}

  private signRequest(
    method: "PUT" | "GET" | "HEAD",
    key: string,
    payload: Buffer | string,
    contentType?: string
  ): { url: string; headers: Record<string, string> } {
    const endpointUrl = new URL(this.config.endpoint);
    const objectPath = `/${this.config.bucket}/${key}`;
    const targetUrl = `${endpointUrl.origin}${objectPath}`;

    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = sha256Hex(payload);

    const headersToSign: Record<string, string> = {
      host: endpointUrl.host,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
    };
    if (contentType) {
      headersToSign["content-type"] = contentType;
    }

    const sortedKeys = Object.keys(headersToSign).sort();
    const canonicalHeaders = sortedKeys
      .map((k) => `${k}:${headersToSign[k]}\n`)
      .join("");
    const signedHeaders = sortedKeys.join(";");

    const canonicalRequest = [
      method,
      objectPath,
      "",
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join("\n");

    const credentialScope = `${dateStamp}/${this.config.region}/s3/aws4_request`;
    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join("\n");

    const kDate = hmacSha256(
      `AWS4${this.config.secretAccessKey}`,
      dateStamp
    );
    const kRegion = hmacSha256(kDate, this.config.region);
    const kService = hmacSha256(kRegion, "s3");
    const kSigning = hmacSha256(kService, "aws4_request");
    const signature = crypto
      .createHmac("sha256", kSigning)
      .update(stringToSign)
      .digest("hex");

    const authorization = `AWS4-HMAC-SHA256 Credential=${this.config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    return {
      url: targetUrl,
      headers: {
        ...headersToSign,
        Authorization: authorization,
      },
    };
  }

  private async saveRoomAsset(
    buffer: Buffer,
    extension: MediaExtension
  ): Promise<SavedMediaResult> {
    const filename = `${crypto.randomUUID()}.${extension}`;
    const objectKey = `rooms/${filename}`;
    const contentType = MEDIA_CONTENT_TYPES[extension];

    const signed = this.signRequest("PUT", objectKey, buffer, contentType);
    const res = await fetch(signed.url, {
      method: "PUT",
      headers: signed.headers,
      body: new Uint8Array(buffer),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Cloud storage upload failed (${res.status}): ${errText}`);
    }

    const publicBase = this.config.publicBaseUrl?.replace(/\/$/, "");
    return {
      filename,
      url: publicBase ? `${publicBase}/${objectKey}` : `/api/uploads/${filename}`,
    };
  }

  saveRoomPhoto(buffer: Buffer, extension: PhotoExtension) {
    return this.saveRoomAsset(buffer, extension);
  }

  saveRoomVideo(buffer: Buffer, extension: VideoExtension) {
    return this.saveRoomAsset(buffer, extension);
  }

  async createPresignedVideoUpload(
    extension: VideoExtension,
    expiresInSeconds = 300
  ): Promise<PresignedUploadResult> {
    const endpointUrl = new URL(this.config.endpoint);
    const filename = `${crypto.randomUUID()}.${extension}`;
    const objectKey = `rooms/${filename}`;
    const objectPath = `/${this.config.bucket}/${objectKey}`;
    const contentType = MEDIA_CONTENT_TYPES[extension];

    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const credentialScope = `${dateStamp}/${this.config.region}/s3/aws4_request`;

    const queryParams: Array<[string, string]> = [
      ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
      ["X-Amz-Credential", `${this.config.accessKeyId}/${credentialScope}`],
      ["X-Amz-Date", amzDate],
      ["X-Amz-Expires", String(expiresInSeconds)],
      ["X-Amz-SignedHeaders", "host"],
    ];

    const canonicalQueryString = queryParams
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
      .join("&");

    const canonicalRequest = [
      "PUT",
      objectPath,
      canonicalQueryString,
      `host:${endpointUrl.host}\n`,
      "host",
      "UNSIGNED-PAYLOAD",
    ].join("\n");

    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join("\n");

    const kDate = hmacSha256(
      `AWS4${this.config.secretAccessKey}`,
      dateStamp
    );
    const kRegion = hmacSha256(kDate, this.config.region);
    const kService = hmacSha256(kRegion, "s3");
    const kSigning = hmacSha256(kService, "aws4_request");
    const signature = crypto
      .createHmac("sha256", kSigning)
      .update(stringToSign)
      .digest("hex");

    const uploadUrl = `${endpointUrl.origin}${objectPath}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
    const publicBase = this.config.publicBaseUrl?.replace(/\/$/, "");

    return {
      uploadUrl,
      url: publicBase ? `${publicBase}/${objectKey}` : `/api/uploads/${filename}`,
      filename,
      contentType,
      expiresInSeconds,
    };
  }

  async readRoomMedia(filename: string): Promise<Buffer | null> {
    const safeName = path.basename(filename);
    const objectKey = `rooms/${safeName}`;
    const signed = this.signRequest("GET", objectKey, "");
    try {
      const res = await fetch(signed.url, { headers: signed.headers });
      if (!res.ok) return null;
      return Buffer.from(await res.arrayBuffer());
    } catch {
      return null;
    }
  }

  readRoomPhoto(filename: string): Promise<Buffer | null> {
    return this.readRoomMedia(filename);
  }

  async statRoomMedia(filename: string): Promise<MediaMetadata | null> {
    const safeName = path.basename(filename);
    const objectKey = `rooms/${safeName}`;
    const signed = this.signRequest("HEAD", objectKey, "");
    try {
      const res = await fetch(signed.url, {
        method: "HEAD",
        headers: signed.headers,
      });
      if (!res.ok) return null;
      const len = Number.parseInt(res.headers.get("content-length") || "0", 10);
      if (Number.isNaN(len)) return null;
      return { totalBytes: len };
    } catch {
      return null;
    }
  }

  async readRoomMediaStream(
    filename: string,
    range?: { start: number; end: number }
  ): Promise<MediaStreamResult | null> {
    const safeName = path.basename(filename);
    const objectKey = `rooms/${safeName}`;
    const signed = this.signRequest("GET", objectKey, "");
    const headers: Record<string, string> = { ...signed.headers };
    if (range) {
      headers.Range = `bytes=${range.start}-${range.end}`;
    }

    try {
      const res = await fetch(signed.url, { headers });
      if (!res.ok || !res.body) return null;

      const contentLength = Number.parseInt(
        res.headers.get("content-length") || "0",
        10
      );
      const contentRange = res.headers.get("content-range");
      let totalBytes = contentLength;
      if (contentRange) {
        const totalMatch = /\/(\d+)$/.exec(contentRange);
        if (totalMatch) {
          totalBytes = Number.parseInt(totalMatch[1], 10);
        }
      }

      const start = range ? range.start : 0;
      const end = range
        ? Math.min(range.end, totalBytes - 1)
        : Math.max(0, totalBytes - 1);

      return {
        stream: res.body,
        totalBytes,
        contentLength: contentLength || (totalBytes === 0 ? 0 : end - start + 1),
        start,
        end,
        isPartial: Boolean(range) && res.status === 206,
      };
    } catch {
      return null;
    }
  }
}

function resolveStorageAdapter(): StorageAdapter {
  const bucket = process.env.STORAGE_BUCKET?.trim();
  const endpoint = process.env.STORAGE_ENDPOINT?.trim();
  const accessKeyId = process.env.STORAGE_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.STORAGE_SECRET_ACCESS_KEY?.trim();

  if (bucket && endpoint && accessKeyId && secretAccessKey) {
    return new S3CompatibleStorageAdapter({
      bucket,
      endpoint,
      region: process.env.STORAGE_REGION?.trim() || "auto",
      accessKeyId,
      secretAccessKey,
      publicBaseUrl: process.env.STORAGE_PUBLIC_BASE_URL?.trim(),
    });
  }

  return new LocalDiskStorageAdapter();
}

export const storage: StorageAdapter = resolveStorageAdapter();
