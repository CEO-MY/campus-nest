"use client";

import { Suspense, useEffect, useState, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { formatGHS } from "@/lib/utils";
import { calculateBookingPricing } from "@/lib/pricing";
import { Logo } from "@/components/Logo";
import { AppIcon } from "@/components/AppIcon";
import { SUPPORT_PHONE_E164 } from "@/lib/support-contact";

interface RoomData {
  id: string;
  roomType: string;
  price: number;
  pricePeriod: string;
  capacity: number;
  amenities: string[];
  photos: string[];
  hostel: {
    id: string;
    name: string;
    addressDescription: string;
    campusVicinity: string;
    coverImage: string | null;
  };
  agent: { fullName: string | null; phone: string } | null;
}

type DetectedNetwork = "MTN" | "TELECEL" | "AT" | null;

function detectGhanaNetwork(rawPhone: string): {
  network: DetectedNetwork;
  label: string;
  badgeText: string;
  pillClasses: string;
  shortCode: string;
} {
  const digits = rawPhone.replace(/\D/g, "");
  let prefix = "";
  if (digits.startsWith("233") && digits.length >= 5) {
    prefix = "0" + digits.slice(3, 5);
  } else if (digits.startsWith("0") && digits.length >= 3) {
    prefix = digits.slice(0, 3);
  } else if (digits.length >= 2 && !digits.startsWith("0")) {
    prefix = "0" + digits.slice(0, 2);
  }

  if (["024", "025", "053", "054", "055", "059"].includes(prefix)) {
    return {
      network: "MTN",
      label: "MTN Mobile Money",
      badgeText: "Locked to MTN MoMo",
      pillClasses: "bg-amber-100 text-amber-900 border-amber-300",
      shortCode: "MTN",
    };
  }
  if (["020", "050"].includes(prefix)) {
    return {
      network: "TELECEL",
      label: "Telecel Cash",
      badgeText: "Locked to Telecel Cash",
      pillClasses: "bg-red-100 text-red-800 border-red-300",
      shortCode: "TC",
    };
  }
  if (["026", "027", "056", "057"].includes(prefix)) {
    return {
      network: "AT",
      label: "AT Money",
      badgeText: "Locked to AT Money",
      pillClasses: "bg-sky-100 text-sky-900 border-sky-300",
      shortCode: "AT",
    };
  }

  return {
    network: null,
    label: "Enter your Ghana MoMo number",
    badgeText: "Auto-detecting network…",
    pillClasses:
      "bg-surface-container text-on-surface-variant border-outline-variant/40",
    shortCode: "GH",
  };
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-surface">
          <div className="text-center space-y-3">
            <AppIcon name="lock" className="text-4xl text-secondary animate-pulse" />
            <p className="font-label-mono text-xs text-on-surface-variant uppercase tracking-wider">
              Loading Escrow Checkout…
            </p>
          </div>
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}

function CheckoutContent() {
  const params = useParams();
  const router = useRouter();
  const roomId = params?.id as string;

  const [room, setRoom] = useState<RoomData | null>(null);
  const [loading, setLoading] = useState(true);

  // Tenancy term & student details
  const [term, setTerm] = useState<"full" | "semester">("full");
  const [studentName, setStudentName] = useState("");
  const [phone, setPhone] = useState("");

  // Number verification flow
  const [verifyStep, setVerifyStep] = useState<"INPUT" | "OTP_SENT" | "VERIFIED">("INPUT");
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", ""]);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [resendTimer, setResendTimer] = useState(0);

  // Payment prompt & processing
  const [liveMoMo, setLiveMoMo] = useState(false);
  const [showUssdModal, setShowUssdModal] = useState(false);
  const [showExplainer, setShowExplainer] = useState(false);
  const [processing, setProcessing] = useState(false);

  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (typeof data?.liveMoMo === "boolean") {
          setLiveMoMo(data.liveMoMo);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!roomId) return;
    fetch(`/api/rooms/${roomId}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.success && data.room) {
          setRoom(data.room);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [roomId]);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  const detected = detectGhanaNetwork(phone);
  const {
    fullYearPrice: basePrice,
    semesterPrice,
    selectedPrice,
    scoutFee,
    totalAmount,
  } = calculateBookingPricing(
    room?.price || 0,
    room?.pricePeriod || "YEAR",
    term
  );

  const handlePhoneChange = (val: string) => {
    const cleaned = val.replace(/[^\d\s+]/g, "");
    setPhone(cleaned);
    // Reset verification if they edit the number after sending/verifying
    if (verifyStep !== "INPUT") {
      setVerifyStep("INPUT");
      setOtpDigits(["", "", "", ""]);
      setDevOtpHint(null);
    }
    setVerifyError(null);
  };

  const handleSendVerificationCode = async () => {
    const digitsOnly = phone.replace(/\D/g, "");
    if (digitsOnly.length < 9) {
      setVerifyError("Please enter a valid 10-digit Ghanaian mobile number.");
      return;
    }
    if (!detected.network) {
      setVerifyError(
        "Unrecognized prefix. Please enter an MTN (024/054/055/059), Telecel (020/050), or AT (026/027/056/057) number."
      );
      return;
    }

    setVerifyError(null);
    setOtpSending(true);
    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: digitsOnly }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not send verification code");
      }
      if (data.devOtp) {
        setDevOtpHint(data.devOtp);
      }
      setVerifyStep("OTP_SENT");
      setOtpDigits(["", "", "", ""]);
      setResendTimer(60);
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch (err: unknown) {
      setVerifyError(
        err instanceof Error ? err.message : "Failed to send SMS code"
      );
    } finally {
      setOtpSending(false);
    }
  };

  const verifyOtpCode = async (code: string) => {
    if (code.length !== 4) return;
    setVerifyError(null);
    setOtpVerifying(true);
    try {
      const digitsOnly = phone.replace(/\D/g, "");
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: digitsOnly,
          code,
          role: "STUDENT",
          fullName: studentName.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Incorrect verification code");
      }
      setVerifyStep("VERIFIED");
    } catch (err: unknown) {
      setVerifyError(
        err instanceof Error ? err.message : "Verification failed"
      );
    } finally {
      setOtpVerifying(false);
    }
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
      otpRefs.current[Math.min(chars.length, 3)]?.focus();
      if (chars.length === 4) verifyOtpCode(next.join(""));
      return;
    }
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (index < 3) {
      otpRefs.current[index + 1]?.focus();
    } else if (next.every((d) => d !== "")) {
      verifyOtpCode(next.join(""));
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

  const submitCheckout = async () => {
    setShowUssdModal(false);
    setProcessing(true);

    try {
      const digitsOnly = phone.replace(/\D/g, "");
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId,
          phone: digitsOnly,
          studentName: studentName.trim() || undefined,
          paymentMethod: detected.network?.toLowerCase() || "mtn",
          term: term === "full" ? "full" : "semester",
        }),
      });
      const data = await res.json();
      if (data.success) {
        if (data.mode === "paystack" && data.authorizationUrl) {
          window.location.href = data.authorizationUrl;
          return;
        }
        if (data.escrowPass) {
          sessionStorage.setItem("escrowPass", JSON.stringify(data.escrowPass));
          router.push(`/checkout/${roomId}/success?ref=${encodeURIComponent(data.escrowPass.reference)}`);
          return;
        }
      }
      setVerifyError(data.error || "Could not complete escrow reservation. Please try again.");
      setProcessing(false);
    } catch {
      setVerifyError("Network error while confirming payment. Please retry.");
      setProcessing(false);
    }
  };

  const handleOpenMoMoPrompt = () => {
    if (verifyStep !== "VERIFIED") {
      setVerifyError("Please verify your mobile number first before sending the MoMo prompt.");
      return;
    }
    if (liveMoMo) {
      void submitCheckout();
      return;
    }
    setShowUssdModal(true);
  };

  const handleApproved = async () => {
    await submitCheckout();
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface">
        <div className="text-center space-y-3">
          <AppIcon name="lock" className="text-4xl text-secondary animate-pulse" />
          <p className="font-label-mono text-xs text-on-surface-variant uppercase tracking-wider">
            Preparing your room reservation…
          </p>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface p-4">
        <div className="bg-surface-container-lowest rounded-2xl p-8 text-center shadow-sm border border-surface-container max-w-sm w-full space-y-3">
          <AppIcon name="error" className="text-4xl text-error" />
          <h2 className="font-headline-sm text-lg font-bold text-on-surface">
            Room Listing Not Found
          </h2>
          <p className="font-body-sm text-xs text-on-surface-variant">
            This room may have just been taken or removed.
          </p>
          <Link
            href="/"
            className="inline-block mt-2 px-4 py-2 bg-secondary text-white rounded-xl text-xs font-bold"
          >
            ← Browse Verified Hostels
          </Link>
        </div>
      </div>
    );
  }

  if (processing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface p-4">
        <div className="text-center space-y-4 max-w-xs">
          <AppIcon name="shield_locked" className="text-5xl text-secondary animate-pulse" />
          <div>
            <p className="font-headline-sm text-lg font-bold text-on-surface">
              Securing Your Move-In Pass…
            </p>
            <p className="font-body-sm text-xs text-on-surface-variant mt-1">
              Holding {formatGHS(totalAmount)} safely in escrow for{" "}
              {room.hostel?.name}
            </p>
          </div>
          <div className="w-48 h-1.5 bg-surface-container rounded-full mx-auto overflow-hidden">
            <div className="h-full bg-secondary rounded-full animate-pulse w-3/4" />
          </div>
        </div>
      </div>
    );
  }

  const scoutName = room.agent?.fullName || "CampusNest Support";
  const scoutPhone = room.agent?.phone || SUPPORT_PHONE_E164;
  const thumbPhoto =
    room.photos?.[0] ||
    room.hostel?.coverImage ||
    "/images/hostels/photo-1555854877-bab0e564b8d5.jpg";

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      {/* Clean Top Bar */}
      <header className="sticky top-0 z-40 bg-surface/90 backdrop-blur-xl border-b border-surface-container shadow-[0_1px_8px_rgba(11,28,48,0.04)]">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.back()}
              className="w-9 h-9 rounded-xl bg-surface-container-low hover:bg-surface-container flex items-center justify-center text-on-surface active:scale-95 transition-all cursor-pointer"
              aria-label="Go back"
            >
              <AppIcon name="arrow_back" className="text-[18px]" />
            </button>
            <div className="hidden sm:block">
              <Logo size="sm" />
            </div>
            <div className="sm:hidden">
              <h1 className="font-headline-sm text-sm font-bold text-on-surface">
                Reserve Room
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="text-xs font-semibold text-on-surface-variant hover:text-on-surface px-3 py-1.5 rounded-xl hover:bg-surface-container-low transition-colors"
            >
              Browse Hostels
            </Link>
            <button
              type="button"
              onClick={() => setShowExplainer(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-secondary-container/40 text-secondary text-xs font-semibold hover:bg-secondary-container/60 transition-colors cursor-pointer"
            >
              <AppIcon name="verified_user" className="text-[15px]" />
              <span>Payment Protected</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content: Warm 2-Column Desktop / Single-Column Mobile */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6 sm:py-8">
        {/* Stepper Header */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
          <div>
            <p className="font-label-mono text-[11px] uppercase tracking-wider text-secondary font-bold">
              Safe Room Reservation
            </p>
            <h1 className="font-headline-lg text-2xl sm:text-[28px] font-extrabold text-on-surface tracking-tight">
              Confirm &amp; Lock Your Bed
            </h1>
          </div>

          <div className="flex items-center gap-2 text-xs font-medium text-on-surface-variant">
            <span
              className={`px-2.5 py-1 rounded-full ${
                verifyStep === "VERIFIED"
                  ? "bg-secondary text-white font-bold"
                  : "bg-secondary-container/50 text-secondary font-bold"
              }`}
            >
              1. Verify Number
            </span>
            <span className="text-outline-variant">→</span>
            <span
              className={`px-2.5 py-1 rounded-full ${
                verifyStep === "VERIFIED"
                  ? "bg-secondary-container/50 text-secondary font-bold"
                  : "bg-surface-container text-on-surface-variant"
              }`}
            >
              2. MoMo Prompt
            </span>
            <span className="text-outline-variant">→</span>
            <span className="px-2.5 py-1 rounded-full bg-surface-container text-on-surface-variant">
              3. Move-In Pass
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Room Summary + Human Scout Connection + Plain-English Guarantee */}
          <div className="lg:col-span-5 space-y-4">
            {/* Room Summary Card */}
            <section className="bg-surface-container-lowest rounded-2xl p-5 shadow-sm border border-surface-container space-y-4">
              <div className="flex items-start gap-3.5">
                <img
                  src={thumbPhoto}
                  alt={room.hostel?.name || "Hostel"}
                  className="w-20 h-20 rounded-xl object-cover shrink-0 bg-surface-container"
                />
                <div className="min-w-0 flex-1">
                  <span className="inline-flex items-center gap-1 text-[10px] font-label-mono uppercase tracking-wider text-secondary font-bold bg-secondary-container/30 px-2 py-0.5 rounded-full">
                    <AppIcon name="verified" className="text-[12px]" />
                    Agent Inspected
                  </span>
                  <h2 className="font-headline-sm text-base font-bold text-on-surface mt-1 leading-snug">
                    {room.hostel?.name ?? "Verified Hostel"}
                  </h2>
                  <p className="font-body-sm text-xs text-on-surface-variant mt-0.5">
                    {room.roomType}
                  </p>
                  <p className="font-body-sm text-xs text-on-surface-variant flex items-center gap-1 mt-1">
                    <AppIcon name="location_on" className="text-[14px] text-secondary" />
                    <span className="truncate">
                      {room.hostel?.addressDescription}
                    </span>
                  </p>
                </div>
              </div>

              {/* Payment Plan Toggle */}
              <div className="pt-3 border-t border-surface-container">
                <label className="block font-label-md text-xs font-bold text-on-surface mb-2">
                  Choose Your Payment Plan
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setTerm("full")}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      term === "full"
                        ? "border-secondary bg-secondary-container/20 ring-1 ring-secondary"
                        : "border-surface-container bg-surface-container-low/50 hover:bg-surface-container-low"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-label-md text-xs font-bold text-on-surface">
                        Full Academic Year
                      </span>
                      <AppIcon name={term === "full"
                          ? "check_circle"
                          : "radio_button_unchecked"} className={`text-[16px] ${ term === "full" ? "text-secondary" : "text-outline-variant" }`} />
                    </div>
                    <p className="font-label-mono text-sm font-extrabold text-secondary mt-1">
                      {formatGHS(basePrice)}
                    </p>
                    <p className="text-[11px] text-on-surface-variant">
                      Both semesters
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTerm("semester")}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      term === "semester"
                        ? "border-secondary bg-secondary-container/20 ring-1 ring-secondary"
                        : "border-surface-container bg-surface-container-low/50 hover:bg-surface-container-low"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-label-md text-xs font-bold text-on-surface">
                        1st Semester
                      </span>
                      <AppIcon name={term === "semester"
                          ? "check_circle"
                          : "radio_button_unchecked"} className={`text-[16px] ${ term === "semester" ? "text-secondary" : "text-outline-variant" }`} />
                    </div>
                    <p className="font-label-mono text-sm font-extrabold text-on-surface mt-1">
                      {formatGHS(semesterPrice)}
                    </p>
                    <p className="text-[11px] text-on-surface-variant">
                      Split deposit plan
                    </p>
                  </button>
                </div>
              </div>
            </section>

            {/* Human Agent Card */}
            <section className="bg-surface-container-lowest rounded-2xl p-4 shadow-sm border border-surface-container flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-full bg-primary-container text-secondary-fixed flex items-center justify-center font-headline-sm font-bold text-sm shrink-0">
                  {scoutName
                    .split(" ")
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join("")}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="font-label-md text-xs font-bold text-on-surface truncate">
                      {scoutName}
                    </p>
                    <span className="w-2 h-2 rounded-full bg-secondary shrink-0" />
                  </div>
                  <p className="font-body-sm text-[11px] text-on-surface-variant leading-snug">
                    &ldquo;I inspected this room in person. Chat me before paying if you have questions.&rdquo;
                  </p>
                </div>
              </div>
              <a
                href={`https://wa.me/${scoutPhone.replace(/\D/g, "")}?text=${encodeURIComponent(
                  `Hi ${scoutName}, I'm about to reserve ${room.roomType} at ${room.hostel?.name} on CampusNest.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-xl bg-surface-container-high hover:bg-secondary hover:text-white text-secondary font-label-md text-xs font-bold flex items-center gap-1 shrink-0 transition-colors"
              >
                <AppIcon name="chat" className="text-[15px]" />
                <span>Ask Agent</span>
              </a>
            </section>

            {/* Plain-English Escrow Promise */}
            <section className="bg-surface-container-low rounded-2xl p-4 border border-surface-container space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AppIcon name="shield_locked" className="text-secondary text-[19px]" />
                  <h3 className="font-headline-sm text-sm font-bold text-on-surface">
                    Your Money Stays Safe Until Move-In
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowExplainer(true)}
                  className="text-xs font-semibold text-secondary hover:underline cursor-pointer"
                >
                  Details
                </button>
              </div>
              <p className="font-body-sm text-xs text-on-surface-variant leading-relaxed">
                We don&apos;t send your rent to the hostel right away. Your money
                is held safely until you arrive on campus, test the water and
                lights, and collect your physical room key.
              </p>
            </section>
          </div>

          {/* RIGHT COLUMN: Phone Number + Auto Network Lock + SMS Verification + Payment */}
          <div className="lg:col-span-7 bg-surface-container-lowest rounded-2xl p-6 sm:p-7 shadow-md border border-surface-container space-y-5">
            <div className="flex items-center justify-between border-b border-surface-container pb-4">
              <div>
                <h2 className="font-headline-md text-lg sm:text-xl font-bold text-on-surface">
                  Mobile Money Verification &amp; Payment
                </h2>
                <p className="font-body-sm text-xs text-on-surface-variant mt-0.5">
                  Enter your number — we automatically detect your network and verify it&apos;s yours before sending the payment prompt.
                </p>
              </div>
            </div>

            {verifyError && (
              <div className="p-3 rounded-xl bg-error-container/60 border border-error/20 flex items-start gap-2.5 text-on-error-container text-xs font-medium">
                <AppIcon name="error" className="text-[17px] text-error shrink-0 mt-0.5" />
                <span>{verifyError}</span>
              </div>
            )}

            {/* Student Name */}
            <div>
              <label className="block font-label-md text-xs font-bold text-on-surface mb-1.5">
                Your Full Name{" "}
                <span className="font-normal text-on-surface-variant">
                  (Shown on your Move-In Pass)
                </span>
              </label>
              <input
                type="text"
                placeholder="e.g. Abena Osei"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                className="w-full h-11 rounded-xl bg-surface-container-low border border-outline-variant/40 focus:border-secondary focus:ring-1 focus:ring-secondary px-3.5 text-sm text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none transition-all"
              />
            </div>

            {/* Phone Input + Automatic Network Lock */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-label-md text-xs font-bold text-on-surface">
                  Mobile Money Number
                </label>
                {/* Live Auto-Locked Network Pill */}
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-label-mono font-bold transition-all ${detected.pillClasses}`}
                >
                  {detected.network && (
                    <AppIcon name="lock" className="text-[13px]" />
                  )}
                  <span>{detected.badgeText}</span>
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex-1 flex items-center rounded-xl bg-surface-container-low border border-outline-variant/40 focus-within:border-secondary focus-within:ring-1 focus-within:ring-secondary px-3 h-12 transition-all">
                  <div className="flex items-center gap-1.5 pr-2.5 border-r border-outline-variant/40 text-on-surface font-label-mono text-xs font-bold shrink-0">
                    <span>🇬🇭</span>
                    <span>+233</span>
                  </div>
                  <input
                    type="tel"
                    placeholder="024 123 4567"
                    value={phone}
                    onChange={(e) => handlePhoneChange(e.target.value)}
                    disabled={verifyStep === "VERIFIED"}
                    className="flex-1 bg-transparent px-3 font-label-mono text-sm font-semibold text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none disabled:opacity-75"
                  />
                  {phone && (
                    <button
                      type="button"
                      onClick={() => handlePhoneChange("")}
                      className="text-on-surface-variant hover:text-on-surface p-1 cursor-pointer"
                      title="Change number"
                    >
                      <AppIcon name={verifyStep === "VERIFIED" ? "edit" : "cancel"} className="text-[16px]" />
                    </button>
                  )}
                </div>

                {verifyStep === "INPUT" && (
                  <button
                    type="button"
                    onClick={handleSendVerificationCode}
                    disabled={otpSending || phone.replace(/\D/g, "").length < 9}
                    className="h-12 px-4 rounded-xl bg-primary-container hover:bg-primary text-white font-label-md text-xs font-bold shrink-0 transition-all disabled:opacity-40 cursor-pointer flex items-center gap-1.5"
                  >
                    {otpSending ? (
                      <>
                        <AppIcon name="progress_activity" className="text-[16px] animate-spin" />
                        <span>Sending…</span>
                      </>
                    ) : (
                      <>
                        <span>Verify Number</span>
                        <AppIcon name="sms" className="text-[16px]" />
                      </>
                    )}
                  </button>
                )}
              </div>

              <p className="font-body-sm text-[11px] text-on-surface-variant">
                Supports <strong>MTN</strong> (024, 025, 053, 054, 055, 059),{" "}
                <strong>Telecel</strong> (020, 050), and <strong>AT</strong> (026, 027, 056, 057).
              </p>
            </div>

            {/* Step 2: SMS Verification Code Box */}
            {verifyStep === "OTP_SENT" && (
              <div className="p-4 rounded-2xl bg-surface-container-low border border-secondary/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-label-md text-xs font-bold text-on-surface">
                      Enter the 4-digit code sent to your SIM
                    </p>
                    <p className="text-[11px] text-on-surface-variant">
                      Confirming ownership of your {detected.label} number
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={resendTimer > 0 || otpSending}
                    onClick={handleSendVerificationCode}
                    className="font-label-mono text-[11px] text-secondary font-bold hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {resendTimer > 0 ? `Resend (${resendTimer}s)` : "Resend Code"}
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-2.5 max-w-xs">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        otpRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      className="h-12 w-full rounded-xl bg-surface-container-lowest border-2 border-outline-variant/40 focus:border-secondary text-center font-label-mono text-xl font-extrabold text-on-surface focus:outline-none transition-all"
                    />
                  ))}
                </div>

                {devOtpHint && (
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-secondary-container/40 border border-secondary/25 text-xs">
                    <span className="font-medium text-on-surface">
                      Dev Mode SMS Code:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const chars = devOtpHint.split("");
                        setOtpDigits(chars);
                        verifyOtpCode(devOtpHint);
                      }}
                      className="font-label-mono font-extrabold text-secondary bg-white px-2.5 py-0.5 rounded-lg border border-secondary/30 hover:bg-secondary hover:text-white transition-colors cursor-pointer"
                    >
                      {devOtpHint} (Auto-Verify)
                    </button>
                  </div>
                )}

                {otpVerifying && (
                  <p className="text-xs font-label-mono text-secondary flex items-center gap-1.5">
                    <AppIcon name="progress_activity" className="text-[15px] animate-spin" />
                    Checking code…
                  </p>
                )}
              </div>
            )}

            {/* Verified Confirmation Banner */}
            {verifyStep === "VERIFIED" && (
              <div className="p-3.5 rounded-xl bg-secondary-container/35 border border-secondary/30 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <AppIcon name="check_circle" className="text-secondary text-[20px]" />
                  <div>
                    <p className="font-label-md text-xs font-bold text-on-surface">
                      Number Verified &amp; Locked to {detected.label}
                    </p>
                    <p className="font-label-mono text-[11px] text-secondary">
                      Ready to send payment prompt to your handset
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setVerifyStep("INPUT")}
                  className="text-xs font-semibold text-on-surface-variant hover:text-on-surface underline cursor-pointer"
                >
                  Change
                </button>
              </div>
            )}

            {/* Transparent Cost Breakdown */}
            <div className="rounded-xl bg-surface-container-low p-4 space-y-2 border border-surface-container">
              <div className="flex items-center justify-between text-xs">
                <span className="text-on-surface-variant">
                  {term === "full" ? "Full Academic Year Rent" : "1st Semester Deposit"}
                </span>
                <span className="font-label-mono font-semibold text-on-surface">
                  {formatGHS(selectedPrice)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-on-surface-variant">
                  Agent Walkthrough &amp; Booking Fee
                </span>
                <span className="font-label-mono font-semibold text-on-surface">
                  {formatGHS(scoutFee)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-on-surface-variant">MoMo Fee</span>
                <span className="font-label-mono font-bold text-secondary">
                  GH₵ 0 (Waived)
                </span>
              </div>
              <div className="pt-2.5 border-t border-outline-variant/30 flex items-center justify-between">
                <span className="font-headline-sm text-sm font-bold text-on-surface">
                  Total Protected Deposit
                </span>
                <span className="font-label-mono text-xl font-extrabold text-secondary">
                  {formatGHS(totalAmount)}
                </span>
              </div>
            </div>

            {/* Final Action CTA */}
            <button
              type="button"
              onClick={handleOpenMoMoPrompt}
              disabled={verifyStep !== "VERIFIED"}
              className={`w-full h-12 rounded-xl font-headline-sm text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-md ${
                verifyStep === "VERIFIED"
                  ? "bg-secondary hover:bg-on-secondary-container text-white cursor-pointer active:scale-[0.99]"
                  : "bg-surface-container text-on-surface-variant cursor-not-allowed shadow-none"
              }`}
            >
              <AppIcon name={verifyStep === "VERIFIED" ? "phonelink_ring" : "lock"} className="text-[18px]" />
              <span>
                {verifyStep === "VERIFIED"
                  ? liveMoMo
                    ? `Proceed to Paystack MoMo (${formatGHS(totalAmount)})`
                    : `Send ${detected.label} Prompt (${formatGHS(totalAmount)})`
                  : "Verify Your Number Above to Continue"}
              </span>
            </button>
          </div>
        </div>
      </main>

      {/* USSD Push Modal (Only triggers after number is verified) */}
      {showUssdModal && (
        <div role="dialog" aria-modal="true" aria-label="Mobile money authorization prompt" className="fixed inset-0 z-50 bg-primary-container/60 backdrop-blur-sm flex items-center justify-center p-4 overscroll-contain">
          <div className="bg-surface-container-lowest rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-2xl border border-surface-container">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-full bg-secondary-container text-secondary flex items-center justify-center">
                <AppIcon name="phonelink_ring" className="text-[22px]" />
              </div>
              <span className="font-label-mono text-[11px] text-secondary bg-secondary-container/50 px-2.5 py-0.5 rounded-full font-bold">
                {detected.shortCode} PROMPT SENT
              </span>
            </div>

            <div>
              <h4 className="font-headline-sm text-base font-bold text-on-surface">
                Check Your Phone Now
              </h4>
              <p className="font-body-sm text-xs text-on-surface-variant mt-1 leading-relaxed">
                We sent a {detected.label} authorization prompt for{" "}
                <strong className="text-on-surface font-label-mono">
                  {formatGHS(totalAmount)}
                </strong>{" "}
                to your verified number. Enter your MoMo PIN on your phone to
                lock the room.
              </p>
            </div>

            <div className="rounded-xl bg-surface-container-low p-3 space-y-1.5 text-xs font-label-mono">
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Network:</span>
                <span className="font-bold text-on-surface">{detected.label}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Held By:</span>
                <span className="font-semibold text-on-surface">
                  CampusNest Safe Pay
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Release Rule:</span>
                <span className="font-bold text-secondary">
                  Only after key handover
                </span>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <button
                className="w-full py-3 rounded-xl bg-secondary hover:bg-on-secondary-container text-white font-label-lg text-xs font-bold cursor-pointer transition-colors"
                onClick={handleApproved}
                type="button"
              >
                I Have Approved the Prompt
              </button>
              <button
                className="w-full py-2 text-center text-on-surface-variant font-label-md text-xs hover:text-on-surface cursor-pointer"
                onClick={() => setShowUssdModal(false)}
                type="button"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Escrow Explainer Modal */}
      {showExplainer && (
        <div role="dialog" aria-modal="true" aria-label="How CampusNest Escrow Protects You" className="fixed inset-0 z-50 bg-primary-container/60 backdrop-blur-sm flex items-center justify-center p-4 overscroll-contain">
          <div className="bg-surface-container-lowest rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl border border-surface-container">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-secondary-container text-secondary flex items-center justify-center shrink-0">
                  <AppIcon name="verified_user" className="text-[20px]" />
                </div>
                <div>
                  <h3 className="font-headline-sm text-base font-bold text-on-surface">
                    How CampusNest Escrow Protects You
                  </h3>
                  <p className="font-body-sm text-xs text-on-surface-variant">
                    Held safely until you get your room key
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowExplainer(false)}
                className="w-7 h-7 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <AppIcon name="close" className="text-[16px]" />
              </button>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  step: "1",
                  title: "We Hold Your Deposit Safely",
                  desc: "Your rent stays in escrow today—it is not paid out to any agent or caretaker yet.",
                },
                {
                  step: "2",
                  title: "You Inspect the Room First",
                  desc: "Arrive at the hostel, check the water flow, ECG meter, and collect your physical key from the Porter.",
                },
                {
                  step: "3",
                  title: "You Confirm Release (or Get a Refund)",
                  desc: "Once you're happy with the room, you authorize release. If anything doesn't match the audit, you get a 100% MoMo refund.",
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="p-3 rounded-xl bg-surface-container-low flex items-start gap-3"
                >
                  <span className="w-6 h-6 rounded-full bg-secondary text-white font-label-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {item.step}
                  </span>
                  <div>
                    <p className="font-label-md text-xs font-bold text-on-surface">
                      {item.title}
                    </p>
                    <p className="font-body-sm text-[11px] text-on-surface-variant mt-0.5 leading-snug">
                      {item.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowExplainer(false)}
              className="w-full py-2.5 rounded-xl bg-primary-container text-white font-label-md text-xs font-bold cursor-pointer"
            >
              Got It — Continue Reservation
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
