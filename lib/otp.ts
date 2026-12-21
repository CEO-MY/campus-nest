import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { getSmsProvider } from "@/lib/sms";

interface RateLimitEntry {
  timestamps: number[];
}

const globalForOtp = globalThis as unknown as {
  otpIpRateStore?: Map<string, RateLimitEntry>;
};

const otpIpRateStore =
  globalForOtp.otpIpRateStore ?? new Map<string, RateLimitEntry>();
globalForOtp.otpIpRateStore = otpIpRateStore;

const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const OTP_EXPIRY_MS = 15 * 60 * 1000; // 15 minutes
const MAX_SENDS_PER_PHONE = 5;
const MAX_SENDS_PER_IP = 15;
const MAX_VERIFY_ATTEMPTS = 8;

export function isPilotOtpEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" ||
    process.env.ALLOW_PILOT_OTP === "true"
  );
}

function getOtpHashSalt(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "JWT_SECRET environment variable must be set (min 16 characters) in production."
    );
  }
  return "campusnest-dev-otp-hash-salt-2026";
}

function hashOtp(phone: string, code: string): string {
  return crypto
    .createHmac("sha256", getOtpHashSalt())
    .update(`${phone}:${code}`)
    .digest("hex");
}

function timingSafeHexEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function checkIpBucket(
  clientIp: string,
  now: number
): { allowed: boolean; retryAfterSeconds?: number } {
  // Opportunistically prune stale IP buckets so memory stays bounded
  if (otpIpRateStore.size > 500) {
    for (const [ip, entry] of otpIpRateStore.entries()) {
      const fresh = entry.timestamps.filter((ts) => now - ts < RATE_WINDOW_MS);
      if (fresh.length === 0) {
        otpIpRateStore.delete(ip);
      } else {
        otpIpRateStore.set(ip, { timestamps: fresh });
      }
    }
  }

  const existing = otpIpRateStore.get(clientIp);
  const recent = (existing?.timestamps || []).filter(
    (ts) => now - ts < RATE_WINDOW_MS
  );

  if (recent.length >= MAX_SENDS_PER_IP) {
    const oldest = recent[0];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + RATE_WINDOW_MS - now) / 1000)
    );
    otpIpRateStore.set(clientIp, { timestamps: recent });
    return { allowed: false, retryAfterSeconds };
  }

  recent.push(now);
  otpIpRateStore.set(clientIp, { timestamps: recent });
  return { allowed: true };
}

export async function checkSendOtpRateLimit(
  phone: string,
  clientIp: string
): Promise<{ allowed: boolean; retryAfterSeconds?: number }> {
  const now = Date.now();
  const ipCheck = checkIpBucket(clientIp, now);
  if (!ipCheck.allowed) return ipCheck;

  const existing = await prisma.otpVerification.findUnique({
    where: { phone },
    select: { sendCount: true, windowStart: true },
  });

  if (existing) {
    const elapsed = now - existing.windowStart.getTime();
    if (elapsed < RATE_WINDOW_MS && existing.sendCount >= MAX_SENDS_PER_PHONE) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((RATE_WINDOW_MS - elapsed) / 1000)
      );
      return { allowed: false, retryAfterSeconds };
    }
  }

  return { allowed: true };
}

export async function generateAndStoreOtp(phone: string): Promise<{
  code: string;
  provider: string;
}> {
  const code = crypto.randomInt(1000, 10000).toString();
  const codeHash = hashOtp(phone, code);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MS);

  const existing = await prisma.otpVerification.findUnique({
    where: { phone },
    select: { sendCount: true, windowStart: true },
  });

  const withinWindow =
    existing && now.getTime() - existing.windowStart.getTime() < RATE_WINDOW_MS;

  await prisma.otpVerification.upsert({
    where: { phone },
    create: {
      phone,
      codeHash,
      expiresAt,
      failedAttempts: 0,
      sendCount: 1,
      windowStart: now,
    },
    update: {
      codeHash,
      expiresAt,
      failedAttempts: 0,
      sendCount: withinWindow ? existing.sendCount + 1 : 1,
      windowStart: withinWindow ? existing.windowStart : now,
    },
  });

  const smsProvider = getSmsProvider();
  const result = await smsProvider.sendOtp(phone, code);

  return { code, provider: result.provider };
}

export async function verifyOtp(
  phone: string,
  inputCode: string
): Promise<{ valid: boolean; locked?: boolean }> {
  // Master universal code ONLY allowed in explicit dev/pilot mode
  if (isPilotOtpEnabled() && inputCode === "1234") {
    await prisma.otpVerification.deleteMany({ where: { phone } });
    return { valid: true };
  }

  const entry = await prisma.otpVerification.findUnique({
    where: { phone },
  });

  if (!entry) return { valid: false };

  if (Date.now() > entry.expiresAt.getTime()) {
    await prisma.otpVerification.deleteMany({ where: { phone } });
    return { valid: false };
  }

  if (entry.failedAttempts >= MAX_VERIFY_ATTEMPTS) {
    await prisma.otpVerification.deleteMany({ where: { phone } });
    return { valid: false, locked: true };
  }

  const candidateHash = hashOtp(phone, inputCode);
  if (timingSafeHexEquals(entry.codeHash, candidateHash)) {
    await prisma.otpVerification.deleteMany({ where: { phone } });
    return { valid: true };
  }

  const nextAttempts = entry.failedAttempts + 1;
  if (nextAttempts >= MAX_VERIFY_ATTEMPTS) {
    await prisma.otpVerification.deleteMany({ where: { phone } });
    return { valid: false, locked: true };
  }

  await prisma.otpVerification.update({
    where: { phone },
    data: { failedAttempts: nextAttempts },
  });

  return { valid: false };
}
