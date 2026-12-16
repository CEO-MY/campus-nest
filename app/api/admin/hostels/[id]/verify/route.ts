import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Role, VerificationStatus } from "@prisma/client";
import { requireSession } from "@/lib/auth";
import { adminVerifyHostelSchema, parseJsonBody } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { errorResponse } = await requireSession([Role.ADMIN]);
    if (errorResponse) return errorResponse;

    const { id } = await params;
    const parsed = await parseJsonBody(req, adminVerifyHostelSchema);
    if (parsed.errorResponse) return parsed.errorResponse;

    const existing = await prisma.hostel.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Hostel not found" }, { status: 404 });
    }

    const updated = await prisma.hostel.update({
      where: { id },
      data: {
        verificationStatus: parsed.data.verificationStatus as VerificationStatus,
      },
    });

    return NextResponse.json({ success: true, hostel: updated });
  } catch (error) {
    console.error("Admin Verify Error:", error);
    return NextResponse.json({ error: "Failed to update verification status" }, { status: 500 });
  }
}
