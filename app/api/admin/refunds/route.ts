import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { adminRefundActionSchema, parseJsonBody } from "@/lib/validators";
import {
  createPaystackRefund,
  isLiveMoMoConfigured,
  PaystackRefundError,
} from "@/lib/payments";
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
        refundStatus: true,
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
      const updated = await prisma.booking.updateMany({
        where: {
          id: booking.id,
          paymentStatus: "PAID",
          escrowStatus: "HELD_IN_ESCROW",
        },
        data: {
          refundStatus: "REJECTED",
          ...(note ? { refundReason: `${booking.refundReason || ""} [Admin note: ${note}]`.trim() } : {}),
        },
      });
      if (updated.count === 0) {
        return NextResponse.json(
          { error: "Booking escrow status changed concurrently." },
          { status: 409 }
        );
      }
      const latest = await prisma.booking.findUnique({ where: { id: booking.id } });
      return NextResponse.json({ success: true, booking: latest });
    }

    // APPROVE: Phase 1 atomically locks the booking before calling Paystack so
    // concurrent approvals cannot trigger duplicate refunds. The bed is only
    // restored after the refund is confirmed.
    const liveRefund = Boolean(isLiveMoMoConfigured() && booking.gatewayReference);
    const provisionalRef = liveRefund
      ? `PENDING-REFUND-${crypto.randomBytes(4).toString("hex").toUpperCase()}`
      : `SANDBOX-REFUND-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

    const claimed = await prisma.$transaction(async (tx) => {
      const res = await tx.booking.updateMany({
        where: {
          id: booking.id,
          paymentStatus: "PAID",
          escrowStatus: "HELD_IN_ESCROW",
        },
        data: {
          escrowStatus: "REFUNDED",
          refundStatus: liveRefund ? "PROCESSING" : "APPROVED",
          refundedAt: new Date(),
          refundReference: provisionalRef,
        },
      });

      if (res.count === 0) return false;

      if (!liveRefund) {
        await restoreBedToRoom(tx, booking.roomId);
      }

      return true;
    });

    if (!claimed) {
      return NextResponse.json(
        { error: "Booking escrow status changed concurrently." },
        { status: 409 }
      );
    }

    // Phase 2: Execute Paystack refund outside the DB transaction.
    if (liveRefund && booking.gatewayReference) {
      try {
        const refund = await createPaystackRefund({
          transactionReference: booking.gatewayReference,
          amountGhs: booking.totalAmount,
          reason: note || booking.refundReason || "CampusNest Escrow Guarantee refund",
        });

        const finalized = await prisma.$transaction(async (tx) => {
          await tx.booking.updateMany({
            where: {
              id: booking.id,
              refundReference: provisionalRef,
            },
            data: {
              refundStatus: "APPROVED",
              refundReference: refund.refundReference,
            },
          });
          await restoreBedToRoom(tx, booking.roomId);
          return tx.booking.findUnique({ where: { id: booking.id } });
        });

        return NextResponse.json({ success: true, booking: finalized });
      } catch (refundErr) {
        const isDefinitiveRejection =
          refundErr instanceof PaystackRefundError &&
          refundErr.isDefinitiveRejection;

        if (isDefinitiveRejection) {
          await prisma.booking.updateMany({
            where: {
              id: booking.id,
              refundReference: provisionalRef,
              refundStatus: "PROCESSING",
            },
            data: {
              escrowStatus: "HELD_IN_ESCROW",
              refundStatus: booking.refundStatus,
              refundedAt: null,
              refundReference: null,
            },
          });

          return NextResponse.json(
            {
              error:
                refundErr.message ||
                "Paystack rejected this refund request. The booking remains held in escrow.",
            },
            { status: 502 }
          );
        }

        // Ambiguous timeout/network/5xx error: keep locked so Admin checks Paystack
        // before attempting another refund.
        console.error(
          `Ambiguous Paystack refund error for booking=${booking.id}, ref=${booking.gatewayReference}:`,
          refundErr
        );
        await prisma.booking.updateMany({
          where: {
            id: booking.id,
            refundReference: provisionalRef,
            refundStatus: "PROCESSING",
          },
          data: { refundStatus: "FAILED_NEEDS_REVIEW" },
        });

        return NextResponse.json(
          {
            error: `Refund status could not be confirmed yet. Booking ${booking.reference} has been locked to prevent duplicate refunds — verify in Paystack before retrying.`,
          },
          { status: 502 }
        );
      }
    }

    const refundedBooking = await prisma.booking.findUnique({
      where: { id: booking.id },
    });

    return NextResponse.json({ success: true, booking: refundedBooking });
  } catch (error) {
    console.error("Admin Refunds POST Error:", error);
    return NextResponse.json(
      { error: "Failed to process refund decision" },
      { status: 500 }
    );
  }
}
