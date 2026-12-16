"use client";

import { useRef, useState } from "react";
import { compressImageToWebP } from "@/lib/image-compress";
import { AppIcon } from "@/components/AppIcon";

interface PhotoUploadFieldProps {
  photos: string[];
  onChange: (nextPhotos: string[]) => void;
  fallbackUrlInput: string;
  onFallbackUrlChange: (val: string) => void;
  maxPhotos?: number;
}

export function PhotoUploadField({
  photos,
  onChange,
  fallbackUrlInput,
  onFallbackUrlChange,
  maxPhotos = 5,
}: PhotoUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorNote, setErrorNote] = useState<string | null>(null);

  const handleFilesSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, maxPhotos - photos.length);
    const batch = files.slice(0, remainingSlots);
    if (batch.length === 0) {
      setErrorNote(`Maximum of ${maxPhotos} photos reached.`);
      return;
    }

    setErrorNote(null);
    setUploading(true);
    const uploadedUrls: string[] = [];
    let lastSavings = "";

    try {
      for (const file of batch) {
        const { file: webpFile, originalBytes, compressedBytes } =
          await compressImageToWebP(file, 100 * 1024, 1280);

        const formData = new FormData();
        formData.append("file", webpFile);

        const res = await fetch("/api/uploads/room-photo", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (!res.ok || !data.url) {
          throw new Error(data.error || "Upload failed");
        }

        uploadedUrls.push(data.url);
        const origKb = Math.round(originalBytes / 1024);
        const compKb = Math.round(compressedBytes / 1024);
        lastSavings = `Compressed ${origKb}KB → ${compKb}KB WebP`;
      }

      onChange([...photos, ...uploadedUrls]);
      if (lastSavings) setStatusNote(lastSavings);
    } catch (err: unknown) {
      setErrorNote(
        err instanceof Error ? err.message : "Could not upload photo."
      );
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleRemove = (idx: number) => {
    onChange(photos.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-bold text-on-surface">
          Room Photos ({photos.length}/{maxPhotos})
        </label>
        <span className="text-[11px] font-medium text-secondary">
          Auto-compressed to &lt;100KB WebP
        </span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFilesSelected}
        className="hidden"
      />

      <button
        type="button"
        disabled={uploading || photos.length >= maxPhotos}
        onClick={() => inputRef.current?.click()}
        className="w-full py-2.5 px-3 rounded-xl border-2 border-dashed border-outline-variant hover:border-secondary bg-surface-container-low hover:bg-secondary-container/20 text-xs font-semibold text-on-surface flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
      >
        <AppIcon
          name={uploading ? "progress_activity" : "photo_library"}
          className={`text-[16px] text-secondary ${
            uploading ? "animate-spin" : ""
          }`}
        />
        <span>
          {uploading
            ? "Compressing & uploading WebP…"
            : photos.length >= maxPhotos
            ? `Maximum ${maxPhotos} photos added`
            : "Tap to capture or upload room photos"}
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

      {photos.length > 0 && (
        <div className="grid grid-cols-4 gap-2">
          {photos.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className="relative aspect-square rounded-lg overflow-hidden border border-surface-container bg-surface-container"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={url}
                alt={`Uploaded room ${idx + 1}`}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => handleRemove(idx)}
                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-primary-container/85 text-on-primary text-[10px] font-bold flex items-center justify-center cursor-pointer"
                aria-label="Remove photo"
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
          placeholder="Or paste image URL (optional)"
          className="w-full p-2.5 rounded-xl border border-surface-container text-xs text-on-surface bg-surface-container-low focus:bg-surface-container-lowest focus:outline-none focus:border-secondary"
        />
      </div>
    </div>
  );
}
