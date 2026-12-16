import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { storage, VideoExtension } from "@/lib/storage";
import { Role } from "@prisma/client";

const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25MB cap for short walkthrough clips

const MP4_FTYP_BRANDS = new Set([
  "isom",
  "iso2",
  "iso3",
  "iso4",
  "iso5",
  "iso6",
  "mp41",
  "mp42",
  "avc1",
  "hvc1",
  "hev1",
  "M4V ",
  "m4v ",
  "3gp4",
  "3gp5",
  "3gp6",
  "3g2a",
  "MSNV",
  "dash",
  "f4v ",
]);

const LEGACY_MOV_ATOMS = new Set(["moov", "mdat", "wide", "free", "skip"]);

function detectVideoExtension(buf: Buffer): VideoExtension | null {
  if (buf.length < 12) return null;

  // WebM (EBML header: 1A 45 DF A3 + "webm" doctype within first 64 bytes)
  if (
    buf[0] === 0x1a &&
    buf[1] === 0x45 &&
    buf[2] === 0xdf &&
    buf[3] === 0xa3
  ) {
    const headerSlice = buf
      .subarray(0, Math.min(buf.length, 64))
      .toString("latin1")
      .toLowerCase();
    if (headerSlice.includes("webm")) {
      return "webm";
    }
  }

  // ISO Base Media File Format (MP4 / QuickTime MOV)
  const atomType = buf.subarray(4, 8).toString("ascii");
  if (atomType === "ftyp") {
    const brand = buf.subarray(8, 12).toString("ascii");
    if (brand === "qt  ") {
      return "mov";
    }
    if (MP4_FTYP_BRANDS.has(brand)) {
      return "mp4";
    }
    return null;
  }

  // Legacy QuickTime MOV without leading ftyp atom
  if (LEGACY_MOV_ATOMS.has(atomType)) {
    return "mov";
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
        { error: "Video file is required" },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_VIDEO_BYTES) {
      return NextResponse.json(
        {
          error:
            "Video size must be under 25MB. Record a short 15–45s walkthrough clip.",
        },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const ext = detectVideoExtension(buffer);
    if (!ext) {
      return NextResponse.json(
        { error: "Unsupported video format. Upload MP4, WebM, or MOV." },
        { status: 400 }
      );
    }

    const saved = await storage.saveRoomVideo(buffer, ext);

    return NextResponse.json({
      success: true,
      url: saved.url,
      bytes: buffer.length,
      format: ext,
    });
  } catch (error) {
    console.error("Room Video Upload Error:", error);
    return NextResponse.json(
      { error: "Failed to upload video" },
      { status: 500 }
    );
  }
}
