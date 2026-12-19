import { NextRequest, NextResponse } from "next/server";
import { AvailabilityStatus, Prisma, VerificationStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { releaseExpiredPendingBookings } from "@/lib/bookings";
import {
  DISCOVERY_AMENITIES, DISCOVERY_AREAS, DISCOVERY_ROOM_TYPES, METERS_PER_WALK_MINUTE,
  matchesDiscoveryAmenities, upsaDistanceMeters, WALK_LIMITS,
} from "@/lib/hostel-discovery";

const roomInclude = {
  hostel: { select: { id: true, name: true, slug: true, addressDescription: true,
    campusVicinity: true, latitude: true, longitude: true, verificationStatus: true, coverImage: true } },
  agent: { select: { id: true, fullName: true, phone: true } },
} satisfies Prisma.RoomInclude;

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  try {
    await releaseExpiredPendingBookings().catch(() => 0);
    const page = Math.max(1, Number.parseInt(params.get("page") || "1", 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(params.get("limit") || "24", 10) || 24));
    const skip = (page - 1) * limit;
    const vicinity = params.get("vicinity");
    const gender = params.get("gender");
    const area = DISCOVERY_AREAS.find((item) => item.value === params.get("area"));
    const roomTypes = params.getAll("roomType").filter((value) => value !== "ALL" &&
      DISCOVERY_ROOM_TYPES.some((item) => item.value === value));
    const amenities = params.getAll("amenity").filter((value) =>
      DISCOVERY_AMENITIES.some((item) => item.value === value));
    const requestedWalk = Number(params.get("walkMinutes"));
    const walkMinutes = WALK_LIMITS.some((value) => value === requestedWalk) ? requestedWalk : 0;
    const sort = params.get("sort");
    const where: Prisma.RoomWhereInput = {
      availabilityStatus: AvailabilityStatus.AVAILABLE, availableBeds: { gt: 0 }, archivedAt: null,
      hostel: { verificationStatus: VerificationStatus.VERIFIED },
    };
    const price: Prisma.FloatFilter = {};
    for (const [key, operator] of [["minPrice", "gte"], ["maxPrice", "lte"]] as const) {
      const raw = params.get(key);
      const value = raw === null || raw.trim() === "" ? NaN : Number(raw);
      if (Number.isFinite(value) && value >= 0) price[operator] = value;
    }
    if (Object.keys(price).length) where.price = price;
    if (roomTypes.length) where.OR = roomTypes.map((value) => ({ roomType: { contains: value, mode: "insensitive" } }));
    if (gender && gender !== "any") where.genderPreference = { in: [gender, "any", "mixed"] };
    where.hostel = {
      verificationStatus: VerificationStatus.VERIFIED,
      ...(vicinity && vicinity !== "ALL" ? { campusVicinity: { contains: vicinity, mode: "insensitive" as const } } : {}),
      ...(area ? { OR: area.keywords.map((keyword) => ({ addressDescription: { contains: keyword, mode: "insensitive" as const } })) } : {}),
    };
    const orderBy: Prisma.RoomOrderByWithRelationInput[] = sort === "price_asc"
      ? [{ price: "asc" }, { id: "asc" }] : sort === "price_desc"
      ? [{ price: "desc" }, { id: "asc" }] : [{ lastUpdatedAt: "desc" }, { id: "asc" }];
    let totalCount: number;
    let rooms: Prisma.RoomGetPayload<{ include: typeof roomInclude }>[];
    if (walkMinutes || amenities.length || sort === "closest") {
      // Apply location and amenity filters before pagination, so every page uses the same result set.
      const candidates = await prisma.room.findMany({ where, orderBy, select: {
        id: true, amenities: true, hostel: { select: { latitude: true, longitude: true } },
      } });
      const matches = candidates.map((room) => ({ ...room,
        distance: upsaDistanceMeters(room.hostel.latitude, room.hostel.longitude),
      })).filter((room) => (!walkMinutes || (room.distance !== null && room.distance <= walkMinutes * METERS_PER_WALK_MINUTE)) &&
        matchesDiscoveryAmenities(room.amenities, amenities));
      if (sort === "closest") matches.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
      totalCount = matches.length;
      const ids = matches.slice(skip, skip + limit).map((room) => room.id);
      const records = await prisma.room.findMany({ where: { id: { in: ids } }, include: roomInclude });
      const byId = new Map(records.map((room) => [room.id, room]));
      rooms = ids.flatMap((id) => { const room = byId.get(id); return room ? [room] : []; });
    } else {
      [totalCount, rooms] = await Promise.all([
        prisma.room.count({ where }), prisma.room.findMany({ where, include: roomInclude, orderBy, skip, take: limit }),
      ]);
    }
    return NextResponse.json({ success: true, count: rooms.length, totalCount, page, limit,
      hasMore: skip + rooms.length < totalCount, rooms });
  } catch (error) {
    console.error("Fetch Rooms API Error:", error);
    return NextResponse.json({ error: "Failed to fetch room listings" }, { status: 500 });
  }
}
