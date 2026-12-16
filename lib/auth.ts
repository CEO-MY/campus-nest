import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const DEV_FALLBACK_SECRET = "campusnest-dev-only-jwt-secret-2026-upsa";

function getJwtSecret(): Uint8Array {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return new TextEncoder().encode(configured);
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "JWT_SECRET environment variable must be set (min 16 characters) in production."
    );
  }
  return new TextEncoder().encode(DEV_FALLBACK_SECRET);
}

export interface AuthSession {
  userId: string;
  phone: string;
  role: Role;
  fullName?: string | null;
  isVerifiedAgent?: boolean;
}

export async function verifySessionToken(
  token: string | undefined
): Promise<AuthSession | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload || typeof payload.userId !== "string") return null;
    return payload as unknown as AuthSession;
  } catch {
    return null;
  }
}

export async function createSession(payload: AuthSession) {
  const token = await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d") // 30 days session
    .sign(getJwtSecret());

  const cookieStore = await cookies();
  cookieStore.set("campusnest_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });

  return token;
}

export async function getSession(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get("campusnest_session")?.value;
  return verifySessionToken(token);
}

export async function getLiveSession(): Promise<AuthSession | null> {
  const tokenSession = await getSession();
  if (!tokenSession) return null;

  const dbUser = await prisma.user.findUnique({
    where: { id: tokenSession.userId },
    select: {
      id: true,
      phone: true,
      role: true,
      fullName: true,
      isVerifiedAgent: true,
    },
  });

  if (!dbUser) return null;

  return {
    userId: dbUser.id,
    phone: dbUser.phone,
    role: dbUser.role,
    fullName: dbUser.fullName,
    isVerifiedAgent: dbUser.isVerifiedAgent,
  };
}

export async function requireSession(allowedRoles?: Role[]): Promise<
  | { session: AuthSession; errorResponse: null }
  | { session: null; errorResponse: NextResponse }
> {
  const session = await getLiveSession();
  if (!session) {
    return {
      session: null,
      errorResponse: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  if (allowedRoles && !allowedRoles.includes(session.role)) {
    return {
      session: null,
      errorResponse: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  return { session, errorResponse: null };
}

export async function clearSession() {
  const cookieStore = await cookies();
  cookieStore.delete("campusnest_session");
}
