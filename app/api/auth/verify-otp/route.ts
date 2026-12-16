import { NextRequest, NextResponse } from "next/server";
import { formatGhanaPhone } from "@/lib/utils";
import { verifyOtp } from "@/lib/otp";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
import { Role } from "@prisma/client";
import { parseJsonBody, verifyOtpSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const parsed = await parseJsonBody(req, verifyOtpSchema);
    if (parsed.errorResponse) return parsed.errorResponse;

    const { phone, code, role, fullName } = parsed.data;
    const normalizedPhone = formatGhanaPhone(phone);

    if (!/^\+233\d{9}$/.test(normalizedPhone)) {
      return NextResponse.json(
        { error: "Invalid Ghanaian phone number format." },
        { status: 400 }
      );
    }

    const otpResult = await verifyOtp(normalizedPhone, code);

    if (!otpResult.valid) {
      if (otpResult.locked) {
        return NextResponse.json(
          { error: "Too many incorrect attempts. Please request a new OTP." },
          { status: 429 }
        );
      }
      return NextResponse.json(
        { error: "Invalid or expired OTP. Please request a new one." },
        { status: 401 }
      );
    }

    // Valid role selection for new signups (never allows ADMIN self-assignment)
    const assignedRole: Role =
      role === "AGENT"
        ? Role.AGENT
        : role === "HOSTEL_MANAGER"
        ? Role.HOSTEL_MANAGER
        : Role.STUDENT;

    // Find or create user (existing user keeps existing role)
    const user = await prisma.user.upsert({
      where: { phone: normalizedPhone },
      update: {
        ...(fullName ? { fullName } : {}),
      },
      create: {
        phone: normalizedPhone,
        role: assignedRole,
        fullName: fullName || (assignedRole === Role.AGENT ? "Campus Agent" : "Student"),
      },
    });

    // Create secure HTTP-only session cookie
    await createSession({
      userId: user.id,
      phone: user.phone,
      role: user.role,
      fullName: user.fullName,
    });

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        phone: user.phone,
        role: user.role,
        fullName: user.fullName,
      },
    });
  } catch (error) {
    console.error("Verify OTP Error:", error);
    return NextResponse.json(
      { error: "Failed to verify OTP." },
      { status: 500 }
    );
  }
}