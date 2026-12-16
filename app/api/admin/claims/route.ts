import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Role } from "@prisma/client";
import { adminClaimActionSchema, parseJsonBody } from "@/lib/validators";

export async function GET() {
  try {
    const { errorResponse } = await requireSession([Role.ADMIN]);
    if (errorResponse) return errorResponse;

    const claims = await prisma.hostelClaim.findMany({
      include: {
        hostel: {
          select: {
            id: true,
            name: true,
            campusVicinity: true,
            addressDescription: true,
            claimedById: true,
          },
        },
        manager: {
          select: {
            id: true,
            fullName: true,
            phone: true,
          },
        },
      },
      orderBy: [{ createdAt: "desc" }],
    });

    // Sort PENDING first
    claims.sort((a, b) => {
      if (a.status === "PENDING" && b.status !== "PENDING") return -1;
      if (a.status !== "PENDING" && b.status === "PENDING") return 1;
      return 0;
    });

    return NextResponse.json({ success: true, claims });
  } catch (error) {
    console.error("Admin Claims GET Error:", error);
    return NextResponse.json(
      { error: "Failed to load ownership claims" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { errorResponse } = await requireSession([Role.ADMIN]);
    if (errorResponse) return errorResponse;

    const parsed = await parseJsonBody(req, adminClaimActionSchema);
    if (parsed.errorResponse) return parsed.errorResponse;

    const data = parsed.data;

    // 1. Generate a one-time onboarding code for a hostel without a manager
    if (data.action === "generate_invite") {
      const { hostelId } = data;

      const hostel = await prisma.hostel.findUnique({
        where: { id: hostelId },
        select: { id: true, slug: true, claimedById: true },
      });

      if (!hostel) {
        return NextResponse.json({ error: "Hostel not found" }, { status: 404 });
      }

      if (hostel.claimedById) {
        return NextResponse.json(
          { error: "This hostel already has a verified manager." },
          { status: 409 }
        );
      }

      const prefix = hostel.slug
        .replace(/[^a-z0-9]/gi, "")
        .slice(0, 6)
        .toUpperCase();
      const digits = crypto.randomInt(1000, 10000);
      const inviteCode = `${prefix}-${digits}`;

      await prisma.hostel.update({
        where: { id: hostelId },
        data: { managerInviteCode: inviteCode },
      });

      return NextResponse.json({ success: true, inviteCode });
    }

    // 2. Approve a pending ownership claim (locks hostel to single manager)
    if (data.action === "approve_claim") {
      const { claimId } = data;

      const claim = await prisma.hostelClaim.findUnique({
        where: { id: claimId },
        include: { hostel: { select: { id: true, claimedById: true } } },
      });

      if (!claim) {
        return NextResponse.json({ error: "Claim not found" }, { status: 404 });
      }

      if (claim.hostel.claimedById) {
        return NextResponse.json(
          { error: "Hostel already has an assigned manager." },
          { status: 409 }
        );
      }

      const approved = await prisma.$transaction(async (tx) => {
        const lock = await tx.hostel.updateMany({
          where: { id: claim.hostelId, claimedById: null },
          data: {
            claimedById: claim.managerId,
            managerInviteCode: null,
          },
        });

        if (lock.count === 0) {
          return false;
        }

        await tx.hostelClaim.update({
          where: { id: claim.id },
          data: { status: "APPROVED", reviewedAt: new Date() },
        });

        // Automatically reject competing pending claims for the same hostel
        await tx.hostelClaim.updateMany({
          where: {
            hostelId: claim.hostelId,
            id: { not: claim.id },
            status: "PENDING",
          },
          data: { status: "REJECTED", reviewedAt: new Date() },
        });

        return true;
      });

      if (!approved) {
        return NextResponse.json(
          { error: "Hostel was claimed concurrently by another manager." },
          { status: 409 }
        );
      }

      return NextResponse.json({ success: true });
    }

    // 3. Reject a pending ownership claim
    if (data.action === "reject_claim") {
      const { claimId } = data;

      await prisma.hostelClaim.update({
        where: { id: claimId },
        data: { status: "REJECTED", reviewedAt: new Date() },
      });

      return NextResponse.json({ success: true });
    }

    // 4. Admin-only: release manager lock if ownership transferred
    if (data.action === "revoke_manager") {
      const { hostelId } = data;

      await prisma.hostel.update({
        where: { id: hostelId },
        data: { claimedById: null },
      });

      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    console.error("Admin Claims POST Error:", error);
    return NextResponse.json(
      { error: "Failed to process claim action" },
      { status: 500 }
    );
  }
}
