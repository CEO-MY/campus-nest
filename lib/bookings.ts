import crypto from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const PENDING_CHECKOUT_TTL_MS = 20 * 60 * 1000; // 20 minutes

/**
 * Generates a collision-resistant booking reference.
 */
export function generateBookingReference(): string {
  return `CN-UPSA-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

/**
 * Atomically reserves 1 bed on a room inside a Prisma transaction.
 * Keeps the room AVAILABLE while availableBeds > 0; switches to RESERVED when 0.
 */
export async function reserveBedOnRoom(
  tx: Prisma.TransactionClient,
  roomId: string
): Promise<boolean> {
  const locked = await tx.room.updateMany({
    where: {
      id: roomId,
      availabilityStatus: "AVAILABLE",
      archivedAt: null,
      availableBeds: { gt: 0 },
    },
    data: {
      availableBeds: { decrement: 1 },
      lastUpdatedAt: new Date(),
    },
  });

  if (locked.count === 0) return false;

  const updated = await tx.room.findUnique({
    where: { id: roomId },
    select: { availableBeds: true },
  });

  if (updated && updated.availableBeds <= 0) {
    await tx.room.updateMany({
      where: {
        id: roomId,
        availableBeds: { lte: 0 },
        availabilityStatus: "AVAILABLE",
      },
      data: {
        availableBeds: 0,
        availabilityStatus: "RESERVED",
        lastUpdatedAt: new Date(),
      },
    });
  }

  return true;
}

/**
 * Restores 1 bed to a non-archived room inside a Prisma transaction and re-opens
 * it as AVAILABLE if at least 1 bed is free.
 */
export async function restoreBedToRoom(
  tx: Prisma.TransactionClient,
  roomId: string
): Promise<void> {
  const room = await tx.room.findUnique({
    where: { id: roomId },
    select: {
      id: true,
      capacity: true,
      availableBeds: true,
      archivedAt: true,
    },
  });

  if (!room || room.archivedAt !== null) return;

  // Clamp against active occupied beds so refunding an oversold late payment
  // never creates a ghost bed on a full room.
  const occupiedBeds = await countOccupiedBeds(roomId, tx);
  const maxAvailable = Math.max(0, room.capacity - occupiedBeds);
  const nextBeds = Math.min(maxAvailable, Math.max(0, room.availableBeds) + 1);
  await tx.room.update({
    where: { id: roomId },
    data: {
      availableBeds: nextBeds,
      availabilityStatus: nextBeds > 0 ? "AVAILABLE" : "RESERVED",
      lastUpdatedAt: new Date(),
    },
  });
}

/**
 * Counts beds currently occupied or held by active (non-refunded, non-cancelled,
 * non-failed) bookings for a room. Call releaseExpiredPendingBookings(roomId)
 * first to clear stale unpaid checkout holds.
 */
export async function countOccupiedBeds(
  roomId: string,
  tx: Prisma.TransactionClient = prisma
): Promise<number> {
  return tx.booking.count({
    where: {
      roomId,
      paymentStatus: { in: ["PENDING", "PAID"] },
      escrowStatus: { in: ["HELD_IN_ESCROW", "CLEARED", "SWEPT"] },
    },
  });
}

/**
 * Atomically reconciles a verified Paystack GHS payment against a Booking row.
 * - PENDING -> PAID (bed is already reserved).
 * - FAILED + CANCELLED (late payment after TTL expiry): attempts to re-reserve
 *   a bed; if sold out, still records PAID and queues a refund dispute for Admin.
 */
export async function reconcilePaidBooking(
  bookingId: string,
  paidAmountGhs: number,
  currency: string | null
): Promise<"paid" | "late_revived" | "late_needs_refund" | "ignored"> {
  if ((currency || "").toUpperCase() !== "GHS") return "ignored";

  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        roomId: true,
        totalAmount: true,
        paymentStatus: true,
        escrowStatus: true,
      },
    });

    if (!booking || paidAmountGhs + 0.001 < booking.totalAmount) {
      return "ignored";
    }

    if (booking.paymentStatus === "PENDING") {
      const updated = await tx.booking.updateMany({
        where: { id: booking.id, paymentStatus: "PENDING" },
        data: { paymentStatus: "PAID", expiresAt: null },
      });
      return updated.count > 0 ? "paid" : "ignored";
    }

    if (
      booking.paymentStatus === "FAILED" &&
      booking.escrowStatus === "CANCELLED"
    ) {
      // Claim the row first so concurrent webhook/poll calls never reserve twice.
      const claimed = await tx.booking.updateMany({
        where: {
          id: booking.id,
          paymentStatus: "FAILED",
          escrowStatus: "CANCELLED",
        },
        data: {
          paymentStatus: "PAID",
          escrowStatus: "HELD_IN_ESCROW",
          expiresAt: null,
        },
      });
      if (claimed.count === 0) return "ignored";

      const reReserved = await reserveBedOnRoom(tx, booking.roomId);
      if (!reReserved) {
        await tx.booking.update({
          where: { id: booking.id },
          data: {
            refundStatus: "REQUESTED",
            refundReason:
              "Late payment received after reservation expired and room sold out — Admin review/refund required.",
            refundRequestedAt: new Date(),
          },
        });
        return "late_needs_refund";
      }

      return "late_revived";
    }

    return "ignored";
  });
}

/**
 * Expires unpaid PENDING Paystack checkouts past their TTL and restores each
 * expired bed back to the room inventory.
 */
export async function releaseExpiredPendingBookings(
  roomId?: string
): Promise<number> {
  const now = new Date();
  const expired = await prisma.booking.findMany({
    where: {
      ...(roomId ? { roomId } : {}),
      paymentStatus: "PENDING",
      expiresAt: { lte: now },
    },
    select: { id: true, roomId: true },
  });

  if (expired.length === 0) return 0;

  await prisma.$transaction(async (tx) => {
    for (const item of expired) {
      const updated = await tx.booking.updateMany({
        where: {
          id: item.id,
          paymentStatus: "PENDING",
        },
        data: {
          paymentStatus: "FAILED",
          escrowStatus: "CANCELLED",
        },
      });
      if (updated.count > 0) {
        await restoreBedToRoom(tx, item.roomId);
      }
    }
  });

  return expired.length;
}
