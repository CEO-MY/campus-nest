import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AvailabilityStatus } from "@prisma/client";
import { parseJsonBody, updateRoomSchema } from "@/lib/validators";

export async function PATCH(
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

    const parsed = await parseJsonBody(req, updateRoomSchema);
    if (parsed.errorResponse) return parsed.errorResponse;

    const {
      availabilityStatus,
      roomType,
      price,
      pricePeriod,
      capacity,
      genderPreference,
      amenities,
      photos,
      videos,
      inspectedEcgMeter,
      inspectedWaterFlow,
      inspectedSecurity,
      inspectionNotes,
    } = parsed.data;

    const dataToUpdate: Record<string, unknown> = {
      lastUpdatedAt: new Date(),
    };

    if (roomType !== undefined) dataToUpdate.roomType = roomType;
    if (price !== undefined) dataToUpdate.price = price;
    if (pricePeriod !== undefined) dataToUpdate.pricePeriod = pricePeriod;
    if (genderPreference !== undefined) dataToUpdate.genderPreference = genderPreference;
    if (amenities !== undefined) dataToUpdate.amenities = amenities;
    if (photos !== undefined) dataToUpdate.photos = photos;
    if (videos !== undefined) dataToUpdate.videos = videos;
    if (inspectedEcgMeter !== undefined) dataToUpdate.inspectedEcgMeter = inspectedEcgMeter;
    if (inspectedWaterFlow !== undefined) dataToUpdate.inspectedWaterFlow = inspectedWaterFlow;
    if (inspectedSecurity !== undefined) dataToUpdate.inspectedSecurity = inspectedSecurity;
    if (inspectionNotes !== undefined) dataToUpdate.inspectionNotes = inspectionNotes;

    if (
      inspectedEcgMeter !== undefined ||
      inspectedWaterFlow !== undefined ||
      inspectedSecurity !== undefined
    ) {
      dataToUpdate.inspectedAt = new Date();
    }

    if (capacity !== undefined) {
      dataToUpdate.capacity = capacity;
      const delta = capacity - existing.capacity;
      const nextBeds = Math.min(capacity, Math.max(0, existing.availableBeds + delta));
      dataToUpdate.availableBeds = nextBeds;
      if (availabilityStatus === undefined) {
        dataToUpdate.availabilityStatus = nextBeds > 0 ? "AVAILABLE" : "RESERVED";
      }
    }

    if (availabilityStatus) {
      dataToUpdate.availabilityStatus = availabilityStatus as AvailabilityStatus;
      const effectiveCapacity = capacity ?? existing.capacity;
      if (availabilityStatus === "AVAILABLE") {
        dataToUpdate.availableBeds =
          existing.availableBeds > 0
            ? Math.min(effectiveCapacity, existing.availableBeds)
            : effectiveCapacity;
      } else if (availabilityStatus === "TAKEN") {
        dataToUpdate.availableBeds = 0;
      }
    }

    const updated = await prisma.room.update({
      where: { id },
      data: dataToUpdate,
    });

    return NextResponse.json({ success: true, room: updated });
  } catch (error) {
    console.error("Update Room Error:", error);
    return NextResponse.json({ error: "Failed to update listing" }, { status: 500 });
  }
}

export async function DELETE(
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

    const bookingCount = await prisma.booking.count({
      where: { roomId: id },
    });

    if (bookingCount > 0) {
      await prisma.room.update({
        where: { id },
        data: {
          archivedAt: new Date(),
          availabilityStatus: "TAKEN",
        },
      });
      return NextResponse.json({ success: true, archived: true });
    }

    await prisma.room.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, archived: false });
  } catch (error) {
    console.error("Delete Room Error:", error);
    return NextResponse.json({ error: "Failed to delete listing" }, { status: 500 });
  }
}
