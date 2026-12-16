"use client";

export interface CompressedPhotoResult {
  file: File;
  originalBytes: number;
  compressedBytes: number;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.src = objectUrl;
  });
}

/**
 * Compresses an uploaded mobile/desktop image client-side into a WebP file under maxBytes (default 100KB).
 */
export async function compressImageToWebP(
  inputFile: File,
  maxBytes = 100 * 1024,
  maxDimension = 1280
): Promise<CompressedPhotoResult> {
  const originalBytes = inputFile.size;
  const img = await loadImageFromFile(inputFile);

  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  if (width > maxDimension || height > maxDimension) {
    const scale = Math.min(maxDimension / width, maxDimension / height);
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
  }

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return { file: inputFile, originalBytes, compressedBytes: originalBytes };
  }

  let bestBlob: Blob | null = null;
  const qualities = [0.82, 0.7, 0.58, 0.45, 0.35];

  for (const scaleFactor of [1, 0.75]) {
    const targetW = Math.max(320, Math.round(width * scaleFactor));
    const targetH = Math.max(240, Math.round(height * scaleFactor));
    canvas.width = targetW;
    canvas.height = targetH;
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    for (const q of qualities) {
      const blob = await canvasToBlob(canvas, "image/webp", q);
      if (!blob) continue;
      bestBlob = blob;
      if (blob.size <= maxBytes) {
        const baseName = inputFile.name.replace(/\.[^.]+$/, "") || "room";
        const compressedFile = new File([blob], `${baseName}.webp`, {
          type: "image/webp",
        });
        return {
          file: compressedFile,
          originalBytes,
          compressedBytes: compressedFile.size,
        };
      }
    }
  }

  if (bestBlob) {
    const baseName = inputFile.name.replace(/\.[^.]+$/, "") || "room";
    const fallbackFile = new File([bestBlob], `${baseName}.webp`, {
      type: "image/webp",
    });
    return {
      file: fallbackFile,
      originalBytes,
      compressedBytes: fallbackFile.size,
    };
  }

  return { file: inputFile, originalBytes, compressedBytes: originalBytes };
}
