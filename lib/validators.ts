import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

/**
 * Safely parses JSON request body against a Zod schema, returning 400 on malformed JSON or validation errors.
 */
export async function parseJsonBody<T extends z.ZodType>(
  req: NextRequest,
  schema: T
): Promise<
  | { data: z.infer<T>; errorResponse: null }
  | { data: null; errorResponse: NextResponse }
> {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return {
      data: null,
      errorResponse: NextResponse.json(
        { error: "Invalid JSON request body" },
        { status: 400 }
      ),
    };
  }

  const parsed = schema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || "Invalid request payload";
    return {
      data: null,
      errorResponse: NextResponse.json({ error: firstIssue }, { status: 400 }),
    };
  }

  return { data: parsed.data, errorResponse: null };
}

const safeMediaUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine(
    (val) => {
      if (val.startsWith("/images/") || val.startsWith("/api/uploads/")) return true;
      try {
        const u = new URL(val);
        return u.protocol === "https:" || u.protocol === "http:";
      } catch {
        return false;
      }
    },
    { message: "Media URLs must be http(s) URLs or local /images/ or /api/uploads/ paths" }
  );

export const sendOtpSchema = z.object({
  phone: z.string().trim().min(9, "Phone number is required").max(20),
});

export const verifyOtpSchema = z.object({
  phone: z.string().trim().min(9, "Phone number is required").max(20),
  code: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "Verification code must be 4 digits"),
  role: z.enum(["STUDENT", "AGENT", "HOSTEL_MANAGER"]).optional(),
  fullName: z.string().trim().max(100).optional(),
});

export const createRoomSchema = z.object({
  hostelId: z.string().uuid().nullable().optional(),
  newHostelName: z.string().trim().max(120).nullable().optional(),
  newHostelAddress: z.string().trim().max(240).nullable().optional(),
  campusVicinity: z.string().trim().min(1).max(60).default("UPSA"),
  latitude: z.coerce.number().finite().min(-90).max(90).nullable().optional(),
  longitude: z.coerce.number().finite().min(-180).max(180).nullable().optional(),
  roomType: z.string().trim().min(1, "Room type is required").max(80),
  price: z.coerce
    .number()
    .finite()
    .positive("Price must be greater than 0")
    .max(100000),
  pricePeriod: z.enum(["YEAR", "SEMESTER"]).default("YEAR"),
  capacity: z.coerce.number().int().min(1).max(20).default(1),
  genderPreference: z.enum(["any", "male", "female", "mixed"]).default("any"),
  amenities: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  photos: z.array(safeMediaUrlSchema).max(12).default([]),
  videos: z.array(safeMediaUrlSchema).max(4).default([]),
  inspectedEcgMeter: z.boolean().default(false),
  inspectedWaterFlow: z.boolean().default(false),
  inspectedSecurity: z.boolean().default(false),
  inspectionNotes: z.string().trim().max(400).nullable().optional(),
});

export const updateRoomSchema = z
  .object({
    availabilityStatus: z.enum(["AVAILABLE", "TAKEN", "RESERVED"]).optional(),
    roomType: z.string().trim().min(1).max(80).optional(),
    price: z.coerce
      .number()
      .finite()
      .positive("Price must be greater than 0")
      .max(100000)
      .optional(),
    pricePeriod: z.enum(["YEAR", "SEMESTER"]).optional(),
    capacity: z.coerce.number().int().min(1).max(20).optional(),
    genderPreference: z.enum(["any", "male", "female", "mixed"]).optional(),
    amenities: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
    photos: z.array(safeMediaUrlSchema).max(12).optional(),
    videos: z.array(safeMediaUrlSchema).max(4).optional(),
    inspectedEcgMeter: z.boolean().optional(),
    inspectedWaterFlow: z.boolean().optional(),
    inspectedSecurity: z.boolean().optional(),
    inspectionNotes: z.string().trim().max(400).nullable().optional(),
  })
  .refine(
    (v) => Object.values(v).some((val) => val !== undefined),
    { message: "Provide at least one field to update" }
  );

export const contactTapSchema = z.object({
  roomId: z.string().uuid(),
  hostelId: z.string().uuid(),
  contactType: z.enum(["WHATSAPP", "CALL", "whatsapp", "call"]),
});

export const checkoutSchema = z.object({
  roomId: z.string().uuid("Invalid room identifier"),
  phone: z.string().trim().min(9, "Phone number is required").max(20),
  studentName: z.string().trim().max(100).optional(),
  paymentMethod: z.enum(["mtn", "telecel", "at", "bank"]),
  term: z.enum(["full", "semester"]).default("full"),
});

export const managerActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("redeem_invite"),
    inviteCode: z.string().trim().min(3, "Invite code is required").max(40),
  }),
  z.object({
    action: z.literal("search_hostel"),
    query: z
      .string()
      .trim()
      .min(3, "Type at least 3 characters of your hostel name.")
      .max(80),
  }),
  z.object({
    action: z.literal("request_claim"),
    hostelId: z.string().uuid("Select a valid hostel"),
    ghanaCardNumber: z.string().trim().min(5, "Ghana Card ID is required").max(30),
    officePhone: z.string().trim().min(9, "Office phone is required").max(20),
    momoMerchantName: z
      .string()
      .trim()
      .min(2, "MoMo merchant/account name is required")
      .max(100),
    proofNotes: z.string().trim().max(500).nullable().optional(),
  }),
  z.object({
    action: z.literal("verify_pin"),
    query: z.string().trim().min(3, "Enter a Porter PIN or booking reference").max(40),
  }),
  z.object({
    action: z.literal("release_escrow"),
    bookingId: z.string().uuid("Invalid booking identifier"),
    porterPin: z
      .string()
      .trim()
      .min(4, "Enter the student's Porter PIN to release escrow")
      .max(20),
  }),
  z.object({
    action: z.literal("sweep_payout"),
    hostelId: z.string().uuid("Invalid hostel identifier"),
    rail: z.string().trim().min(2).max(60),
    amount: z.coerce.number().finite().positive().max(1000000),
  }),
  z.object({
    action: z.literal("save_payout_accounts"),
    hostelId: z.string().uuid("Invalid hostel identifier"),
    momoNumber: z.string().trim().min(9, "Enter a valid MoMo number").max(20),
    momoNetwork: z.enum(["MTN", "VOD", "ATL"]),
    momoAccountName: z
      .string()
      .trim()
      .min(2, "Enter the registered MoMo account name")
      .max(100),
    bankCode: z.string().trim().min(2).max(20).optional().or(z.literal("")),
    bankAccountNumber: z
      .string()
      .trim()
      .max(30)
      .optional()
      .or(z.literal("")),
    bankAccountName: z
      .string()
      .trim()
      .max(100)
      .optional()
      .or(z.literal("")),
  }),
]);

export const refundRequestSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Briefly explain why you are requesting a refund (min 5 chars)")
    .max(500),
});

export const adminRefundActionSchema = z.object({
  bookingId: z.string().uuid(),
  decision: z.enum(["APPROVE", "REJECT"]),
  note: z.string().trim().max(300).optional(),
});

export const adminVerifyHostelSchema = z.object({
  verificationStatus: z.enum(["VERIFIED", "UNVERIFIED", "REJECTED"]),
});

export const adminClaimActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("generate_invite"),
    hostelId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("approve_claim"),
    claimId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("reject_claim"),
    claimId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("revoke_manager"),
    hostelId: z.string().uuid(),
  }),
]);

export const adminAgentActionSchema = z.object({
  userId: z.string().uuid(),
  verified: z.boolean(),
});
