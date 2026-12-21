"use client";

import { useRef, useState } from "react";
import { AppIcon } from "@/components/AppIcon";

const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
const ALLOWED_VIDEO_EXTENSIONS = /\.(mp4|webm|mov)$/i;

interface VideoUploadFieldProps {
  videos: string[];
  onChange: (nextVideos: string[]) => void;
  fallbackUrlInput: string;
  onFallbackUrlChange: (val: string) => void;
  maxVideos?: number;
}

function resolveVideoExtension(file: File): "mp4" | "webm" | "mov" | null {
  const nameMatch = /\.([a-z0-9]+)$/i.exec(file.name);
  const ext = nameMatch?.[1]?.toLowerCase();
  if (ext === "mp4" || ext === "webm" || ext === "mov") return ext;
  if (file.type === "video/webm") return "webm";
  if (file.type === "video/quicktime") return "mov";
  if (file.type === "video/mp4") return "mp4";
  return null;
}

function uploadViaProxy(
  file: File,
  onProgress: (percent: number) => void
): Promise<{ url: string; bytes: number }> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append("file", file);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/uploads/room-video");

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300 && data.url) {
          resolve({ url: data.url, bytes: data.bytes ?? file.size });
        } else {
          reject(new Error(data.error || "Video upload failed"));
        }
      } catch {
        reject(new Error("Unexpected server response during video upload"));
      }
    };

    xhr.onerror = () => {
      reject(new Error("Network error while uploading video"));
    };

    xhr.send(formData);
  });
}

function uploadDirectToStorage(
  file: File,
  uploadUrl: string,
  publicUrl: string,
  contentType: string,
  onProgress: (percent: number) => void
): Promise<{ url: string; bytes: number }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    xhr.setRequestHeader("Content-Type", contentType);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve({ url: publicUrl, bytes: file.size });
      } else {
        reject(new Error(`Direct video upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => {
      reject(
        new Error(
          "Network or CORS error while uploading video directly to storage."
        )
      );
    };

    xhr.send(file);
  });
}

async function uploadVideoFile(
  file: File,
  onProgress: (percent: number) => void
): Promise<{ url: string; bytes: number }> {
  const extension = resolveVideoExtension(file);
  if (!extension) {
    throw new Error("Unsupported video format. Upload MP4, WebM, or MOV.");
  }

  const presignRes = await fetch("/api/uploads/room-video/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ extension, size: file.size }),
  });

  if (presignRes.ok) {
    const data = await presignRes.json();
    if (data.mode === "presigned" && data.uploadUrl && data.url) {
      return uploadDirectToStorage(
        file,
        data.uploadUrl,
        data.url,
        data.contentType || `video/${extension === "mov" ? "quicktime" : extension}`,
        onProgress
      );
    }
    if (data.mode === "proxy") {
      return uploadViaProxy(file, onProgress);
    }
  } else {
    const errData = await presignRes.json().catch(() => ({}));
    throw new Error(errData.error || "Could not prepare video upload.");
  }

  return uploadViaProxy(file, onProgress);
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

export function VideoUploadField({
  videos,
  onChange,
  fallbackUrlInput,
  onFallbackUrlChange,
  maxVideos = 4,
}: VideoUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorNote, setErrorNote] = useState<string | null>(null);

  const handleFilesSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, maxVideos - videos.length);
    const batch = files.slice(0, remainingSlots);
    if (batch.length === 0) {
      setErrorNote(`Maximum of ${maxVideos} videos reached.`);
      return;
    }

    setErrorNote(null);
    setStatusNote(null);
    setUploading(true);
    const uploadedUrls: string[] = [];
    let lastUploadedSummary = "";

    try {
      for (let i = 0; i < batch.length; i++) {
        const file = batch[i];
        const hasAllowedType =
          file.type.startsWith("video/") ||
          ALLOWED_VIDEO_EXTENSIONS.test(file.name);

        if (!hasAllowedType) {
          throw new Error("Unsupported video format. Upload MP4, WebM, or MOV.");
        }

        if (file.size === 0 || file.size > MAX_VIDEO_BYTES) {
          throw new Error(
            `"${file.name}" exceeds the 25MB limit (${formatMb(file.size)}). Record a shorter walkthrough clip.`
          );
        }

        setUploadPercent(0);
        const result = await uploadVideoFile(file, (pct) => {
          setUploadPercent(pct);
        });
        uploadedUrls.push(result.url);
        lastUploadedSummary = `Uploaded ${file.name} (${formatMb(result.bytes)})`;
      }

      onChange([...videos, ...uploadedUrls]);
      if (lastUploadedSummary) setStatusNote(lastUploadedSummary);
    } catch (err: unknown) {
      if (uploadedUrls.length > 0) {
        onChange([...videos, ...uploadedUrls]);
      }
      setErrorNote(
        err instanceof Error ? err.message : "Could not upload video."
      );
    } finally {
      setUploading(false);
      setUploadPercent(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleRemove = (idx: number) => {
    onChange(videos.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-bold text-on-surface">
          Walkthrough Videos ({videos.length}/{maxVideos})
        </label>
        <span className="text-[11px] font-medium text-secondary">
          MP4, WebM, or MOV · Max 25MB
        </span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        multiple
        onChange={handleFilesSelected}
        className="hidden"
      />

      <button
        type="button"
        disabled={uploading || videos.length >= maxVideos}
        onClick={() => inputRef.current?.click()}
        className="w-full py-2.5 px-3 rounded-xl border-2 border-dashed border-outline-variant hover:border-secondary bg-surface-container-low hover:bg-secondary-container/20 text-xs font-semibold text-on-surface flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
      >
        <AppIcon
          name={uploading ? "progress_activity" : "videocam"}
          className={`text-[16px] text-secondary ${
            uploading ? "animate-spin" : ""
          }`}
        />
        <span>
          {uploading
            ? `Uploading walkthrough video${
                uploadPercent !== null ? ` (${uploadPercent}%)` : ""
              }…`
            : videos.length >= maxVideos
            ? `Maximum ${maxVideos} videos added`
            : "Tap to record or upload room video"}
        </span>
      </button>

      {statusNote && (
        <p className="text-[11px] font-medium text-on-secondary-container">
          ✓ {statusNote}
        </p>
      )}
      {errorNote && (
        <p className="text-[11px] font-medium text-error">{errorNote}</p>
      )}

      {videos.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {videos.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className="relative aspect-video rounded-lg overflow-hidden border border-surface-container bg-primary"
            >
              <video
                src={url}
                controls
                muted
                playsInline
                preload="metadata"
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => handleRemove(idx)}
                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-primary-container/85 text-on-primary text-[10px] font-bold flex items-center justify-center cursor-pointer"
                aria-label="Remove video"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      <div>
        <input
          type="text"
          value={fallbackUrlInput}
          onChange={(e) => onFallbackUrlChange(e.target.value)}
          placeholder="Or paste walkthrough video URL (optional)"
          className="w-full p-2.5 rounded-xl border border-surface-container text-xs text-on-surface bg-surface-container-low focus:bg-surface-container-lowest focus:outline-none focus:border-secondary"
        />
      </div>
    </div>
  );
}
