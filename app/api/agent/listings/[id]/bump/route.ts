import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { countOccupiedBeds, releaseExpiredPendingBookings } from "@/lib/bookings";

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

    await releaseExpiredPendingBookings(id);

    const result = await prisma.$transaction(async (tx) => {
      const freshRoom = await tx.room.findUnique({
        where: { id },
        select: {
          capacity: true,
          availableBeds: true,
          availabilityStatus: true,
          archivedAt: true,
        },
      });
      if (!freshRoom || freshRoom.archivedAt !== null) {
        return { kind: "not_found" as const };
      }

      const occupiedBeds = await countOccupiedBeds(id, tx);
      const maxAvailable = Math.max(0, freshRoom.capacity - occupiedBeds);

      if (maxAvailable <= 0) {
        return { kind: "fully_booked" as const };
      }

      if (freshRoom.availabilityStatus === "TAKEN" && freshRoom.availableBeds <= 0) {
        return { kind: "taken_offline" as const };
      }

      const nextBeds = Math.min(
        freshRoom.availableBeds > 0 ? freshRoom.availableBeds : maxAvailable,
        maxAvailable
      );

      const updated = await tx.room.update({
        where: { id },
        data: {
          lastUpdatedAt: new Date(),
          availabilityStatus: "AVAILABLE",
          availableBeds: nextBeds,
        },
      });

      return { kind: "ok" as const, room: updated };
    });

    if (result.kind === "not_found") {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }
    if (result.kind === "fully_booked") {
      return NextResponse.json(
        {
          error:
            "All beds in this room are currently reserved or booked on CampusNest.",
        },
        { status: 409 }
      );
    }
    if (result.kind === "taken_offline") {
      return NextResponse.json(
        {
          error:
            "This room is marked Taken. Edit its availability status to reopen it with available beds.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Listing refreshed! It will now appear at the top of search.",
      room: result.room,
    });
  } catch (error) {
    console.error("Bump Error:", error);
    return NextResponse.json({ error: "Failed to bump listing" }, { status: 500 });
  }
}
