import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Role } from "@prisma/client";
import { managerActionSchema, parseJsonBody } from "@/lib/validators";
import { formatGhanaPhone } from "@/lib/utils";
import {
  createPaystackTransferRecipient,
  FALLBACK_GHANA_BANKS,
  initiatePaystackTransfer,
  isLiveMoMoConfigured,
  listGhanaBanks,
  toGhanaLocal10Digits,
} from "@/lib/payments";

function maskPorterPin(pin: string): string {
  const parts = pin.split("-");
  if (parts.length === 2) {
    return `••••-${parts[1]}`;
  }
  return "••••";
}

function timingSafePinEquals(a: string, b: string): boolean {
  const normA = Buffer.from(a.trim().toUpperCase(), "utf8");
  const normB = Buffer.from(b.trim().toUpperCase(), "utf8");
  if (normA.length !== normB.length || normA.length === 0) return false;
  return crypto.timingSafeEqual(normA, normB);
}

export async function GET() {
  try {
    const { session, errorResponse } = await requireSession([
      Role.HOSTEL_MANAGER,
      Role.ADMIN,
    ]);
    if (errorResponse) return errorResponse;

    // Fetch hostels owned/claimed by this manager (or all for admin)
    let managedHostels = await prisma.hostel.findMany({
      where:
        session.role === "ADMIN"
          ? {}
          : { claimedById: session.userId },
      include: {
        rooms: {
          where: { archivedAt: null },
          include: {
            agent: {
              select: {
                id: true,
                fullName: true,
                phone: true,
              },
            },
            _count: {
              select: {
                contactEvents: true,
              },
            },
          },
          orderBy: {
            createdAt: "asc",
          },
        },
      },
      orderBy: {
        name: "asc",
      },
    });

    // Fetch only this manager's own ownership claim requests (never expose all unclaimed hostels)
    const myClaims = await prisma.hostelClaim.findMany({
      where: { managerId: session.userId },
      include: {
        hostel: {
          select: {
            id: true,
            name: true,
            campusVicinity: true,
            addressDescription: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const hostelIds = managedHostels.map((h) => h.id);
    const bookings =
      hostelIds.length > 0
        ? await prisma.booking.findMany({
            where: {
              hostelId: { in: hostelIds },
              paymentStatus: "PAID",
            },
            include: {
              hostel: { select: { id: true, name: true } },
              room: { select: { id: true, roomType: true } },
            },
            orderBy: { createdAt: "desc" },
          })
        : [];

    const [banks] = await Promise.all([listGhanaBanks()]);

    return NextResponse.json({
      success: true,
      liveMoMo: isLiveMoMoConfigured(),
      banks,
      manager: {
        userId: session.userId,
        fullName: session.fullName || "Hostel Manager",
        phone: session.phone,
        role: session.role,
      },
      hostels: managedHostels,
      claims: myClaims,
      bookings: bookings.map((b) => ({
        ...b,
        porterPin: maskPorterPin(b.porterPin),
      })),
    });
  } catch (error) {
    console.error("Manager Overview GET Error:", error);
    return NextResponse.json(
      { error: "Failed to load hostel manager data" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { session, errorResponse } = await requireSession([
      Role.HOSTEL_MANAGER,
      Role.ADMIN,
    ]);
    if (errorResponse) return errorResponse;

    const parsed = await parseJsonBody(req, managerActionSchema);
    if (parsed.errorResponse) return parsed.errorResponse;

    const data = parsed.data;

    // ---------------------------------------------------------------
    // PATH 1 (Primary): Redeem a one-time onboarding invite code
    // ---------------------------------------------------------------
    if (data.action === "redeem_invite") {
      const code = data.inviteCode.toUpperCase();

      const target = await prisma.hostel.findUnique({
        where: { managerInviteCode: code },
        select: { id: true, name: true, claimedById: true },
      });

      if (!target) {
        return NextResponse.json(
          {
            error:
              "Invalid or already-used onboarding code. Contact CampusNest support for a fresh code.",
          },
          { status: 404 }
        );
      }

      if (target.claimedById) {
        return NextResponse.json(
          {
            error:
              "This hostel already has a verified manager on CampusNest. Only one manager account is permitted per hostel.",
          },
          { status: 409 }
        );
      }

      const claimed = await prisma.$transaction(async (tx) => {
        const res = await tx.hostel.updateMany({
          where: {
            id: target.id,
            claimedById: null,
            managerInviteCode: code,
          },
          data: {
            claimedById: session.userId,
            managerInviteCode: null, // strictly single-use
          },
        });

        if (res.count === 0) {
          return null;
        }

        // Close any open pending claims since ownership is now locked
        await tx.hostelClaim.updateMany({
          where: { hostelId: target.id, status: "PENDING" },
          data: { status: "REJECTED", reviewedAt: new Date() },
        });

        return tx.hostel.findUnique({ where: { id: target.id } });
      });

      if (!claimed) {
        return NextResponse.json(
          {
            error:
              "This hostel was just claimed by another verified manager.",
          },
          { status: 409 }
        );
      }

      return NextResponse.json({ success: true, hostel: claimed });
    }

    // ---------------------------------------------------------------
    // PATH 2A (Fallback helper): Search by typed hostel name (>= 3 chars)
    // Never leaks a full list of unclaimed hostels
    // ---------------------------------------------------------------
    if (data.action === "search_hostel") {
      const query = data.query;

      const matches = await prisma.hostel.findMany({
        where: {
          name: {
            contains: query,
            mode: "insensitive",
          },
        },
        select: {
          id: true,
          name: true,
          campusVicinity: true,
          addressDescription: true,
          claimedById: true,
        },
        take: 5,
        orderBy: { name: "asc" },
      });

      return NextResponse.json({
        success: true,
        matches: matches.map((m) => ({
          id: m.id,
          name: m.name,
          campusVicinity: m.campusVicinity,
          addressDescription: m.addressDescription,
          alreadyManaged: Boolean(m.claimedById),
        })),
      });
    }

    // ---------------------------------------------------------------
    // PATH 2B (Fallback): Submit ownership claim for Admin review
    // ---------------------------------------------------------------
    if (data.action === "request_claim") {
      const {
        hostelId,
        ghanaCardNumber,
        officePhone,
        momoMerchantName,
        proofNotes,
      } = data;

      const hostel = await prisma.hostel.findUnique({
        where: { id: hostelId },
        select: { id: true, name: true, claimedById: true },
      });

      if (!hostel) {
        return NextResponse.json(
          { error: "Hostel not found." },
          { status: 404 }
        );
      }

      if (hostel.claimedById) {
        return NextResponse.json(
          {
            error:
              "This hostel already has a verified manager. Only one manager is allowed per hostel.",
          },
          { status: 409 }
        );
      }

      const existingPending = await prisma.hostelClaim.findFirst({
        where: {
          hostelId,
          managerId: session.userId,
          status: "PENDING",
        },
      });

      if (existingPending) {
        return NextResponse.json(
          {
            error:
              "You already have a pending ownership review for this hostel.",
          },
          { status: 409 }
        );
      }

      const claim = await prisma.hostelClaim.create({
        data: {
          hostelId,
          managerId: session.userId,
          status: "PENDING",
          ghanaCardNumber,
          officePhone,
          momoMerchantName,
          proofNotes: proofNotes || null,
        },
        include: {
          hostel: {
            select: {
              id: true,
              name: true,
              campusVicinity: true,
              addressDescription: true,
            },
          },
        },
      });

      return NextResponse.json({ success: true, claim });
    }

    // ---------------------------------------------------------------
    // PATH 3: Verify Porter PIN / Booking Reference across managed hostels
    // ---------------------------------------------------------------
    if (data.action === "verify_pin") {
      const cleaned = data.query.toUpperCase();
      const hostelWhere =
        session.role === "ADMIN"
          ? {}
          : { hostel: { claimedById: session.userId } };

      const booking = await prisma.booking.findFirst({
        where: {
          ...hostelWhere,
          paymentStatus: "PAID",
          OR: [
            { porterPin: { equals: cleaned, mode: "insensitive" } },
            { reference: { equals: cleaned, mode: "insensitive" } },
          ],
        },
        include: {
          hostel: { select: { id: true, name: true } },
          room: { select: { id: true, roomType: true } },
        },
      });

      if (!booking) {
        return NextResponse.json({
          success: true,
          found: false,
          message:
            "No pass matched that code in your hostels. Ask the student for their 4-digit PIN (e.g. 4821-K) or CN-UPSA reference.",
        });
      }

      return NextResponse.json({
        success: true,
        found: true,
        booking: {
          ...booking,
          porterPin: maskPorterPin(booking.porterPin),
        },
      });
    }

    // ---------------------------------------------------------------
    // PATH 4: Confirm Key Handoff & Release Escrow to Cleared Balance
    // ---------------------------------------------------------------
    if (data.action === "release_escrow") {
      const booking = await prisma.booking.findUnique({
        where: { id: data.bookingId },
        include: {
          hostel: { select: { id: true, claimedById: true } },
        },
      });

      if (!booking) {
        return NextResponse.json(
          { error: "Booking not found." },
          { status: 404 }
        );
      }

      const ownsHostel =
        session.role === "ADMIN" ||
        booking.hostel.claimedById === session.userId;

      if (!ownsHostel) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      if (booking.paymentStatus !== "PAID") {
        return NextResponse.json(
          { error: "Student payment has not been confirmed yet." },
          { status: 409 }
        );
      }

      if (booking.escrowStatus !== "HELD_IN_ESCROW") {
        return NextResponse.json(
          { error: "This booking has already been cleared or settled." },
          { status: 409 }
        );
      }

      if (!timingSafePinEquals(data.porterPin, booking.porterPin)) {
        return NextResponse.json(
          {
            error:
              "Invalid Porter PIN. Ask the student to show their Move-In Pass PIN at key handoff.",
          },
          { status: 403 }
        );
      }

      const updated = await prisma.$transaction(async (tx) => {
        const res = await tx.booking.updateMany({
          where: {
            id: booking.id,
            paymentStatus: "PAID",
            escrowStatus: "HELD_IN_ESCROW",
          },
          data: {
            escrowStatus: "CLEARED",
            keyHandedOverAt: new Date(),
          },
        });
        if (res.count === 0) return null;

        const roomSnapshot = await tx.room.findUnique({
          where: { id: booking.roomId },
          select: { availableBeds: true },
        });
        const remainingHeld = await tx.booking.count({
          where: {
            roomId: booking.roomId,
            paymentStatus: "PAID",
            escrowStatus: "HELD_IN_ESCROW",
          },
        });
        const nextRoomStatus =
          roomSnapshot && roomSnapshot.availableBeds > 0
            ? "AVAILABLE"
            : remainingHeld > 0
            ? "RESERVED"
            : "TAKEN";

        await tx.room.update({
          where: { id: booking.roomId },
          data: {
            availabilityStatus: nextRoomStatus,
            lastUpdatedAt: new Date(),
          },
        });

        return tx.booking.findUnique({
          where: { id: booking.id },
          include: {
            hostel: { select: { id: true, name: true } },
            room: { select: { id: true, roomType: true } },
          },
        });
      });

      if (!updated) {
        return NextResponse.json(
          { error: "Escrow was already released." },
          { status: 409 }
        );
      }

      return NextResponse.json({
        success: true,
        booking: {
          ...updated,
          porterPin: maskPorterPin(updated.porterPin),
        },
      });
    }

    // ---------------------------------------------------------------
    // PATH 5: Sweep Cleared Balance to MoMo / Bank Account
    // ---------------------------------------------------------------
    if (data.action === "sweep_payout") {
      const hostel = await prisma.hostel.findUnique({
        where: { id: data.hostelId },
        select: {
          id: true,
          name: true,
          claimedById: true,
          momoNumber: true,
          momoNetwork: true,
          momoAccountName: true,
          bankCode: true,
          bankAccountNumber: true,
          bankAccountName: true,
          paystackMomoRecipient: true,
          paystackBankRecipient: true,
        },
      });

      if (!hostel) {
        return NextResponse.json({ error: "Hostel not found." }, { status: 404 });
      }

      const ownsHostel =
        session.role === "ADMIN" || hostel.claimedById === session.userId;

      if (!ownsHostel) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const liveMoMo = isLiveMoMoConfigured();
      const isBankRail = data.rail.toLowerCase().includes("bank");
      let recipientCode: string | null = null;

      if (liveMoMo) {
        if (isBankRail) {
          if (
            !hostel.bankCode ||
            !hostel.bankAccountNumber ||
            !hostel.bankAccountName
          ) {
            return NextResponse.json(
              {
                error:
                  "Please save your structured Bank Name, Account Number, and Account Name before sweeping to bank.",
              },
              { status: 400 }
            );
          }
          recipientCode = hostel.paystackBankRecipient || null;
          if (!recipientCode) {
            const created = await createPaystackTransferRecipient({
              type: "ghipss",
              name: hostel.bankAccountName,
              accountNumber: hostel.bankAccountNumber,
              bankCode: hostel.bankCode,
            });
            recipientCode = created.recipientCode;
            await prisma.hostel.update({
              where: { id: hostel.id },
              data: { paystackBankRecipient: recipientCode },
            });
          }
        } else {
          if (
            !hostel.momoNumber ||
            !hostel.momoNetwork ||
            !hostel.momoAccountName
          ) {
            return NextResponse.json(
              {
                error:
                  "Please save your structured MoMo Number, Network, and Account Name before sweeping to Mobile Money.",
              },
              { status: 400 }
            );
          }
          recipientCode = hostel.paystackMomoRecipient || null;
          if (!recipientCode) {
            const created = await createPaystackTransferRecipient({
              type: "mobile_money",
              name: hostel.momoAccountName,
              accountNumber: toGhanaLocal10Digits(hostel.momoNumber),
              bankCode: hostel.momoNetwork,
            });
            recipientCode = created.recipientCode;
            await prisma.hostel.update({
              where: { id: hostel.id },
              data: { paystackMomoRecipient: recipientCode },
            });
          }
        }
      }

      const transferRef = `CN-PAYOUT-${crypto
        .randomBytes(4)
        .toString("hex")
        .toUpperCase()}`;

      const sweepResult = await prisma.$transaction(async (tx) => {
        const clearedBookings = await tx.booking.findMany({
          where: {
            hostelId: hostel.id,
            paymentStatus: "PAID",
            escrowStatus: "CLEARED",
          },
          select: { id: true, rentAmount: true },
        });

        const available = clearedBookings.reduce((sum, b) => sum + b.rentAmount, 0);
        if (available <= 0) {
          return { status: "empty" as const, available: 0, count: 0 };
        }

        if (Math.abs(data.amount - available) > 0.01) {
          return {
            status: "mismatch" as const,
            available,
            count: clearedBookings.length,
          };
        }

        let payoutStatus = "SANDBOX_PAID";
        if (liveMoMo && recipientCode) {
          const transfer = await initiatePaystackTransfer({
            amountGhs: available,
            recipientCode,
            reference: transferRef,
            reason: `CampusNest rent payout for ${hostel.name}`,
          });
          payoutStatus = transfer.status;
        }

        const updated = await tx.booking.updateMany({
          where: {
            id: { in: clearedBookings.map((b) => b.id) },
            escrowStatus: "CLEARED",
          },
          data: {
            escrowStatus: "SWEPT",
            sweptAt: new Date(),
            sweepRail: data.rail,
            transferReference: transferRef,
            payoutStatus,
          },
        });

        if (updated.count !== clearedBookings.length) {
          throw new Error("CONCURRENT_SWEEP_CONFLICT");
        }

        return {
          status: "ok" as const,
          available,
          count: clearedBookings.length,
          payoutStatus,
          transferReference: transferRef,
        };
      });

      if (sweepResult.status === "empty") {
        return NextResponse.json(
          { error: "No cleared funds available to withdraw for this hostel." },
          { status: 400 }
        );
      }
      if (sweepResult.status === "mismatch") {
        return NextResponse.json(
          {
            error: `Withdrawal amount must match your exact cleared balance (GHS ${sweepResult.available}).`,
          },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        sweptAmount: sweepResult.available,
        sweptCount: sweepResult.count,
        transferReference: sweepResult.transferReference,
        payoutStatus: sweepResult.payoutStatus,
      });
    }

    // ---------------------------------------------------------------
    // PATH 6: Persist Structured Payout Accounts on Hostel
    // ---------------------------------------------------------------
    if (data.action === "save_payout_accounts") {
      const hostel = await prisma.hostel.findUnique({
        where: { id: data.hostelId },
        select: { id: true, claimedById: true },
      });

      if (!hostel) {
        return NextResponse.json({ error: "Hostel not found." }, { status: 404 });
      }

      const ownsHostel =
        session.role === "ADMIN" || hostel.claimedById === session.userId;

      if (!ownsHostel) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const normalizedMoMo = formatGhanaPhone(data.momoNumber);
      if (!/^\+233\d{9}$/.test(normalizedMoMo)) {
        return NextResponse.json(
          { error: "Enter a valid 10-digit Ghanaian Mobile Money number." },
          { status: 400 }
        );
      }

      const localMoMo = toGhanaLocal10Digits(normalizedMoMo);
      const networkLabel =
        data.momoNetwork === "MTN"
          ? "MTN MoMo"
          : data.momoNetwork === "VOD"
          ? "Telecel Cash"
          : "AT Money";
      const formattedMoMo = `${localMoMo} (${networkLabel}) · ${data.momoAccountName}`;

      const hasBank = Boolean(
        data.bankCode && data.bankAccountNumber && data.bankAccountName
      );
      const bankMatch = FALLBACK_GHANA_BANKS.find(
        (b) => b.code === data.bankCode
      );
      const formattedBank = hasBank
        ? `${bankMatch?.name || data.bankCode} • ${data.bankAccountNumber} (${data.bankAccountName})`
        : null;

      const updatedHostel = await prisma.hostel.update({
        where: { id: hostel.id },
        data: {
          momoNumber: normalizedMoMo,
          momoNetwork: data.momoNetwork,
          momoAccountName: data.momoAccountName,
          momoPayoutAccount: formattedMoMo,
          bankCode: hasBank ? data.bankCode : null,
          bankAccountNumber: hasBank ? data.bankAccountNumber : null,
          bankAccountName: hasBank ? data.bankAccountName : null,
          bankPayoutAccount: formattedBank,
          paystackMomoRecipient: null,
          paystackBankRecipient: null,
        },
      });

      return NextResponse.json({ success: true, hostel: updatedHostel });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    console.error("Manager Overview POST Error:", error);
    return NextResponse.json(
      { error: "Failed to process manager request" },
      { status: 500 }
    );
  }
}
