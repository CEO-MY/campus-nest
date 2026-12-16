import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const { session, errorResponse } = await requireSession([Role.AGENT]);
  if (errorResponse) return errorResponse;

  try {
    const [profile] = await prisma.$queryRaw<Array<{ isOnDuty: boolean }>>`
      SELECT "isOnDuty" FROM "User" WHERE "id" = ${session.userId} LIMIT 1
    `;
    return NextResponse.json({ success: true, isOnDuty: profile?.isOnDuty ?? true });
  } catch (error) {
    console.error("Agent Profile GET Error:", error);
    return NextResponse.json(
      { error: "Could not load your availability." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const { session, errorResponse } = await requireSession([Role.AGENT]);
  if (errorResponse) return errorResponse;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("isOnDuty" in body) ||
    typeof body.isOnDuty !== "boolean"
  ) {
    return NextResponse.json(
      { error: "isOnDuty must be a boolean." },
      { status: 400 }
    );
  }

  try {
    const [profile] = await prisma.$queryRaw<Array<{ isOnDuty: boolean }>>`
      UPDATE "User"
      SET "isOnDuty" = ${body.isOnDuty}, "updatedAt" = NOW()
      WHERE "id" = ${session.userId}
      RETURNING "isOnDuty"
    `;

    if (!profile) {
      return NextResponse.json({ error: "Agent profile not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true, isOnDuty: profile.isOnDuty });
  } catch (error) {
    console.error("Agent Profile PATCH Error:", error);
    return NextResponse.json(
      { error: "Could not update your availability. Please try again." },
      { status: 500 }
    );
  }
}
