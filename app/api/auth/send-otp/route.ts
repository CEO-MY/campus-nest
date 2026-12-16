import { NextRequest, NextResponse } from "next/server";
import { formatGhanaPhone } from "@/lib/utils";
import {
  checkSendOtpRateLimit,
  generateAndStoreOtp,
  isPilotOtpEnabled,
} from "@/lib/otp";
import { parseJsonBody, sendOtpSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const parsed = await parseJsonBody(req, sendOtpSchema);
    if (parsed.errorResponse) return parsed.errorResponse;

    const normalizedPhone = formatGhanaPhone(parsed.data.phone);

    // Ghana phone validation: must be +233 followed by 9 digits
    if (!/^\+233\d{9}$/.test(normalizedPhone)) {
      return NextResponse.json(
        { error: "Invalid Ghanaian phone number format. Example: 0241234567" },
        { status: 400 }
      );
    }

    const clientIp =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";

    const rateCheck = await checkSendOtpRateLimit(normalizedPhone, clientIp);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: `Too many OTP requests. Please wait ${rateCheck.retryAfterSeconds}s and try again.`,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateCheck.retryAfterSeconds || 60),
          },
        }
      );
    }

    // Generate code, store hash in DB, and dispatch via configured SMS provider
    const { code, provider } = await generateAndStoreOtp(normalizedPhone);

    return NextResponse.json({
      success: true,
      provider,
      message: `OTP sent successfully to ${normalizedPhone}`,
      ...(isPilotOtpEnabled() ? { devOtp: code } : {}),
    });
  } catch (error) {
    console.error("Send OTP Error:", error);
    return NextResponse.json(
      { error: "Failed to send OTP. Please try again." },
      { status: 500 }
    );
  }
}