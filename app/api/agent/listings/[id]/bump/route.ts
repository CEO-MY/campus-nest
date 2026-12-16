import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, errorResponse } = await requireSession();
    if (errorResponse) return errorResponse;

    const { id } = await params;
    const existing = await prisma.room.findUnique({
      where: { id },
      include: { hostel: { select: { claimedById: true } } },
    });

    if (!existing || existing.archivedAt !== null) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }

    const isOwnerManager =
      session.role === "HOSTEL_MANAGER" &&
      existing.hostel.claimedById === session.userId;
    const isOwnerAgent = existing.agentId === session.userId;

    if (session.role !== "ADMIN" && !isOwnerManager && !isOwnerAgent) {
      return NextResponse.json(
        { error: "Forbidden: you do not manage this hostel." },
        { status: 403 }
      );
    }

    // Bump lastUpdatedAt to now()
    const updated = await prisma.room.update({
      where: { id },
      data: {
        lastUpdatedAt: new Date(),
        availabilityStatus: "AVAILABLE",
        availableBeds:
          existing.availableBeds > 0 ? existing.availableBeds : existing.capacity,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Listing refreshed! It will now appear at the top of search.",
      room: updated,
    });
  } catch (error) {
    console.error("Bump Error:", error);
    return NextResponse.json({ error: "Failed to bump listing" }, { status: 500 });
  }
}
