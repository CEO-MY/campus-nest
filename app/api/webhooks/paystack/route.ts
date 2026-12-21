import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPaystackWebhookSignature } from "@/lib/payments";
import { reconcilePaidBooking, restoreBedToRoom } from "@/lib/bookings";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-paystack-signature");

    if (!verifyPaystackWebhookSignature(rawBody, signature)) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    const event = JSON.parse(rawBody);
    const ref = String(event?.data?.reference || "");

    if (event?.event === "charge.success" && ref) {
      const status = String(event.data?.status || "").toLowerCase();
      const currency = String(event.data?.currency || "").toUpperCase();
      const paidGhs = Number(event.data?.amount || 0) / 100;

      if (status === "success" && currency === "GHS") {
        const booking = await prisma.booking.findFirst({
          where: {
            OR: [{ reference: ref }, { gatewayReference: ref }],
          },
          select: { id: true },
        });

        if (booking) {
          const outcome = await reconcilePaidBooking(booking.id, paidGhs, currency);
          if (outcome === "late_needs_refund") {
            console.warn(
              `Late Paystack payment reconciled for sold-out room; flagged for refund: ref=${ref}`
            );
          }
        }
      }
    } else if (event?.event === "charge.failed" && ref) {
      const booking = await prisma.booking.findFirst({
        where: {
          OR: [{ reference: ref }, { gatewayReference: ref }],
        },
      });

      if (booking && booking.paymentStatus === "PENDING") {
        await prisma.$transaction(async (tx) => {
          const res = await tx.booking.updateMany({
            where: { id: booking.id, paymentStatus: "PENDING" },
            data: { paymentStatus: "FAILED", escrowStatus: "CANCELLED" },
          });
          if (res.count > 0) {
            await restoreBedToRoom(tx, booking.roomId);
          }
        });
      }
    } else if (
      (event?.event === "transfer.success" ||
        event?.event === "transfer.failed" ||
        event?.event === "transfer.reversed") &&
      ref
    ) {
      const nextPayoutStatus =
        event.event === "transfer.success" ? "SUCCESS" : "FAILED";
      await prisma.booking.updateMany({
        where: { transferReference: ref },
        data: { payoutStatus: nextPayoutStatus },
      });
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Paystack Webhook Error:", error);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
