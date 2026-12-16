import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { adminAgentActionSchema, parseJsonBody } from "@/lib/validators";

export async function GET() {
  try {
    const { errorResponse } = await requireSession([Role.ADMIN]);
    if (errorResponse) return errorResponse;

    const agents = await prisma.user.findMany({
      where: { role: Role.AGENT },
      select: {
        id: true,
        phone: true,
        fullName: true,
        isVerifiedAgent: true,
        createdAt: true,
        _count: {
          select: {
            rooms: { where: { archivedAt: null } },
            hostelsCreated: true,
          },
        },
      },
      orderBy: [{ isVerifiedAgent: "asc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({ success: true, agents });
  } catch (error) {
    console.error("Admin Agents GET Error:", error);
    return NextResponse.json(
      { error: "Failed to load agents" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { errorResponse } = await requireSession([Role.ADMIN]);
    if (errorResponse) return errorResponse;

    const parsed = await parseJsonBody(req, adminAgentActionSchema);
    if (parsed.errorResponse) return parsed.errorResponse;

    const target = await prisma.user.findUnique({
      where: { id: parsed.data.userId },
      select: { id: true, role: true },
    });

    if (!target || target.role !== Role.AGENT) {
      return NextResponse.json({ error: "Agent not found" }, { status: 404 });
    }

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: { isVerifiedAgent: parsed.data.verified },
      select: {
        id: true,
        phone: true,
        fullName: true,
        isVerifiedAgent: true,
      },
    });

    return NextResponse.json({ success: true, agent: updated });
  } catch (error) {
    console.error("Admin Agents POST Error:", error);
    return NextResponse.json(
      { error: "Failed to update agent verification" },
      { status: 500 }
    );
  }
}
