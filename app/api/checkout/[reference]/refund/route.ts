import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/auth";
import { parseJsonBody, refundRequestSchema } from "@/lib/validators";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ reference: string }> }
) {
  try {
    const { session, errorResponse } = await requireSession();
    if (errorResponse) return errorResponse;

    const { reference } = await params;
    const parsed = await parseJsonBody(req, refundRequestSchema);
    if (parsed.errorResponse) return parsed.errorResponse;

    const booking = await prisma.booking.findUnique({
      where: { reference },
      select: {
        id: true,
        studentId: true,
        studentPhone: true,
        paymentStatus: true,
        escrowStatus: true,
        refundStatus: true,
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

    if (booking.paymentStatus !== "PAID") {
      return NextResponse.json(
        { error: "Only paid bookings can request an escrow refund." },
        { status: 409 }
      );
    }

    if (booking.escrowStatus !== "HELD_IN_ESCROW") {
      return NextResponse.json(
        {
          error:
            "Escrow for this booking has already been released, refunded, or cancelled.",
        },
        { status: 409 }
      );
    }

    if (booking.refundStatus === "REQUESTED") {
      return NextResponse.json(
        { error: "A refund request is already under Admin review." },
        { status: 409 }
      );
    }

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        refundStatus: "REQUESTED",
        refundReason: parsed.data.reason,
        refundRequestedAt: new Date(),
      },
      select: {
        id: true,
        reference: true,
        refundStatus: true,
        refundReason: true,
        refundRequestedAt: true,
      },
    });

    return NextResponse.json({ success: true, booking: updated });
  } catch (error) {
    console.error("Student Refund Request Error:", error);
    return NextResponse.json(
      { error: "Failed to submit refund request" },
      { status: 500 }
    );
  }
}
