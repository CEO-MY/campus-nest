import { NextResponse } from "next/server";
import { getLiveSession } from "@/lib/auth";
import { isPilotOtpEnabled } from "@/lib/otp";
import { isLiveMoMoConfigured } from "@/lib/payments";

export async function GET() {
  const session = await getLiveSession();
  const pilotMode = isPilotOtpEnabled();
  const liveMoMo = isLiveMoMoConfigured();
  if (!session) {
    return NextResponse.json({ user: null, pilotMode, liveMoMo });
  }
  return NextResponse.json({ user: session, pilotMode, liveMoMo });
}