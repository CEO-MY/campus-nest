import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/auth";

export async function GET() {
  try {
    const { session, errorResponse } = await requireSession();
    if (errorResponse) return errorResponse;

    const bookings = await prisma.booking.findMany({
      where: {
        OR: [
          { studentId: session.userId },
          { studentPhone: session.phone },
        ],
      },
      include: {
        hostel: {
          select: {
            id: true,
            name: true,
            addressDescription: true,
            campusVicinity: true,
            coverImage: true,
          },
        },
        room: {
          select: {
            id: true,
            roomType: true,
            photos: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ success: true, bookings });
  } catch (error) {
    console.error("Student Bookings GET Error:", error);
    return NextResponse.json(
      { error: "Failed to load your bookings" },
      { status: 500 }
    );
  }
}
