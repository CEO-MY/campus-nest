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

  const nextBeds = Math.min(room.capacity, Math.max(0, room.availableBeds) + 1);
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
