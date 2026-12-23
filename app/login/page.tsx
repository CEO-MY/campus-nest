"use client";

import { Suspense, useState, useRef, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AppIcon } from "@/components/AppIcon";
import { SUPPORT_WHATSAPP_URL } from "@/lib/support-contact";

type UserRoleOption = "AGENT" | "HOSTEL_MANAGER" | "STUDENT";

const ROLE_OPTIONS: {
  id: UserRoleOption;
  label: string;
  sublabel: string;
  icon: string;
}[] = [
  {
    id: "AGENT",
    label: "Campus Agent",
    sublabel: "Agents & listings",
    icon: "support_agent",
  },
  {
    id: "HOSTEL_MANAGER",
    label: "Manager",
    sublabel: "Beds & escrow",
    icon: "apartment",
  },
  {
    id: "STUDENT",
    label: "Student",
    sublabel: "Saved & passes",
    icon: "school",
  },
];

function getSafeNextPath(rawNext: string | null): string | null {
  if (!rawNext) return null;
  if (!rawNext.startsWith("/") || rawNext.startsWith("//") || rawNext.startsWith("/login")) {
    return null;
  }
  return rawNext;
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] bg-surface flex items-center justify-center px-4">
          <div className="text-center space-y-2">
            <AppIcon name="progress_activity" className="text-3xl text-secondary animate-spin" />
            <p className="font-label-mono text-xs text-on-surface-variant uppercase tracking-wider">
              Loading Sign In…
            </p>
          </div>
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const safeNextPath = getSafeNextPath(searchParams.get("next"));
  const [step, setStep] = useState<"PHONE" | "OTP">("PHONE");
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<UserRoleOption>("STUDENT");
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", ""]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [pilotMode, setPilotMode] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);

  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data) => {
        if (typeof data.pilotMode === "boolean") {
          setPilotMode(data.pilotMode);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  const otpCode = otpDigits.join("");

  const handleSendOtp = async (overridePhone?: string, overrideRole?: UserRoleOption) => {
    const targetPhone = overridePhone || phone;
    const targetRole = overrideRole || role;

    if (!targetPhone || targetPhone.trim().length < 9) {
      setError("Please enter a valid 10-digit Ghanaian mobile number.");
      return;
    }

    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: targetPhone }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to send verification code");
      }

      setPhone(targetPhone);
      setRole(targetRole);
      setDevOtpHint(data.devOtp || null);
      setStep("OTP");
      setOtpDigits(["", "", "", ""]);
      setResendTimer(60);
      setTimeout(() => otpRefs.current[0]?.focus(), 150);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  const submitOtpCode = async (codeToVerify: string) => {
    if (codeToVerify.length !== 4) return;
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone,
          code: codeToVerify,
          role,
          fullName: fullName.trim() || undefined,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Invalid OTP code");
      }

      if (safeNextPath) {
        router.push(safeNextPath);
      } else if (data.user.role === "ADMIN") {
        router.push("/admin");
      } else if (data.user.role === "HOSTEL_MANAGER") {
        router.push("/manager");
      } else if (data.user.role === "AGENT") {
        router.push("/dashboard");
      } else {
        router.push("/bookings");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to verify");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    submitOtpCode(otpCode);
  };

  const handleOtpChange = (index: number, value: string) => {
    const clean = value.replace(/\D/g, "");
    if (!clean) {
      const next = [...otpDigits];
      next[index] = "";
      setOtpDigits(next);
      return;
    }

    if (clean.length > 1) {
      const chars = clean.slice(0, 4).split("");
      const next = ["", "", "", ""];
      chars.forEach((c, i) => {
        next[i] = c;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(chars.length, 3);
      otpRefs.current[focusIdx]?.focus();
      if (chars.length === 4) {
        submitOtpCode(next.join(""));
      }
      return;
    }

    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);

    if (index < 3) {
      otpRefs.current[index + 1]?.focus();
    } else if (next.every((d) => d !== "")) {
      submitOtpCode(next.join(""));
    }
  };

  const handleOtpKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  return (
    <div className="cn-login-shell min-h-[100dvh] bg-surface flex flex-col justify-between px-4 py-3">
      {/* Compact Top Bar */}
      <header className="w-full max-w-md mx-auto flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-label-mono font-semibold text-on-surface-variant hover:text-secondary transition-colors py-1 px-2 rounded-lg hover:bg-surface-container-low"
        >
          <AppIcon name="arrow_back" className="text-[16px]" />
          <span>Back to Hostels</span>
        </Link>

        <span className="inline-flex items-center gap-1.5 font-label-mono text-[10px] text-secondary bg-secondary-container/40 px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">
          <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
          CampusNest Ghana
        </span>
      </header>

      <aside className="cn-login-story" aria-label="About CampusNest">
        <img src="/images/hostels/photo-1522708323590-d24dbb6b0267.jpg" alt="" />
        <div className="cn-login-story-copy">
          <p>CampusNest · UPSA</p>
          <h2>Find your campus home here.</h2>
          <span>Explore student accommodation near campus and manage your CampusNest activity.</span>
        </div>
      </aside>

      {/* Sign-in card */}
      <main className="cn-flow cn-login w-full max-w-md mx-auto my-auto py-2">
        <div className="cn-login-card bg-surface-container-lowest rounded-2xl shadow-lg border border-surface-container p-5 sm:p-6 space-y-4">
          {/* 2-Step Visual Flow Progress */}
          <div className="flex items-center justify-between pb-3 border-b border-surface-container text-xs font-label-mono">
            <button
              type="button"
              onClick={() => {
                setStep("PHONE");
                setError(null);
              }}
              className={`flex items-center gap-1.5 font-bold transition cursor-pointer ${
                step === "PHONE"
                  ? "text-secondary"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-extrabold ${
                  step === "PHONE"
                    ? "bg-secondary text-white"
                    : "bg-secondary-container text-on-secondary-container"
                }`}
              >
                {step === "OTP" ? "✓" : "1"}
              </span>
              <span>1. Enter Phone</span>
            </button>

            <div className="h-[1px] flex-1 mx-3 bg-surface-container" />

            <div
              className={`flex items-center gap-1.5 font-bold ${
                step === "OTP"
                  ? "text-secondary"
                  : "text-on-surface-variant/40"
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-extrabold ${
                  step === "OTP"
                    ? "bg-secondary text-white"
                    : "bg-surface-container text-on-surface-variant/50"
                }`}
              >
                2
              </span>
              <span>2. Verify OTP</span>
            </div>
          </div>

          <div>
            <h1 className="font-headline-md text-xl font-extrabold text-on-surface tracking-tight">
              {step === "PHONE"
                ? "Sign in to CampusNest"
                : "Enter Verification Code"}
            </h1>
            <p className="font-body-sm text-xs text-on-surface-variant mt-0.5">
              {step === "PHONE"
                ? "Use your Ghanaian mobile number to access your portal."
                : `4-digit code sent to +233 ${phone.replace(/^0/, "")}`}
            </p>
          </div>

          {error && (
            <div className="p-2.5 rounded-xl bg-error-container/60 border border-error/20 flex items-start gap-2 text-on-error-container text-xs font-medium">
              <AppIcon name="error" className="text-[16px] text-error shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {step === "PHONE" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendOtp();
              }}
              className="space-y-3.5"
            >
              {/* Role Selector */}
              <div>
                <label className="block font-label-md text-xs font-bold text-on-surface mb-1.5">
                  Select Portal
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {ROLE_OPTIONS.map((item) => {
                    const active = role === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setRole(item.id)}
                        className={`flex flex-col items-center text-center py-2 px-1.5 rounded-xl border transition-all cursor-pointer ${
                          active
                            ? "border-secondary bg-secondary-container/25 text-on-surface ring-1 ring-secondary"
                            : "border-surface-container bg-surface-container-low/50 text-on-surface-variant hover:bg-surface-container-low"
                        }`}
                      >
                        <div
                          className={`w-6 h-6 rounded-lg flex items-center justify-center mb-1 ${
                            active
                              ? "bg-secondary text-white"
                              : "bg-surface-container text-on-surface-variant"
                          }`}
                        >
                          <AppIcon name={item.icon} className="text-[15px]" />
                        </div>
                        <span className="font-label-md text-[11px] font-bold leading-tight">
                          {item.label}
                        </span>
                        <span className="font-body-sm text-[11px] text-on-surface-variant leading-tight">
                          {item.sublabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Ghana Phone Input */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="login-phone" className="font-label-md text-xs font-bold text-on-surface">
                    Mobile Number
                  </label>
                  <span className="font-label-mono text-[11px] text-secondary font-semibold">
                    MTN • Telecel • AT
                  </span>
                </div>
                <div className="flex items-center rounded-xl bg-surface-container-low border border-outline-variant/40 focus-within:border-secondary focus-within:ring-1 focus-within:ring-secondary px-3 h-10 transition-colors">
                  <div className="flex items-center gap-1.5 pr-2.5 border-r border-outline-variant/40 text-on-surface font-label-mono text-xs font-bold shrink-0">
                    <span aria-hidden="true">🇬🇭</span>
                    <span>+233</span>
                  </div>
                  <input
                    id="login-phone"
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                    placeholder="024 123 4567"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="flex-1 bg-transparent px-3 font-label-mono text-sm font-semibold text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none"
                  />
                  {phone && (
                    <button
                      type="button"
                      onClick={() => setPhone("")}
                      aria-label="Clear phone number"
                      className="text-on-surface-variant hover:text-on-surface p-1 cursor-pointer"
                    >
                      <AppIcon name="cancel" className="text-[15px]" />
                    </button>
                  )}
                </div>
              </div>

              {/* Full Name (Optional) */}
              <div>
                <label htmlFor="login-fullname" className="block font-label-md text-xs font-bold text-on-surface mb-1">
                  Full Name{" "}
                  <span className="font-normal text-on-surface-variant">
                    (Optional)
                  </span>
                </label>
                <div className="flex items-center rounded-xl bg-surface-container-low border border-outline-variant/40 focus-within:border-secondary focus-within:ring-1 focus-within:ring-secondary px-3 h-10 transition-colors">
                  <AppIcon name="badge" className="text-[17px] text-on-surface-variant mr-2" />
                  <input
                    id="login-fullname"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    placeholder="e.g. Ama Boateng"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="flex-1 bg-transparent font-body-sm text-sm text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-xl bg-primary-container hover:bg-on-surface text-on-primary font-headline-sm text-sm font-bold flex items-center justify-center gap-2 shadow-md active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <>
                    <AppIcon name="progress_activity" className="text-[18px] animate-spin" />
                    <span>Sending SMS Code…</span>
                  </>
                ) : (
                  <>
                    <span>Continue to Verification</span>
                    <AppIcon name="arrow_forward" className="text-[18px] text-secondary-fixed" />
                  </>
                )}
              </button>

              {/* Quick Pilot Persona Fills with 1-Click Code Generation (Dev/Pilot only) */}
              {pilotMode && (
              <div className="pt-2 border-t border-surface-container space-y-2">
                <div className="flex items-center justify-between text-[10px] font-label-mono uppercase tracking-wider text-on-surface-variant font-bold">
                  <span>Pilot Quick Logins (1-Tap OTP)</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-[11px] font-label-mono">
                  <button
                    type="button"
                    onClick={() => {
                      setFullName("Kofi Mensah");
                      handleSendOtp("0240001122", "AGENT");
                    }}
                    className="p-2 rounded-xl bg-secondary-container/20 hover:bg-secondary-container/40 border border-secondary/30 text-center text-on-surface transition font-semibold"
                    title="Sign in as Agent"
                  >
                    <div className="text-[13px] mb-0.5">🕵️</div>
                    <div className="font-bold text-secondary text-[11px]">Agent</div>
                    <div className="text-[9px] text-on-surface-variant">0240001122</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFullName("Kwame Mensah");
                      handleSendOtp("0241112233", "HOSTEL_MANAGER");
                    }}
                    className="p-2 rounded-xl bg-surface-container-low hover:bg-surface-container border border-surface-container text-center text-on-surface transition font-semibold"
                    title="Sign in as Manager"
                  >
                    <div className="text-[13px] mb-0.5">🏢</div>
                    <div className="font-bold text-[11px]">Manager</div>
                    <div className="text-[9px] text-on-surface-variant">0241112233</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFullName("CampusNest QC Lead");
                      handleSendOtp("0200000001", "AGENT");
                    }}
                    className="p-2 rounded-xl bg-surface-container-low hover:bg-surface-container border border-surface-container text-center text-on-surface transition font-semibold"
                    title="Sign in as Admin"
                  >
                    <div className="text-[13px] mb-0.5">🛡️</div>
                    <div className="font-bold text-[11px]">Admin</div>
                    <div className="text-[9px] text-on-surface-variant">0200000001</div>
                  </button>
                </div>
              </div>
              )}
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-label-mono text-xs font-bold text-on-surface uppercase tracking-wider">
                  4-Digit SMS Code
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStep("PHONE");
                    setError(null);
                  }}
                  className="font-label-mono text-xs text-secondary font-bold hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <AppIcon name="edit" className="text-[14px]" />
                  Change Number
                </button>
              </div>

              <div className="grid grid-cols-4 gap-3">
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? "one-time-code" : "off"}
                    aria-label={`Verification code digit ${idx + 1}`}
                    maxLength={4}
                    value={digit}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    className="h-12 w-full rounded-xl bg-surface-container-low border-2 border-outline-variant/40 focus:border-secondary focus:bg-surface-container-lowest text-center font-label-mono text-2xl font-extrabold text-on-surface focus:outline-none transition-all"
                  />
                ))}
              </div>

              {/* Dev/Pilot OTP Auto-Fill Banner */}
              {devOtpHint && (
                <div className="p-3 rounded-xl bg-secondary-container/30 border border-secondary/35 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-on-surface font-medium min-w-0">
                    <AppIcon name="key" className="text-[18px] text-secondary shrink-0" />
                    <div className="truncate">
                      <span className="text-on-surface-variant text-[11px]">Pilot Code: </span>
                      <span className="font-label-mono font-extrabold text-secondary text-sm">
                        {devOtpHint}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const chars = devOtpHint.slice(0, 4).split("");
                      setOtpDigits(chars);
                      submitOtpCode(devOtpHint.slice(0, 4));
                    }}
                    className="px-3 py-1.5 rounded-lg bg-secondary text-white font-label-mono text-xs font-bold hover:bg-on-secondary-container transition shrink-0 cursor-pointer shadow-xs"
                  >
                    Auto-Fill &amp; Enter →
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || otpCode.length < 4}
                className="w-full h-11 rounded-xl bg-secondary hover:bg-on-secondary-container text-white font-headline-sm text-sm font-bold flex items-center justify-center gap-2 shadow-md active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <>
                    <AppIcon name="progress_activity" className="text-[18px] animate-spin" />
                    <span>Verifying Access…</span>
                  </>
                ) : (
                  <>
                    <AppIcon name="verified_user" className="text-[18px]" />
                    <span>
                      Verify &amp; Enter{" "}
                      {role === "AGENT"
                        ? "Agent Dashboard"
                        : role === "HOSTEL_MANAGER"
                        ? "Manager Portal"
                        : "Dashboard"}
                    </span>
                  </>
                )}
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  disabled={resendTimer > 0 || loading}
                  onClick={() => handleSendOtp()}
                  className="font-label-mono text-xs text-on-surface-variant hover:text-secondary disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {resendTimer > 0
                    ? `Resend code in ${resendTimer}s`
                    : "Didn't receive code? Resend SMS"}
                </button>
              </div>
            </form>
          )}
        </div>
      </main>

      {/* Compact Footer */}
      <footer className="w-full max-w-md mx-auto flex items-center justify-between text-[11px] font-label-mono text-on-surface-variant">
        <span>© CampusNest Ghana</span>
        <a
          href={SUPPORT_WHATSAPP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-secondary font-bold hover:underline flex items-center gap-1"
        >
          <AppIcon name="support_agent" className="text-[13px]" />
          Agent Help
        </a>
      </footer>
    </div>
  );
}
