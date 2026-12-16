import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/auth";
import { Role } from "@prisma/client";

export async function GET() {
  try {
    const { errorResponse } = await requireSession([Role.ADMIN]);
    if (errorResponse) return errorResponse;

    const hostels = await prisma.hostel.findMany({
      include: {
        claimedBy: {
          select: {
            id: true,
            fullName: true,
            phone: true,
          },
        },
        _count: {
          select: {
            rooms: { where: { archivedAt: null } },
            contactEvents: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    const totalHostels = hostels.length;
    const verifiedHostels = hostels.filter((h) => h.verificationStatus === "VERIFIED").length;
    const unverifiedHostels = hostels.filter((h) => h.verificationStatus === "UNVERIFIED").length;

    const totalRooms = await prisma.room.count({
      where: { archivedAt: null },
    });
    const availableRooms = await prisma.room.count({
      where: { availabilityStatus: "AVAILABLE", archivedAt: null },
    });

    const totalContacts = await prisma.contactEvent.count();
    const whatsappContacts = await prisma.contactEvent.count({
      where: { contactType: "WHATSAPP" },
    });
    const callContacts = await prisma.contactEvent.count({
      where: { contactType: "CALL" },
    });

    return NextResponse.json({
      success: true,
      metrics: {
        totalHostels,
        verifiedHostels,
        unverifiedHostels,
        totalRooms,
        availableRooms,
        totalContacts,
        whatsappContacts,
        callContacts,
      },
      hostels,
    });
  } catch (error) {
    console.error("Admin API Error:", error);
    return NextResponse.json({ error: "Failed to load admin data" }, { status: 500 });
  }
}
