import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Role } from "@prisma/client";
import { createRoomSchema, parseJsonBody } from "@/lib/validators";
import { getCampusHub } from "@/lib/utils";

export async function GET() {
  try {
    const { session, errorResponse } = await requireSession([
      Role.AGENT,
      Role.HOSTEL_MANAGER,
      Role.ADMIN,
    ]);
    if (errorResponse) return errorResponse;

    // Fetch non-archived rooms created by this agent/manager
    const rooms = await prisma.room.findMany({
      where: {
        archivedAt: null,
        ...(session.role === "ADMIN" ? {} : { agentId: session.userId }),
      },
      include: {
        hostel: {
          select: {
            id: true,
            name: true,
            campusVicinity: true,
            addressDescription: true,
            verificationStatus: true,
          },
        },
        _count: {
          select: {
            contactEvents: true,
          },
        },
      },
      orderBy: {
        lastUpdatedAt: "desc",
      },
    });

    // Calculate total stats + real agent bookings & recent student inquiries
    const totalListings = rooms.length;
    const totalContacts = rooms.reduce((acc, r) => acc + r._count.contactEvents, 0);
    const roomIds = rooms.map((r) => r.id);

    const [agentBookings, recentInquiries] =
      roomIds.length > 0
        ? await Promise.all([
            prisma.booking.findMany({
              where: {
                roomId: { in: roomIds },
                paymentStatus: "PAID",
              },
              select: {
                id: true,
                scoutFee: true,
                escrowStatus: true,
              },
            }),
            prisma.contactEvent.findMany({
              where: { roomId: { in: roomIds } },
              include: {
                hostel: { select: { name: true } },
                room: { select: { roomType: true } },
              },
              orderBy: { createdAt: "desc" },
              take: 5,
            }),
          ])
        : [[], []];

    const earnedCommission = agentBookings
      .filter((b) => b.escrowStatus === "CLEARED" || b.escrowStatus === "SWEPT")
      .reduce((sum, b) => sum + (b.scoutFee || 0), 0);

    const pendingCommission = agentBookings
      .filter((b) => b.escrowStatus === "HELD_IN_ESCROW")
      .reduce((sum, b) => sum + (b.scoutFee || 0), 0);

    return NextResponse.json({
      success: true,
      stats: {
        totalListings,
        totalContacts,
        bookingsCount: agentBookings.length,
        earnedCommission,
        pendingCommission,
      },
      recentInquiries,
      rooms,
    });
  } catch (error) {
    console.error("Agent Listings GET Error:", error);
    return NextResponse.json({ error: "Failed to load listings" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireSession([
      Role.AGENT,
      Role.HOSTEL_MANAGER,
      Role.ADMIN,
    ]);
    if (errorResponse) return errorResponse;

    const parsed = await parseJsonBody(req, createRoomSchema);
    if (parsed.errorResponse) return parsed.errorResponse;

    const {
      hostelId,
      newHostelName,
      newHostelAddress,
      campusVicinity,
      latitude,
      longitude,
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

    let targetHostelId = hostelId || null;

    // If agent is adding a brand new hostel
    if (!targetHostelId && newHostelName) {
      const hub = getCampusHub(campusVicinity);
      const slug = newHostelName.toLowerCase().replace(/[^a-z0-9]/g, "-") + "-" + Date.now();
      const newHostel = await prisma.hostel.create({
        data: {
          name: newHostelName,
          slug,
          addressDescription: newHostelAddress || `Near ${hub.label}`,
          campusVicinity,
          latitude: latitude ?? hub.latitude,
          longitude: longitude ?? hub.longitude,
          createdById: session.userId,
        },
      });
      targetHostelId = newHostel.id;
    }

    if (!targetHostelId) {
      return NextResponse.json({ error: "Please select or create a hostel" }, { status: 400 });
    }

    if (session.role === "HOSTEL_MANAGER") {
      const targetHostel = await prisma.hostel.findUnique({
        where: { id: targetHostelId },
        select: { claimedById: true },
      });
      if (!targetHostel || targetHostel.claimedById !== session.userId) {
        return NextResponse.json(
          { error: "Forbidden: you can only add rooms to hostels you manage." },
          { status: 403 }
        );
      }
    } else if (session.role === "AGENT" && hostelId) {
      const targetHostel = await prisma.hostel.findUnique({
        where: { id: targetHostelId },
        select: { createdById: true, verificationStatus: true },
      });
      if (!targetHostel) {
        return NextResponse.json({ error: "Hostel not found" }, { status: 404 });
      }
      if (!session.isVerifiedAgent && targetHostel.verificationStatus === "VERIFIED") {
        return NextResponse.json(
          {
            error:
              "Your agent account is pending admin verification. Register a new hostel or wait for approval before adding rooms to verified hostels.",
          },
          { status: 403 }
        );
      }
      if (targetHostel.createdById !== session.userId) {
        return NextResponse.json(
          {
            error:
              "Forbidden: you can only add rooms to hostels you registered. Register a new hostel or contact Admin.",
          },
          { status: 403 }
        );
      }
    }

    const defaultPhotos = photos.length > 0 ? photos : [
      "/images/hostels/photo-1555854877-bab0e564b8d5.jpg"
    ];

    const newRoom = await prisma.room.create({
      data: {
        hostelId: targetHostelId,
        roomType,
        price,
        pricePeriod,
        capacity,
        availableBeds: capacity,
        genderPreference,
        amenities,
        photos: defaultPhotos,
        videos,
        inspectedEcgMeter,
        inspectedWaterFlow,
        inspectedSecurity,
        inspectionNotes: inspectionNotes || null,
        inspectedAt:
          inspectedEcgMeter || inspectedWaterFlow || inspectedSecurity
            ? new Date()
            : null,
        agentId: session.userId,
        source: session.role === "HOSTEL_MANAGER" ? "HOSTEL_MANAGER" : "AGENT",
      },
      include: {
        hostel: true,
      },
    });

    return NextResponse.json({ success: true, room: newRoom });
  } catch (error) {
    console.error("Agent Create Room Error:", error);
    return NextResponse.json({ error: "Failed to create listing" }, { status: 500 });
  }
}
