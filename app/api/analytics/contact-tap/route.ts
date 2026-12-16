import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { contactTapSchema, parseJsonBody } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const parsed = await parseJsonBody(req, contactTapSchema);
    if (parsed.errorResponse) return parsed.errorResponse;

    const { roomId, hostelId, contactType } = parsed.data;
    const session = await getSession();

    // Async tracking log in database
    await prisma.contactEvent.create({
      data: {
        roomId,
        hostelId,
        userId: session?.userId ?? null,
        contactType: contactType.toUpperCase(),
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Analytics Log Error:", error);
    // Return 200 anyway so we never block student outbound clicks
    return NextResponse.json({ success: false }, { status: 200 });
  }
}
