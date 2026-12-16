import { NextRequest, NextResponse } from "next/server";
import { storage } from "@/lib/storage";

const SAFE_FILENAME_RE = /^[0-9a-f-]{10,64}\.(webp|jpg|png|mp4|webm|mov)$/i;

const CONTENT_TYPES: Record<string, string> = {
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
};

function resolveContentType(filename: string): string {
  const lower = filename.toLowerCase();
  for (const [ext, mime] of Object.entries(CONTENT_TYPES)) {
    if (lower.endsWith(ext)) return mime;
  }
  return "application/octet-stream";
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ filename: string }> }
) {
  const { filename } = await params;

  if (!SAFE_FILENAME_RE.test(filename)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const meta = await storage.statRoomMedia(filename);
  if (!meta) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const contentType = resolveContentType(filename);
  const totalBytes = meta.totalBytes;
  const rangeHeader = req.headers.get("range");

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
    if (!match || (!match[1] && !match[2])) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${totalBytes}` },
      });
    }

    let start: number;
    let end: number;

    if (!match[1]) {
      // Suffix byte range: bytes=-<length>
      const suffixLength = Number.parseInt(match[2], 10);
      if (Number.isNaN(suffixLength) || suffixLength <= 0) {
        return new NextResponse(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${totalBytes}` },
        });
      }
      start = Math.max(0, totalBytes - suffixLength);
      end = totalBytes - 1;
    } else {
      start = Number.parseInt(match[1], 10);
      end = match[2]
        ? Math.min(Number.parseInt(match[2], 10), totalBytes - 1)
        : totalBytes - 1;
    }

    if (
      Number.isNaN(start) ||
      Number.isNaN(end) ||
      start < 0 ||
      start >= totalBytes ||
      end < start
    ) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${totalBytes}` },
      });
    }

    const chunkStream = await storage.readRoomMediaStream(filename, { start, end });
    if (!chunkStream) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return new NextResponse(chunkStream.stream, {
      status: 206,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(chunkStream.contentLength),
        "Content-Range": `bytes ${chunkStream.start}-${chunkStream.end}/${totalBytes}`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  }

  const fullStream = await storage.readRoomMediaStream(filename);
  if (!fullStream) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return new NextResponse(fullStream.stream, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(fullStream.totalBytes),
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
