import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AvailabilityStatus } from "@prisma/client";
import { parseJsonBody, updateRoomSchema } from "@/lib/validators";
import { countOccupiedBeds, releaseExpiredPendingBookings } from "@/lib/bookings";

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

    if (capacity !== undefined || availabilityStatus !== undefined) {
      await releaseExpiredPendingBookings(id);
    }

    const updateResult = await prisma.$transaction(async (tx) => {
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

      if (capacity !== undefined || availabilityStatus !== undefined) {
        const occupiedBeds = await countOccupiedBeds(id, tx);
        const effectiveCapacity = capacity ?? freshRoom.capacity;

        if (capacity !== undefined && capacity < occupiedBeds) {
          return { kind: "capacity_too_low" as const, occupiedBeds };
        }

        const maxAvailable = Math.max(0, effectiveCapacity - occupiedBeds);

        if (capacity !== undefined) {
          dataToUpdate.capacity = capacity;
          const delta = capacity - freshRoom.capacity;
          const nextBeds = Math.min(
            maxAvailable,
            Math.max(0, freshRoom.availableBeds + delta)
          );
          dataToUpdate.availableBeds = nextBeds;
          if (availabilityStatus === undefined) {
            dataToUpdate.availabilityStatus =
              nextBeds > 0
                ? freshRoom.availabilityStatus === "TAKEN"
                  ? "TAKEN"
                  : "AVAILABLE"
                : occupiedBeds > 0
                ? "RESERVED"
                : "TAKEN";
          }
        }

        if (availabilityStatus) {
          if (availabilityStatus === "AVAILABLE") {
            if (maxAvailable <= 0) {
              return { kind: "fully_booked" as const };
            }
            dataToUpdate.availabilityStatus = "AVAILABLE" as AvailabilityStatus;
            dataToUpdate.availableBeds = Math.min(
              freshRoom.availableBeds > 0 ? freshRoom.availableBeds : maxAvailable,
              maxAvailable
            );
          } else {
            dataToUpdate.availabilityStatus = availabilityStatus as AvailabilityStatus;
            if (availabilityStatus === "TAKEN") {
              dataToUpdate.availableBeds = 0;
            }
          }
        }
      }

      const updated = await tx.room.update({
        where: { id },
        data: dataToUpdate,
      });

      return { kind: "ok" as const, room: updated };
    });

    if (updateResult.kind === "not_found") {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }
    if (updateResult.kind === "capacity_too_low") {
      return NextResponse.json(
        {
          error: `Capacity cannot be lower than active booked beds (${updateResult.occupiedBeds}).`,
        },
        { status: 409 }
      );
    }
    if (updateResult.kind === "fully_booked") {
      return NextResponse.json(
        {
          error:
            "All beds in this room are currently reserved or booked on CampusNest.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ success: true, room: updateResult.room });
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
