import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { adminRefundActionSchema, parseJsonBody } from "@/lib/validators";
import { createPaystackRefund, isLiveMoMoConfigured } from "@/lib/payments";
import { restoreBedToRoom } from "@/lib/bookings";

export async function GET() {
  try {
    const { errorResponse } = await requireSession([Role.ADMIN]);
    if (errorResponse) return errorResponse;

    const disputes = await prisma.booking.findMany({
      where: {
        OR: [
          { refundStatus: { not: null } },
          { escrowStatus: "REFUNDED" },
        ],
      },
      include: {
        hostel: { select: { id: true, name: true, campusVicinity: true } },
        room: { select: { id: true, roomType: true } },
      },
      orderBy: [{ refundRequestedAt: "desc" }, { createdAt: "desc" }],
    });

    disputes.sort((a, b) => {
      if (a.refundStatus === "REQUESTED" && b.refundStatus !== "REQUESTED") return -1;
      if (a.refundStatus !== "REQUESTED" && b.refundStatus === "REQUESTED") return 1;
      return 0;
    });

    return NextResponse.json({ success: true, disputes });
  } catch (error) {
    console.error("Admin Refunds GET Error:", error);
    return NextResponse.json(
      { error: "Failed to load refund disputes" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { errorResponse } = await requireSession([Role.ADMIN]);
    if (errorResponse) return errorResponse;

    const parsed = await parseJsonBody(req, adminRefundActionSchema);
    if (parsed.errorResponse) return parsed.errorResponse;

    const { bookingId, decision, note } = parsed.data;
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        roomId: true,
        reference: true,
        gatewayReference: true,
        totalAmount: true,
        paymentStatus: true,
        escrowStatus: true,
        refundReason: true,
      },
    });

    if (!booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    if (booking.paymentStatus !== "PAID" || booking.escrowStatus !== "HELD_IN_ESCROW") {
      return NextResponse.json(
        { error: "Only PAID bookings held in escrow can be refunded or reviewed." },
        { status: 409 }
      );
    }

    if (decision === "REJECT") {
      const updated = await prisma.booking.update({
        where: { id: booking.id },
        data: {
          refundStatus: "REJECTED",
          ...(note ? { refundReason: `${booking.refundReason || ""} [Admin note: ${note}]`.trim() } : {}),
        },
      });
      return NextResponse.json({ success: true, booking: updated });
    }

    // APPROVE: Execute Paystack refund if live, then mark REFUNDED & restore bed
    let refundReference = `SANDBOX-REFUND-${crypto
      .randomBytes(4)
      .toString("hex")
      .toUpperCase()}`;

    if (isLiveMoMoConfigured() && booking.gatewayReference) {
      const refund = await createPaystackRefund({
        transactionReference: booking.gatewayReference,
        amountGhs: booking.totalAmount,
        reason: note || booking.refundReason || "CampusNest Escrow Guarantee refund",
      });
      refundReference = refund.refundReference;
    }

    const refundedBooking = await prisma.$transaction(async (tx) => {
      const res = await tx.booking.updateMany({
        where: {
          id: booking.id,
          paymentStatus: "PAID",
          escrowStatus: "HELD_IN_ESCROW",
        },
        data: {
          escrowStatus: "REFUNDED",
          refundStatus: "APPROVED",
          refundedAt: new Date(),
          refundReference,
        },
      });

      if (res.count === 0) return null;

      await restoreBedToRoom(tx, booking.roomId);

      return tx.booking.findUnique({ where: { id: booking.id } });
    });

    if (!refundedBooking) {
      return NextResponse.json(
        { error: "Booking escrow status changed concurrently." },
        { status: 409 }
      );
    }

    return NextResponse.json({ success: true, booking: refundedBooking });
  } catch (error) {
    console.error("Admin Refunds POST Error:", error);
    return NextResponse.json(
      { error: "Failed to process refund decision" },
      { status: 500 }
    );
  }
}
