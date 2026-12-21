import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { storage } from "@/lib/storage";
import { parseJsonBody } from "@/lib/validators";

const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25MB cap for walkthrough clips

const presignVideoSchema = z.object({
  extension: z.enum(["mp4", "webm", "mov"]),
  size: z.coerce
    .number()
    .int()
    .positive("Video file cannot be empty")
    .max(
      MAX_VIDEO_BYTES,
      "Video size must be under 25MB. Record a short 15–45s walkthrough clip."
    ),
});

export async function POST(req: NextRequest) {
  try {
    const { errorResponse } = await requireSession([
      Role.AGENT,
      Role.HOSTEL_MANAGER,
      Role.ADMIN,
    ]);
    if (errorResponse) return errorResponse;

    const parsed = await parseJsonBody(req, presignVideoSchema);
    if (parsed.errorResponse) return parsed.errorResponse;

    const presigned = await storage.createPresignedVideoUpload(
      parsed.data.extension,
      300
    );

    if (!presigned) {
      return NextResponse.json({
        success: true,
        mode: "proxy",
        uploadUrl: "/api/uploads/room-video",
      });
    }

    return NextResponse.json({
      success: true,
      mode: "presigned",
      ...presigned,
    });
  } catch (error) {
    console.error("Presign Video Upload Error:", error);
    return NextResponse.json(
      { error: "Failed to prepare video upload" },
      { status: 500 }
    );
  }
}
