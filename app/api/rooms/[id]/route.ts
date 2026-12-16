import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { releaseExpiredPendingBookings } from "@/lib/bookings";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await releaseExpiredPendingBookings(id).catch(() => 0);

    const room = await prisma.room.findUnique({
      where: { id },
      include: {
        hostel: {
          select: {
            id: true,
            name: true,
            slug: true,
            addressDescription: true,
            campusVicinity: true,
            latitude: true,
            longitude: true,
            verificationStatus: true,
            coverImage: true,
            rooms: {
              where: {
                availabilityStatus: "AVAILABLE",
                availableBeds: { gt: 0 },
                archivedAt: null,
              },
              select: {
                id: true,
                roomType: true,
                price: true,
                pricePeriod: true,
                capacity: true,
                availableBeds: true,
                genderPreference: true,
                amenities: true,
                photos: true,
                videos: true,
                availabilityStatus: true,
                inspectedEcgMeter: true,
                inspectedWaterFlow: true,
                inspectedSecurity: true,
                inspectionNotes: true,
                inspectedAt: true,
                lastUpdatedAt: true,
              },
            },
          },
        },
        agent: {
          select: {
            id: true,
            fullName: true,
            phone: true,
          },
        },
      },
    });

    if (
      !room ||
      room.archivedAt !== null ||
      room.availabilityStatus !== "AVAILABLE" ||
      room.availableBeds <= 0 ||
      room.hostel.verificationStatus !== "VERIFIED"
    ) {
      return NextResponse.json(
        { error: "This room has been taken and is no longer available." },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, room });
  } catch (error) {
    console.error("Room Detail API Error:", error);
    return NextResponse.json({ error: "Failed to fetch room" }, { status: 500 });
  }
}
