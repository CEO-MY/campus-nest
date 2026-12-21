export interface SmsSendResult {
  delivered: boolean;
  provider: string;
}

export interface SmsProvider {
  readonly name: string;
  sendOtp(phone: string, code: string): Promise<SmsSendResult>;
}

class DevConsoleSmsProvider implements SmsProvider {
  readonly name = "dev-console";

  async sendOtp(phone: string, code: string): Promise<SmsSendResult> {
    console.log(`\n========================================`);
    console.log(`[CAMPUSNEST SMS - DEV] To: ${phone}`);
    console.log(`OTP Code: ${code} (Valid for 15 minutes)`);
    console.log(`========================================\n`);
    return { delivered: true, provider: this.name };
  }
}

class ArkeselSmsProvider implements SmsProvider {
  readonly name = "arkesel";

  constructor(
    private readonly apiKey: string,
    private readonly senderId: string
  ) {}

  async sendOtp(phone: string, code: string): Promise<SmsSendResult> {
    const recipient = phone.replace(/^\+/, "");
    const res = await fetch("https://sms.arkesel.com/api/v2/sms/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": this.apiKey,
      },
      body: JSON.stringify({
        sender: this.senderId,
        message: `Your CampusNest verification code is ${code}. Valid for 15 minutes. Do not share this code.`,
        recipients: [recipient],
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Arkesel SMS failed (${res.status}): ${detail}`);
    }

    return { delivered: true, provider: this.name };
  }
}

class HubtelSmsProvider implements SmsProvider {
  readonly name = "hubtel";

  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    private readonly senderId: string
  ) {}

  async sendOtp(phone: string, code: string): Promise<SmsSendResult> {
    const authToken = Buffer.from(
      `${this.clientId}:${this.clientSecret}`
    ).toString("base64");
    const to = phone.replace(/^\+/, "");

    const res = await fetch("https://smsc.hubtel.com/v1/messages/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${authToken}`,
      },
      body: JSON.stringify({
        From: this.senderId,
        To: to,
        Content: `Your CampusNest verification code is ${code}. Valid for 15 minutes.`,
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Hubtel SMS failed (${res.status}): ${detail}`);
    }

    return { delivered: true, provider: this.name };
  }
}

export function getSmsProvider(): SmsProvider {
  const preferred = process.env.SMS_PROVIDER?.toLowerCase();
  const senderId = process.env.SMS_SENDER_ID?.trim() || "CampusNest";

  const arkeselKey = process.env.ARKESEL_API_KEY?.trim();
  const hubtelId = process.env.HUBTEL_CLIENT_ID?.trim();
  const hubtelSecret = process.env.HUBTEL_CLIENT_SECRET?.trim();

  if (process.env.NODE_ENV === "production" && preferred === "dev") {
    throw new Error(
      "A real SMS provider must be configured in production; SMS_PROVIDER cannot be dev."
    );
  }

  if (preferred === "arkesel" || (!preferred && arkeselKey)) {
    if (arkeselKey) {
      return new ArkeselSmsProvider(arkeselKey, senderId);
    }
  }

  if (preferred === "hubtel" || (!preferred && hubtelId && hubtelSecret)) {
    if (hubtelId && hubtelSecret) {
      return new HubtelSmsProvider(hubtelId, hubtelSecret, senderId);
    }
  }

  if (process.env.NODE_ENV === "production") {
    if (preferred) {
      throw new Error(
        `SMS provider "${preferred}" selected, but required credentials are missing.`
      );
    }
    throw new Error(
      "A real SMS provider must be configured in production (set ARKESEL_API_KEY or HUBTEL_CLIENT_ID/HUBTEL_CLIENT_SECRET)."
    );
  }

  return new DevConsoleSmsProvider();
}
