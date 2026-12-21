import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/auth";
import { isLiveMoMoConfigured, verifyPaystackTransaction } from "@/lib/payments";
import {
  reconcilePaidBooking,
  releaseExpiredPendingBookings,
} from "@/lib/bookings";
import { SUPPORT_PHONE_E164 } from "@/lib/support-contact";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ reference: string }> }
) {
  try {
    const { session, errorResponse } = await requireSession();
    if (errorResponse) return errorResponse;

    const { reference } = await params;

    const bookingInclude = {
      hostel: {
        select: {
          id: true,
          name: true,
          addressDescription: true,
          campusVicinity: true,
          claimedById: true,
        },
      },
      room: {
        select: {
          id: true,
          roomType: true,
          agent: {
            select: {
              fullName: true,
              phone: true,
            },
          },
        },
      },
    } as const;

    let booking = await prisma.booking.findUnique({
      where: { reference },
      include: bookingInclude,
    });

    if (!booking) {
      return NextResponse.json({ error: "Escrow pass not found" }, { status: 404 });
    }

    const isOwnerStudent =
      booking.studentId === session.userId ||
      booking.studentPhone === session.phone;
    const isHostelManager =
      session.role === "HOSTEL_MANAGER" &&
      booking.hostel.claimedById === session.userId;

    if (session.role !== "ADMIN" && !isOwnerStudent && !isHostelManager) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Verify directly with Paystack BEFORE expiring a PENDING booking (and also
    // reconcile late payments on FAILED/CANCELLED rows with a gatewayReference).
    const shouldVerifyWithPaystack =
      isLiveMoMoConfigured() &&
      (booking.paymentStatus === "PENDING" ||
        (booking.paymentStatus === "FAILED" &&
          booking.escrowStatus === "CANCELLED" &&
          Boolean(booking.gatewayReference)));

    let confirmedPaid = false;
    if (shouldVerifyWithPaystack) {
      const check = await verifyPaystackTransaction(
        booking.gatewayReference || booking.reference
      );
      if (check.paid) {
        const outcome = await reconcilePaidBooking(
          booking.id,
          check.amountGhs,
          check.currency
        );
        if (outcome !== "ignored") {
          confirmedPaid = true;
          const refreshed = await prisma.booking.findUnique({
            where: { id: booking.id },
            include: bookingInclude,
          });
          if (refreshed) booking = refreshed;
        }
      }
    }

    // Only expire unpaid PENDING booking past TTL if Paystack did not confirm payment.
    if (
      !confirmedPaid &&
      booking.paymentStatus === "PENDING" &&
      booking.expiresAt &&
      booking.expiresAt <= new Date()
    ) {
      await releaseExpiredPendingBookings(booking.room.id);
      const refreshed = await prisma.booking.findUnique({
        where: { id: booking.id },
        include: bookingInclude,
      });
      if (refreshed) booking = refreshed;
    }

    return NextResponse.json({
      success: true,
      escrowPass: {
        id: booking.id,
        reference: booking.reference,
        porterPin:
          booking.paymentStatus === "PAID" ? booking.porterPin : "PENDING",
        hostelName: booking.hostel.name,
        roomType: booking.room.roomType,
        addressDescription: booking.hostel.addressDescription,
        campusVicinity: booking.hostel.campusVicinity,
        price: booking.rentAmount,
        scoutFee: booking.scoutFee,
        totalAmount: booking.totalAmount,
        term:
          booking.term === "semester" ? "1st Semester" : "Full Academic Year",
        paymentMethod: booking.paymentMethod,
        paymentStatus: booking.paymentStatus,
        phone: booking.studentPhone,
        studentName: booking.studentName,
        escrowStatus: booking.escrowStatus,
        refundStatus: booking.refundStatus,
        refundReason: booking.refundReason,
        refundRequestedAt: booking.refundRequestedAt?.toISOString() ?? null,
        refundedAt: booking.refundedAt?.toISOString() ?? null,
        refundReference: booking.refundReference,
        agentName: booking.room.agent?.fullName || "CampusNest Scout",
        agentPhone: booking.room.agent?.phone || SUPPORT_PHONE_E164,
        createdAt: booking.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error("Fetch Escrow Pass Error:", error);
    return NextResponse.json(
      { error: "Failed to fetch escrow pass" },
      { status: 500 }
    );
  }
}
