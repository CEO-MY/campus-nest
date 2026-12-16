import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/auth";
import { restoreBedToRoom } from "@/lib/bookings";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ reference: string }> }
) {
  try {
    const { session, errorResponse } = await requireSession();
    if (errorResponse) return errorResponse;

    const { reference } = await params;
    const booking = await prisma.booking.findUnique({
      where: { reference },
      select: {
        id: true,
        roomId: true,
        studentId: true,
        studentPhone: true,
        paymentStatus: true,
      },
    });

    if (!booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    const isOwner =
      booking.studentId === session.userId ||
      booking.studentPhone === session.phone;

    if (session.role !== "ADMIN" && !isOwner) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (booking.paymentStatus !== "PENDING") {
      return NextResponse.json(
        { error: "Only pending unpaid reservations can be cancelled." },
        { status: 409 }
      );
    }

    const cancelled = await prisma.$transaction(async (tx) => {
      const updated = await tx.booking.updateMany({
        where: { id: booking.id, paymentStatus: "PENDING" },
        data: {
          paymentStatus: "FAILED",
          escrowStatus: "CANCELLED",
        },
      });
      if (updated.count === 0) return false;

      await restoreBedToRoom(tx, booking.roomId);
      return true;
    });

    if (!cancelled) {
      return NextResponse.json(
        { error: "Booking could not be cancelled." },
        { status: 409 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Cancel Pending Booking Error:", error);
    return NextResponse.json(
      { error: "Failed to cancel pending reservation" },
      { status: 500 }
    );
  }
}
