import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { storage } from "@/lib/storage";
import { Role } from "@prisma/client";

const MAX_UPLOAD_BYTES = 512 * 1024; // 512KB cap (client compresses to <100KB WebP)

function detectImageExtension(
  buf: Buffer
): "webp" | "jpg" | "png" | null {
  if (buf.length < 12) return null;
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpg";
  }
  // PNG: 89 50 4E 47
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return "png";
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const { errorResponse } = await requireSession([
      Role.AGENT,
      Role.HOSTEL_MANAGER,
      Role.ADMIN,
    ]);
    if (errorResponse) return errorResponse;

    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Image file is required" },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          error:
            "Image size must be under 512KB. Please use compressed WebP photos.",
        },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const ext = detectImageExtension(buffer);
    if (!ext) {
      return NextResponse.json(
        { error: "Unsupported image format. Upload WebP, JPEG, or PNG." },
        { status: 400 }
      );
    }

    const saved = await storage.saveRoomPhoto(buffer, ext);

    return NextResponse.json({
      success: true,
      url: saved.url,
      bytes: buffer.length,
    });
  } catch (error) {
    console.error("Room Photo Upload Error:", error);
    return NextResponse.json(
      { error: "Failed to upload photo" },
      { status: 500 }
    );
  }
}
