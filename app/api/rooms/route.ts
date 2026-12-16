import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AvailabilityStatus, VerificationStatus } from "@prisma/client";
import { releaseExpiredPendingBookings } from "@/lib/bookings";

export async function GET(req: NextRequest) {
  try {
    await releaseExpiredPendingBookings().catch(() => 0);

    const searchParams = req.nextUrl.searchParams;
    const maxPrice = searchParams.get("maxPrice");
    const roomType = searchParams.get("roomType");
    const vicinity = searchParams.get("vicinity");
    const gender = searchParams.get("gender");
    const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
    const rawLimit = Number.parseInt(searchParams.get("limit") || "24", 10) || 24;
    const limit = Math.min(50, Math.max(1, rawLimit));
    const skip = (page - 1) * limit;

    const whereClause: Record<string, unknown> = {
      availabilityStatus: AvailabilityStatus.AVAILABLE,
      availableBeds: { gt: 0 },
      archivedAt: null,
      hostel: {
        verificationStatus: VerificationStatus.VERIFIED,
      },
    };

    if (maxPrice && !isNaN(Number(maxPrice))) {
      whereClause.price = { lte: Number(maxPrice) };
    }

    if (roomType && roomType !== "ALL") {
      whereClause.roomType = { contains: roomType, mode: "insensitive" };
    }

    if (gender && gender !== "any") {
      whereClause.genderPreference = { in: [gender, "any", "mixed"] };
    }

    if (vicinity && vicinity !== "ALL") {
      whereClause.hostel = {
        verificationStatus: VerificationStatus.VERIFIED,
        campusVicinity: { contains: vicinity, mode: "insensitive" },
      };
    }

    const [totalCount, rooms] = await Promise.all([
      prisma.room.count({ where: whereClause }),
      prisma.room.findMany({
        where: whereClause,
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
        orderBy: {
          lastUpdatedAt: "desc", // Freshness first!
        },
        skip,
        take: limit,
      }),
    ]);

    return NextResponse.json({
      success: true,
      count: rooms.length,
      totalCount,
      page,
      limit,
      hasMore: skip + rooms.length < totalCount,
      rooms,
    });
  } catch (error) {
    console.error("Fetch Rooms API Error:", error);
    return NextResponse.json(
      { error: "Failed to fetch room listings" },
      { status: 500 }
    );
  }
}
