import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/auth";
import { checkoutSchema, parseJsonBody } from "@/lib/validators";
import { formatGhanaPhone } from "@/lib/utils";
import { initializePaystackMoMo, isLiveMoMoConfigured } from "@/lib/payments";
import { calculateBookingPricing } from "@/lib/pricing";
import { SUPPORT_PHONE_E164 } from "@/lib/support-contact";
import {
  generateBookingReference,
  PENDING_CHECKOUT_TTL_MS,
  releaseExpiredPendingBookings,
  reserveBedOnRoom,
  restoreBedToRoom,
} from "@/lib/bookings";

// POST /api/checkout — authenticated escrow reservation & persistent Booking pass
export async function POST(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireSession();
    if (errorResponse) return errorResponse;

    const parsed = await parseJsonBody(req, checkoutSchema);
    if (parsed.errorResponse) return parsed.errorResponse;

    const { roomId, phone, studentName, paymentMethod, term } = parsed.data;
    const normalizedPhone = formatGhanaPhone(phone);
    if (!/^\+233\d{9}$/.test(normalizedPhone)) {
      return NextResponse.json(
        { error: "Invalid Ghanaian phone number format." },
        { status: 400 }
      );
    }

    const liveMoMo = isLiveMoMoConfigured();
    if (process.env.NODE_ENV === "production" && !liveMoMo) {
      return NextResponse.json(
        { error: "Online payments are temporarily unavailable." },
        { status: 503 }
      );
    }

    // Release any stale unpaid PENDING reservations for this room first
    await releaseExpiredPendingBookings(roomId);

    // Fetch the room with hostel details
    const room = await prisma.room.findUnique({
      where: { id: roomId },
      include: {
        hostel: true,
        agent: { select: { id: true, fullName: true, phone: true } },
      },
    });

    if (!room || room.archivedAt !== null) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }

    if (room.hostel.verificationStatus !== "VERIFIED") {
      return NextResponse.json(
        { error: "Only rooms in verified hostels can be reserved." },
        { status: 400 }
      );
    }

    if (room.availabilityStatus !== "AVAILABLE" || room.availableBeds <= 0) {
      return NextResponse.json(
        { error: "All beds in this room have already been taken." },
        { status: 409 }
      );
    }

    // Calculate pricing consistently with room.pricePeriod
    const { selectedPrice, scoutFee, totalAmount } = calculateBookingPricing(
      room.price,
      room.pricePeriod,
      term
    );

    const ref = generateBookingReference();
    const porterPin = `${crypto.randomInt(1000, 10000)}-K`;

    const method = paymentMethod.toLowerCase();
    const railLabel =
      method === "mtn"
        ? "MTN MoMo"
        : method === "telecel"
          ? "Telecel Cash"
          : method === "at"
            ? "AT Money"
            : "Bank/Card";

    // Atomically reserve 1 bed on the room & persist Booking in PostgreSQL
    const booking = await prisma.$transaction(async (tx) => {
      const reserved = await reserveBedOnRoom(tx, roomId);
      if (!reserved) {
        return null;
      }

      return tx.booking.create({
        data: {
          reference: ref,
          gatewayReference: liveMoMo ? ref : null,
          porterPin,
          roomId,
          hostelId: room.hostelId,
          studentId: session.userId,
          studentName: studentName || session.fullName || "CampusNest Student",
          studentPhone: normalizedPhone,
          term,
          rentAmount: selectedPrice,
          scoutFee,
          totalAmount,
          paymentMethod: railLabel,
          paymentStatus: liveMoMo ? "PENDING" : "PAID",
          escrowStatus: "HELD_IN_ESCROW",
          expiresAt: liveMoMo
            ? new Date(Date.now() + PENDING_CHECKOUT_TTL_MS)
            : null,
        },
      });
    });

    if (!booking) {
      return NextResponse.json(
        { error: "This room was just reserved by another student." },
        { status: 409 }
      );
    }

    if (liveMoMo) {
      try {
        const origin = req.nextUrl.origin;
        const paystack = await initializePaystackMoMo({
          phone: normalizedPhone,
          amountGhs: totalAmount,
          reference: ref,
          callbackUrl: `${origin}/checkout/${roomId}/success?ref=${encodeURIComponent(ref)}`,
          metadata: {
            bookingId: booking.id,
            roomId,
            hostelId: room.hostelId,
            studentId: session.userId,
          },
        });

        return NextResponse.json({
          success: true,
          mode: "paystack",
          authorizationUrl: paystack.authorizationUrl,
          reference: booking.reference,
        });
      } catch (payErr) {
        // Release reserved bed if payment initialization failed
        await prisma.$transaction(async (tx) => {
          await tx.booking.delete({ where: { id: booking.id } });
          await restoreBedToRoom(tx, roomId);
        });
        throw payErr;
      }
    }

    return NextResponse.json({
      success: true,
      mode: "pilot_sandbox",
      escrowPass: {
        id: booking.id,
        reference: booking.reference,
        porterPin: booking.porterPin,
        hostelName: room.hostel.name,
        roomType: room.roomType,
        addressDescription: room.hostel.addressDescription,
        campusVicinity: room.hostel.campusVicinity,
        price: selectedPrice,
        scoutFee,
        totalAmount,
        term: term === "semester" ? "1st Semester" : "Full Academic Year",
        paymentMethod: railLabel,
        paymentStatus: booking.paymentStatus,
        phone: normalizedPhone,
        studentName: booking.studentName,
        escrowStatus: booking.escrowStatus,
        agentName: room.agent?.fullName || "CampusNest Scout",
        agentPhone: room.agent?.phone || SUPPORT_PHONE_E164,
        createdAt: booking.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error("Checkout error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
