import crypto from "crypto";

export function isLiveMoMoConfigured(): boolean {
  return Boolean(process.env.PAYSTACK_SECRET_KEY?.trim());
}

function getPaystackSecret(): string {
  const key = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!key) {
    throw new Error("PAYSTACK_SECRET_KEY is not configured.");
  }
  return key;
}

export interface PaystackInitParams {
  phone: string;
  amountGhs: number;
  reference: string;
  callbackUrl: string;
  metadata?: Record<string, unknown>;
}

export interface PaystackInitResult {
  authorizationUrl: string;
  accessCode: string;
  reference: string;
}

export async function initializePaystackMoMo(
  params: PaystackInitParams
): Promise<PaystackInitResult> {
  const secret = getPaystackSecret();
  const digits = params.phone.replace(/\D/g, "");
  // Paystack requires an email field; derive a deterministic phone-based alias
  const syntheticEmail = `${digits}@students.campusnest.gh`;

  const res = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: syntheticEmail,
      amount: Math.round(params.amountGhs * 100), // GHS -> pesewas
      currency: "GHS",
      reference: params.reference,
      callback_url: params.callbackUrl,
      channels: ["mobile_money"],
      metadata: params.metadata || {},
    }),
  });

  const payload = await res.json();
  if (!res.ok || !payload.status || !payload.data?.authorization_url) {
    throw new Error(
      payload.message || "Failed to initialize Paystack MoMo checkout."
    );
  }

  return {
    authorizationUrl: payload.data.authorization_url,
    accessCode: payload.data.access_code,
    reference: payload.data.reference,
  };
}

export async function verifyPaystackTransaction(reference: string): Promise<{
  paid: boolean;
  amountGhs: number;
  currency: string | null;
  channel: string | null;
}> {
  const secret = getPaystackSecret();
  const res = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    {
      headers: {
        Authorization: `Bearer ${secret}`,
      },
    }
  );

  const payload = await res.json();
  if (!res.ok || !payload.status) {
    return { paid: false, amountGhs: 0, currency: null, channel: null };
  }

  const paid = payload.data?.status === "success";
  const amountGhs = Number(payload.data?.amount || 0) / 100;
  const currency = payload.data?.currency
    ? String(payload.data.currency).toUpperCase()
    : null;
  const channel = payload.data?.channel || null;

  return { paid, amountGhs, currency, channel };
}

export function verifyPaystackWebhookSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  if (!signatureHeader || !process.env.PAYSTACK_SECRET_KEY) return false;
  const expected = crypto
    .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY.trim())
    .update(rawBody)
    .digest("hex");

  const bufA = Buffer.from(expected, "utf8");
  const bufB = Buffer.from(signatureHeader, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export type GhanaMoMoNetworkCode = "MTN" | "VOD" | "ATL";

export interface GhanaBankOption {
  code: string;
  name: string;
}

export const FALLBACK_GHANA_BANKS: GhanaBankOption[] = [
  { code: "GH040100", name: "GCB Bank" },
  { code: "GH130100", name: "Ecobank Ghana" },
  { code: "GH030100", name: "Absa Bank Ghana" },
  { code: "GH240100", name: "Fidelity Bank Ghana" },
  { code: "GH190100", name: "Stanbic Bank Ghana" },
  { code: "GH140100", name: "CalBank" },
  { code: "GH120100", name: "Zenith Bank Ghana" },
  { code: "GH280100", name: "Access Bank Ghana" },
  { code: "GH060100", name: "UBA Ghana" },
  { code: "GH340100", name: "Consolidated Bank Ghana (CBG)" },
];

export function toGhanaLocal10Digits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("233") && digits.length >= 12) {
    return "0" + digits.slice(3, 12);
  }
  if (digits.startsWith("0") && digits.length >= 10) {
    return digits.slice(0, 10);
  }
  return digits.length === 9 ? "0" + digits : digits;
}

export async function listGhanaBanks(): Promise<GhanaBankOption[]> {
  if (!isLiveMoMoConfigured()) return FALLBACK_GHANA_BANKS;
  try {
    const secret = getPaystackSecret();
    const res = await fetch(
      "https://api.paystack.co/bank?country=ghana&type=ghipss",
      {
        headers: { Authorization: `Bearer ${secret}` },
      }
    );
    const payload = await res.json();
    if (!res.ok || !payload.status || !Array.isArray(payload.data)) {
      return FALLBACK_GHANA_BANKS;
    }
    return payload.data.map((b: { code: string; name: string }) => ({
      code: String(b.code),
      name: String(b.name),
    }));
  } catch {
    return FALLBACK_GHANA_BANKS;
  }
}

export async function createPaystackTransferRecipient(params: {
  type: "mobile_money" | "ghipss";
  name: string;
  accountNumber: string;
  bankCode: string;
}): Promise<{ recipientCode: string }> {
  const secret = getPaystackSecret();
  const res = await fetch("https://api.paystack.co/transferrecipient", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      type: params.type,
      name: params.name,
      account_number: params.accountNumber,
      bank_code: params.bankCode,
      currency: "GHS",
    }),
  });

  const payload = await res.json();
  if (!res.ok || !payload.status || !payload.data?.recipient_code) {
    throw new Error(
      payload.message || "Failed to register Paystack transfer recipient."
    );
  }

  return { recipientCode: String(payload.data.recipient_code) };
}

export class PaystackTransferError extends Error {
  readonly isDefinitiveRejection: boolean;
  readonly statusCode?: number;

  constructor(
    message: string,
    options: { isDefinitiveRejection: boolean; statusCode?: number }
  ) {
    super(message);
    this.name = "PaystackTransferError";
    this.isDefinitiveRejection = options.isDefinitiveRejection;
    this.statusCode = options.statusCode;
  }
}

export async function initiatePaystackTransfer(params: {
  amountGhs: number;
  recipientCode: string;
  reference: string;
  reason: string;
}): Promise<{ transferCode: string; reference: string; status: string }> {
  const secret = getPaystackSecret();
  const res = await fetch("https://api.paystack.co/transfer", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      source: "balance",
      amount: Math.round(params.amountGhs * 100),
      recipient: params.recipientCode,
      reference: params.reference,
      reason: params.reason,
      currency: "GHS",
    }),
  });

  let payload: {
    status?: boolean;
    message?: string;
    data?: { transfer_code?: string; reference?: string; status?: string };
  } | null = null;
  try {
    payload = await res.json();
  } catch {
    throw new PaystackTransferError(
      "Unexpected response from Paystack while initiating transfer.",
      { isDefinitiveRejection: false, statusCode: res.status }
    );
  }

  if (!res.ok) {
    const isDefinitiveRejection =
      res.status >= 400 && res.status < 500 && res.status !== 408;
    throw new PaystackTransferError(
      payload?.message || "Failed to initiate Paystack transfer.",
      { isDefinitiveRejection, statusCode: res.status }
    );
  }

  if (!payload?.status) {
    throw new PaystackTransferError(
      payload?.message || "Paystack rejected the transfer request.",
      { isDefinitiveRejection: true, statusCode: res.status }
    );
  }

  if (!payload.data?.transfer_code) {
    throw new PaystackTransferError(
      payload?.message || "Paystack did not return a transfer confirmation code.",
      { isDefinitiveRejection: false, statusCode: res.status }
    );
  }

  return {
    transferCode: String(payload.data.transfer_code),
    reference: String(payload.data.reference || params.reference),
    status: String(payload.data.status || "pending").toUpperCase(),
  };
}

export class PaystackRefundError extends Error {
  readonly isDefinitiveRejection: boolean;
  readonly statusCode?: number;

  constructor(
    message: string,
    options: { isDefinitiveRejection: boolean; statusCode?: number }
  ) {
    super(message);
    this.name = "PaystackRefundError";
    this.isDefinitiveRejection = options.isDefinitiveRejection;
    this.statusCode = options.statusCode;
  }
}

export async function createPaystackRefund(params: {
  transactionReference: string;
  amountGhs?: number;
  reason?: string;
}): Promise<{ refundReference: string; status: string }> {
  const secret = getPaystackSecret();
  const res = await fetch("https://api.paystack.co/refund", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      transaction: params.transactionReference,
      ...(params.amountGhs ? { amount: Math.round(params.amountGhs * 100) } : {}),
      ...(params.reason ? { merchant_note: params.reason } : {}),
    }),
  });

  let payload: {
    status?: boolean;
    message?: string;
    data?: { id?: string | number; transaction_reference?: string; status?: string };
  } | null = null;
  try {
    payload = await res.json();
  } catch {
    throw new PaystackRefundError(
      "Unexpected response from Paystack while initiating refund.",
      { isDefinitiveRejection: false, statusCode: res.status }
    );
  }

  if (!res.ok) {
    const isDefinitiveRejection =
      res.status >= 400 && res.status < 500 && res.status !== 408;
    throw new PaystackRefundError(
      payload?.message || "Failed to initiate Paystack refund.",
      { isDefinitiveRejection, statusCode: res.status }
    );
  }

  if (!payload?.status) {
    throw new PaystackRefundError(
      payload?.message || "Paystack rejected the refund request.",
      { isDefinitiveRejection: true, statusCode: res.status }
    );
  }

  return {
    refundReference: String(
      payload.data?.id || payload.data?.transaction_reference || params.transactionReference
    ),
    status: String(payload.data?.status || "pending").toUpperCase(),
  };
}
