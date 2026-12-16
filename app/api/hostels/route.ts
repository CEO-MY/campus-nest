import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/auth";
import { Role } from "@prisma/client";

export async function GET() {
  try {
    const { session, errorResponse } = await requireSession([
      Role.AGENT,
      Role.HOSTEL_MANAGER,
      Role.ADMIN,
    ]);
    if (errorResponse) return errorResponse;

    const where =
      session.role === Role.ADMIN
        ? {}
        : session.role === Role.HOSTEL_MANAGER
        ? { claimedById: session.userId }
        : { createdById: session.userId };

    const hostels = await prisma.hostel.findMany({
      where,
      select: {
        id: true,
        name: true,
        campusVicinity: true,
        addressDescription: true,
        verificationStatus: true,
      },
      orderBy: {
        name: "asc",
      },
    });

    return NextResponse.json({ success: true, hostels });
  } catch (error) {
    console.error("Hostels API Error:", error);
    return NextResponse.json({ error: "Failed to fetch hostels" }, { status: 500 });
  }
}
