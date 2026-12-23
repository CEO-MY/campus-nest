"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import QRCode from "qrcode";
import { formatGHS } from "@/lib/utils";
import { AppIcon } from "@/components/AppIcon";
import { Modal } from "@/components/Modal";

interface EscrowPass {
  reference: string;
  porterPin: string;
  hostelName: string;
  roomType: string;
  addressDescription: string;
  campusVicinity: string;
  price: number;
  scoutFee: number;
  totalAmount: number;
  term: string;
  paymentMethod: string;
  paymentStatus?: "PENDING" | "PAID" | "FAILED";
  escrowStatus?: "HELD_IN_ESCROW" | "CLEARED" | "SWEPT" | "REFUNDED" | "CANCELLED";
  refundStatus?: "REQUESTED" | "APPROVED" | "REJECTED" | null;
  refundReason?: string | null;
  phone: string;
  agentName: string;
  agentPhone: string;
  createdAt: string;
}

export default function SuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-surface">
          <div className="text-center space-y-3">
            <AppIcon name="verified" className="text-4xl text-secondary animate-pulse" />
            <p className="font-label-mono text-xs text-on-surface-variant uppercase tracking-wider">
              Loading Escrow Pass…
            </p>
          </div>
        </div>
      }
    >
      <SuccessContent />
    </Suspense>
  );
}

function SuccessContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const refParam = searchParams.get("ref") || searchParams.get("trxref") || searchParams.get("reference");
  const [pass, setPass] = useState<EscrowPass | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [refreshingPayment, setRefreshingPayment] = useState(false);
  const [cancellingPending, setCancellingPending] = useState(false);
  const [showRefundModal, setShowRefundModal] = useState(false);
  const [refundReasonInput, setRefundReasonInput] = useState("");
  const [submittingRefund, setSubmittingRefund] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const fetchPassByRef = async (ref: string) => {
    const res = await fetch(`/api/checkout/${encodeURIComponent(ref)}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data.success && data.escrowPass ? (data.escrowPass as EscrowPass) : null;
  };

  useEffect(() => {
    let active = true;
    async function loadPass() {
      if (refParam) {
        try {
          const res = await fetch(`/api/checkout/${encodeURIComponent(refParam)}`);
          if (res.ok) {
            const data = await res.json();
            if (active && data.success && data.escrowPass) {
              setPass(data.escrowPass);
              try {
                sessionStorage.setItem("escrowPass", JSON.stringify(data.escrowPass));
              } catch {}
              return;
            }
          }
        } catch {
          // Fall back to sessionStorage when offline
        }
      }

      if (!active) return;
      const stored = sessionStorage.getItem("escrowPass");
      if (stored) {
        try {
          setPass(JSON.parse(stored));
        } catch {
          router.push("/");
        }
      } else {
        router.push("/");
      }
    }

    void loadPass();
    return () => {
      active = false;
    };
  }, [refParam, router]);

  useEffect(() => {
    if (!pass || pass.paymentStatus === "PENDING") {
      return;
    }
    let cancelled = false;
    const payload = JSON.stringify({
      ref: pass.reference,
      pin: pass.porterPin,
      hostel: pass.hostelName,
    });
    QRCode.toDataURL(payload, {
      width: 224,
      margin: 1,
      color: { dark: "#0b1c30", light: "#ffffff" },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [pass]);

  const handleCancelPending = async () => {
    if (!pass) return;
    setActionError(null);
    setCancellingPending(true);
    try {
      const res = await fetch(
        `/api/checkout/${encodeURIComponent(pass.reference)}/cancel`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Could not cancel pending reservation.");
        return;
      }
      sessionStorage.removeItem("escrowPass");
      router.push("/");
    } catch {
      setActionError("Network error while cancelling reservation.");
    } finally {
      setCancellingPending(false);
    }
  };

  const handleRequestRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pass || !refundReasonInput.trim()) return;
    setActionError(null);
    setSubmittingRefund(true);
    try {
      const res = await fetch(
        `/api/checkout/${encodeURIComponent(pass.reference)}/refund`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: refundReasonInput.trim() }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Could not submit refund request.");
        return;
      }
      const updated = await fetchPassByRef(pass.reference);
      if (updated) setPass(updated);
      setShowRefundModal(false);
      setRefundReasonInput("");
    } catch {
      setActionError("Network error while submitting refund request.");
    } finally {
      setSubmittingRefund(false);
    }
  };

  const handleCopy = () => {
    if (pass) {
      navigator.clipboard?.writeText(pass.reference);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (!pass) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface">
        <div className="text-center space-y-3">
          <AppIcon name="verified" className="text-4xl text-secondary animate-pulse" />
          <p className="font-label-mono text-xs text-on-surface-variant uppercase tracking-wider">
            Loading Escrow Pass…
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      {/* Header */}
      <header className="fixed top-0 w-full z-50 bg-surface/90 backdrop-blur-xl border-b border-surface-container shadow-[0_1px_8px_rgba(11,28,48,0.04)]">
        <div className="h-16 px-4 flex items-center justify-between max-w-md mx-auto">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push("/")}
              aria-label="Back to Home"
              className="w-9 h-9 flex items-center justify-center rounded-xl bg-surface-container-low hover:bg-surface-container text-on-surface active:scale-95 transition-all cursor-pointer"
            >
              <AppIcon name="arrow_back" className="text-[18px]" />
            </button>
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5">
                <div className="w-5 h-5 rounded-md bg-secondary flex items-center justify-center">
                  <AppIcon name="apartment" className="text-on-secondary text-[13px]" />
                </div>
                <span className="font-headline-sm text-sm font-bold text-on-surface leading-none">
                  Payment Confirmation
                </span>
              </div>
              <div className="flex items-center gap-1 mt-0.5">
                <AppIcon name="lock" className="text-secondary text-[13px]" />
                <span className="font-label-mono text-label-mono uppercase text-secondary font-medium tracking-wider">
                  Protected MoMo Booking
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="cn-flow cn-success flex flex-col flex-1 relative w-full pt-16 bg-surface">
        <div className="flex flex-col w-full px-4 py-3 gap-3.5 max-w-sm mx-auto flex-1 justify-between">
          <div className="flex flex-col gap-3.5">
            {/* Success Banner */}
            <div className="rounded-2xl bg-surface-container flex flex-col shadow-sm border border-outline-variant/30 gap-3 p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-full bg-secondary-container flex items-center justify-center shrink-0">
                    <AppIcon name="check_circle" className="text-on-secondary-container text-[22px]" />
                  </div>
                  <div className="flex flex-col text-left">
                    <div className="flex items-center gap-1.5">
                      <span className="font-headline-sm text-[16px] text-on-surface font-bold leading-tight">
                        Booking Secured
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-surface text-secondary font-label-mono text-[10px] tracking-wide uppercase font-semibold">
                        Protected
                      </span>
                    </div>
                    <span className="font-label-md text-body-sm text-on-surface-variant">
                      <strong className="text-on-surface font-bold font-label-mono">
                        {formatGHS(pass.totalAmount)}
                      </strong>{" "}
                      • Held safely in escrow
                    </span>
                  </div>
                </div>
                <button
                  onClick={handleCopy}
                  className="h-8 px-2.5 rounded-lg bg-surface text-on-surface hover:bg-surface-container-high transition-colors flex items-center gap-1.5 text-[11px] font-label-mono relative shrink-0 shadow-sm"
                  type="button"
                >
                  <AppIcon name="content_copy" className="text-[14px]" />
                  <span>{pass.reference}</span>
                  {copied && (
                    <span className="absolute -top-7 right-0 px-2 py-0.5 rounded bg-primary-container text-on-primary shadow-md text-[10px] font-label-mono">
                      Copied!
                    </span>
                  )}
                </button>
              </div>
              <div className="pt-1.5 border-t border-outline-variant/30 flex items-center justify-between text-[11px] text-on-surface-variant">
                <span className="flex items-center gap-1 font-label-mono text-[10px]">
                  <AppIcon name="shield" className="text-[13px] text-secondary" />{" "}
                  Held safely until key handoff
                </span>
                <span className="font-label-mono text-[10px] text-secondary font-semibold">
                  Funds released post check-in
                </span>
              </div>
            </div>

            {/* Official Move-In Escrow Pass */}
            <section className="relative bg-surface-container-lowest rounded-2xl shadow-sm border border-outline-variant/30 overflow-hidden flex flex-col">
              {/* Pass Header */}
              <div className="px-3.5 bg-primary-container text-on-primary flex items-center justify-between py-3">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-secondary flex items-center justify-center">
                    <AppIcon name="vpn_key" className="text-on-secondary text-[14px]" />
                  </div>
                  <div>
                    <span className="font-label-mono text-[11px] font-bold tracking-wide text-secondary-fixed uppercase block leading-none">
                      Hostel Check-In Pass
                    </span>
                    <span className="font-body-sm text-[10px] text-on-primary-container block mt-0.5">
                      Show at Porter&apos;s Lodge
                    </span>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-surface-container-lowest/10 font-label-mono text-[10px] text-primary-fixed">
                  {pass.term}
                </span>
              </div>

              {/* Pass Body */}
              <div className="p-3.5 flex flex-col gap-3.5">
                <div className="flex items-center gap-3.5">
                  {/* Scannable Move-In QR Code */}
                  <div className="relative shrink-0 p-2 rounded-xl bg-surface-container-low shadow-inner flex flex-col items-center">
                    <div className="w-[112px] h-[112px] bg-white rounded-lg flex items-center justify-center overflow-hidden p-1">
                      {pass.paymentStatus !== "PENDING" && qrDataUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={qrDataUrl}
                          alt={`Check-in QR for ${pass.reference}`}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="text-center">
                          <AppIcon name="qr_code_2" className="text-4xl text-secondary" />
                          <p className="font-label-mono text-[8px] text-on-surface-variant mt-1">
                            {pass.reference}
                          </p>
                        </div>
                      )}
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-secondary text-on-secondary font-label-mono text-[9px] uppercase font-bold tracking-wider mt-1.5">
                      {pass.paymentStatus === "PENDING" ? "Pending" : "Active Pass"}
                    </span>
                  </div>

                  {/* Pass Details */}
                  <div className="flex flex-col flex-1 justify-between min-w-0 gap-2">
                    <div className="p-2.5 rounded-xl bg-surface-container-low">
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="font-label-mono text-[9px] uppercase text-on-surface-variant font-semibold">
                          Hostel & Room
                        </span>
                        <span className="font-label-mono text-[10px] text-secondary font-semibold">
                          {pass.roomType}
                        </span>
                      </div>
                      <span className="font-headline-sm text-[14px] leading-tight text-on-surface font-bold block truncate">
                        {pass.hostelName}
                      </span>
                      <span className="font-body-sm text-[11px] text-on-surface-variant block mt-0.5">
                        {pass.addressDescription}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-surface-container-low">
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="font-label-mono text-[9px] uppercase text-on-surface-variant font-semibold">
                          Payment
                        </span>
                        <span className="font-label-mono text-[10px] text-on-surface-variant">
                          {pass.paymentMethod}
                        </span>
                      </div>
                      <span className="font-headline-sm text-[14px] leading-tight text-on-surface font-bold block truncate">
                        {formatGHS(pass.totalAmount)}
                      </span>
                      <span className="font-label-mono text-[11px] text-on-surface-variant block mt-0.5">
                        +233{pass.phone.replace("+233", "")}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Porter Pin */}
                <div className="rounded-xl bg-surface-container-low flex items-center justify-between text-[11px] py-3 px-3.5">
                  <div className="flex items-center gap-2">
                    <AppIcon name="lock_clock" className="text-[16px] text-secondary" />
                    <span className="font-body-sm text-[11px] text-on-surface">
                      Porter Check-In PIN:
                    </span>
                  </div>
                  <span className="font-label-mono font-bold text-on-surface text-[12px] tracking-widest bg-surface px-2 py-0.5 rounded border border-outline-variant/30">
                    {pass.porterPin}
                  </span>
                </div>
              </div>

              {/* Pass Footer */}
              <div className="px-3.5 py-2 bg-surface-container flex items-center justify-between text-on-surface text-[11px]">
                <div className="flex items-center gap-1.5 truncate">
                  <AppIcon name="verified" className="text-[14px] text-secondary shrink-0" />
                  <span className="font-label-mono truncate">
                    {pass.reference}-SECURED
                  </span>
                </div>
                <span className="font-label-mono text-[10px] text-secondary font-semibold shrink-0">
                  Porter&apos;s Lodge Gate
                </span>
              </div>
            </section>

            {/* Quick Action Cards */}
            <div className="grid grid-cols-2 gap-3.5">
              <div className="rounded-xl bg-surface-container-low border border-outline-variant/30 flex items-center gap-2.5 p-3.5">
                <div className="w-9 h-9 rounded-lg bg-tertiary-fixed flex items-center justify-center text-on-tertiary-fixed shrink-0">
                  <AppIcon name="timer" className="text-[20px]" />
                </div>
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="font-label-mono text-[11px] font-bold text-on-surface truncate">
                      48h Guarantee
                    </span>
                    <span className="px-1 py-0.2 rounded bg-secondary/15 text-secondary text-[9px] font-label-mono font-bold shrink-0">
                      Active
                    </span>
                  </div>
                  <span className="font-body-sm text-[10px] text-on-surface-variant leading-tight block mt-0.5">
                    Lights, tap &amp; room check
                  </span>
                </div>
              </div>

              <a
                className="rounded-xl bg-surface-container-low border border-outline-variant/30 flex items-center justify-between hover:bg-surface-container transition-colors p-3.5"
                href={`https://wa.me/${pass.agentPhone.replace("+", "")}?text=Hi%20${encodeURIComponent(pass.agentName)},%20I've%20secured%20a%20room%20at%20${encodeURIComponent(pass.hostelName)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-secondary flex items-center justify-center text-on-secondary shrink-0">
                    <AppIcon name="support_agent" className="text-[18px]" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-label-md text-[12px] font-semibold text-on-surface leading-tight truncate">
                      {pass.agentName}
                    </span>
                    <span className="font-body-sm text-[10px] text-on-surface-variant truncate mt-0.5">
                      Campus Agent
                    </span>
                  </div>
                </div>
                <div className="w-7 h-7 rounded-full bg-secondary flex items-center justify-center shrink-0">
                  <AppIcon name="chat" className="text-on-secondary text-[15px]" />
                </div>
              </a>
            </div>

            {/* Location Pill */}
            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-[12px]">
              <div className="flex items-center gap-2 text-on-surface font-medium truncate">
                <AppIcon name="pin_drop" className="text-secondary text-[17px] shrink-0" />
                <span className="truncate font-label-md text-[12px]">
                  {pass.campusVicinity}
                </span>
              </div>
              <span className="font-label-mono text-[11px] text-secondary font-medium shrink-0">
                {pass.addressDescription}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-3 py-2">
            {actionError && (
              <div className="p-2.5 rounded-xl bg-error-container/60 border border-error/25 text-xs text-on-error-container font-medium">
                {actionError}
              </div>
            )}
            {pass.paymentStatus === "PENDING" && (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={refreshingPayment}
                  onClick={async () => {
                    setRefreshingPayment(true);
                    try {
                      const updated = await fetchPassByRef(pass.reference);
                      if (updated) setPass(updated);
                    } finally {
                      setRefreshingPayment(false);
                    }
                  }}
                  className="w-full h-10 px-3 rounded-xl bg-amber-100 text-amber-900 border border-amber-300 font-label-md text-[13px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <AppIcon name="refresh" className={`text-[16px] ${refreshingPayment ? "animate-spin" : ""}`} />
                  <span>{refreshingPayment ? "Checking MoMo status…" : "Payment Pending — Tap to Refresh Status"}</span>
                </button>
                <button
                  type="button"
                  disabled={cancellingPending}
                  onClick={handleCancelPending}
                  className="w-full h-9 px-3 rounded-xl bg-surface-container hover:bg-error-container/60 text-on-surface-variant hover:text-on-error-container font-label-md text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {cancellingPending ? "Cancelling…" : "Cancel Unpaid Reservation & Release Bed"}
                </button>
              </div>
            )}
            {pass.paymentStatus === "PAID" &&
              pass.escrowStatus === "HELD_IN_ESCROW" && (
                pass.refundStatus === "REQUESTED" ? (
                  <div className="p-3 rounded-xl bg-tertiary-fixed/50 border border-tertiary-fixed-dim/60 text-xs text-on-tertiary-fixed font-medium text-center">
                    Refund request submitted — under Admin review.
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActionError(null);
                      setShowRefundModal(true);
                    }}
                    className="h-9 px-3 rounded-xl bg-surface-container-low hover:bg-error-container/40 text-on-surface-variant hover:text-on-error-container border border-surface-container font-label-md text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Room didn&apos;t match? Request Escrow Refund
                  </button>
                )
              )}
            {pass.escrowStatus === "REFUNDED" && (
              <div className="p-3 rounded-xl bg-secondary-container/40 border border-secondary/25 text-xs text-on-secondary-container font-bold text-center">
                ✓ Escrow Refund Approved &amp; Released
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/"
                className="h-11 px-3 rounded-xl bg-primary-container text-on-primary font-label-md text-[13px] flex items-center justify-center gap-1.5 shadow hover:bg-on-surface active:scale-[0.99] transition-all"
              >
                <AppIcon name="home" className="text-[18px]" />
                <span className="truncate">Back to Home</span>
              </Link>
              <button
                className="h-11 px-3 rounded-xl bg-surface-container-high text-on-surface font-label-md text-[13px] flex items-center justify-center gap-1.5 hover:bg-surface-container-highest transition-colors cursor-pointer"
                type="button"
                onClick={() => {
                  const receipt = [
                    "CAMPUSNEST HOSTEL CHECK-IN PASS",
                    "================================",
                    `Reference: ${pass.reference}`,
                    `Porter Check-In PIN: ${pass.porterPin}`,
                    `Hostel: ${pass.hostelName} (${pass.campusVicinity})`,
                    `Address: ${pass.addressDescription}`,
                    `Room: ${pass.roomType}`,
                    `Term: ${pass.term}`,
                    `Payment: ${pass.paymentMethod} - ${formatGHS(pass.totalAmount)}`,
                    `Student Phone: ${pass.phone}`,
                    `Agent: ${pass.agentName} (${pass.agentPhone})`,
                  ].join("\n");
                  const blob = new Blob([receipt], { type: "text/plain;charset=utf-8" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `CampusNest-Pass-${pass.reference}.txt`;
                  a.click();
                  URL.revokeObjectURL(url);
                  setSavedNotice(true);
                  setTimeout(() => setSavedNotice(false), 3000);
                }}
              >
                <AppIcon name={savedNotice ? "check" : "download"} className="text-[18px]" />
                <span className="truncate">{savedNotice ? "Pass Saved!" : "Save Pass"}</span>
              </button>
            </div>
            <Link
              href="/bookings"
              className="h-10 px-3 rounded-xl bg-secondary/10 text-secondary font-label-md text-[13px] flex items-center justify-center gap-1.5 hover:bg-secondary/20 transition-colors border border-secondary/20"
            >
              <AppIcon name="key" className="text-[16px]" />
              <span className="truncate">View All My Bookings</span>
            </Link>
          </div>
        </div>
      </main>

      <Modal
        open={showRefundModal}
        onClose={() => setShowRefundModal(false)}
        ariaLabel="Request Escrow Refund"
        containerClassName="bg-surface-container-lowest rounded-2xl max-w-md w-full p-5 shadow-2xl border border-surface-container max-h-[90dvh] overflow-y-auto overscroll-contain"
      >
        <form onSubmit={handleRequestRefund} className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-headline-sm text-base font-bold text-on-surface">
              Request Escrow Refund
            </h3>
            <button
              type="button"
              aria-label="Close modal"
              onClick={() => setShowRefundModal(false)}
              className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-xs font-bold text-on-surface-variant cursor-pointer"
            >
              ✕
            </button>
          </div>
          <p className="text-xs text-on-surface-variant leading-relaxed">
            Your {formatGHS(pass.totalAmount)} deposit is still held safely in escrow. Tell our quality team what didn&apos;t match and we&apos;ll process your refund.
          </p>
          <div className="space-y-1.5">
            <label htmlFor="refund-reason" className="block text-xs font-semibold text-on-surface">
              Reason for refund request
            </label>
            <textarea
              id="refund-reason"
              required
              minLength={5}
              rows={3}
              value={refundReasonInput}
              onChange={(e) => setRefundReasonInput(e.target.value)}
              placeholder="e.g. No running water on arrival, or room differs from photos…"
              className="w-full p-3 rounded-xl border border-surface-container bg-surface-container-low text-xs text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={submittingRefund || refundReasonInput.trim().length < 5}
              className="flex-1 py-2.5 rounded-xl bg-error text-on-error text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {submittingRefund ? "Submitting…" : "Submit Refund Request"}
            </button>
            <button
              type="button"
              onClick={() => setShowRefundModal(false)}
              className="px-4 py-2.5 rounded-xl bg-surface-container text-on-surface text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
