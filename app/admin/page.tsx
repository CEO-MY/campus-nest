"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle,
  Loader2,
  ArrowUpRight,
  MessageCircle,
  Phone,
  KeyRound,
  Copy,
  Check,
  ShieldAlert,
  UserCheck,
  UserX,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { CustomSelect, SelectOption } from "@/components/CustomSelect";

const ADMIN_STATUS_OPTIONS: SelectOption[] = [
  { value: "ALL", label: "All Hostels", description: "Show entire audit queue", icon: "apartment" },
  { value: "VERIFIED", label: "Verified", description: "Live on student search", icon: "verified" },
  { value: "UNVERIFIED", label: "Pending Review", description: "Awaiting admin approval", icon: "timer" },
  { value: "REJECTED", label: "Rejected", description: "Excluded from marketplace", icon: "cancel" },
];

interface HostelItem {
  id: string;
  name: string;
  campusVicinity: string;
  addressDescription: string;
  verificationStatus: "VERIFIED" | "UNVERIFIED" | "REJECTED";
  managerInviteCode: string | null;
  claimedBy: {
    id: string;
    fullName: string | null;
    phone: string;
  } | null;
  createdAt: string;
  _count: {
    rooms: number;
    contactEvents: number;
  };
}

interface HostelClaimItem {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  ghanaCardNumber: string | null;
  officePhone: string | null;
  momoMerchantName: string | null;
  proofNotes: string | null;
  createdAt: string;
  hostel: {
    id: string;
    name: string;
    campusVicinity: string;
    addressDescription: string;
    claimedById: string | null;
  };
  manager: {
    id: string;
    fullName: string | null;
    phone: string;
  };
}

interface AdminMetrics {
  totalHostels: number;
  verifiedHostels: number;
  unverifiedHostels: number;
  totalRooms: number;
  availableRooms: number;
  totalContacts: number;
  whatsappContacts: number;
  callContacts: number;
}

interface AgentItem {
  id: string;
  phone: string;
  fullName: string | null;
  isVerifiedAgent: boolean;
  createdAt: string;
  _count: {
    rooms: number;
    hostelsCreated: number;
  };
}

interface RefundDisputeItem {
  id: string;
  reference: string;
  studentName: string | null;
  studentPhone: string;
  totalAmount: number;
  paymentMethod: string;
  escrowStatus: string;
  refundStatus: string | null;
  refundReason: string | null;
  refundRequestedAt: string | null;
  refundReference: string | null;
  hostel: { id: string; name: string; campusVicinity: string };
  room: { id: string; roomType: string };
}

export default function AdminPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [hostels, setHostels] = useState<HostelItem[]>([]);
  const [claims, setClaims] = useState<HostelClaimItem[]>([]);
  const [agents, setAgents] = useState<AgentItem[]>([]);
  const [disputes, setDisputes] = useState<RefundDisputeItem[]>([]);
  const [processingAgentId, setProcessingAgentId] = useState<string | null>(null);
  const [processingRefundId, setProcessingRefundId] = useState<string | null>(null);
  const [claimsAuthRequired, setClaimsAuthRequired] = useState(false);
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [processingClaimId, setProcessingClaimId] = useState<string | null>(null);
  const [generatingInviteId, setGeneratingInviteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<{ id: string; name: string } | null>(null);
  const [hostelStatusFilter, setHostelStatusFilter] = useState<string>("ALL");

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadAdminData = useCallback(async () => {
    try {
      const [hostelsRes, claimsRes, agentsRes, refundsRes] = await Promise.all([
        fetch("/api/admin/hostels"),
        fetch("/api/admin/claims"),
        fetch("/api/admin/agents"),
        fetch("/api/admin/refunds"),
      ]);

      if (hostelsRes.status === 401 || hostelsRes.status === 403) {
        setAdminAuthError(
          hostelsRes.status === 403
            ? "Your account does not have Admin permissions. Sign in with an Admin account to access this console."
            : "Please sign in as a CampusNest Admin to access the Admin Console."
        );
        setClaimsAuthRequired(true);
        return;
      }

      setAdminAuthError(null);
      const data = await hostelsRes.json();
      if (data.success) {
        setMetrics(data.metrics);
        setHostels(data.hostels);
      }

      if (claimsRes.status === 401 || claimsRes.status === 403) {
        setClaimsAuthRequired(true);
      } else {
        const claimsData = await claimsRes.json();
        if (claimsData.success) {
          setClaimsAuthRequired(false);
          setClaims(claimsData.claims || []);
        }
      }

      if (agentsRes.ok) {
        const agentsData = await agentsRes.json();
        if (agentsData.success) {
          setAgents(agentsData.agents || []);
        }
      }

      if (refundsRes.ok) {
        const refundsData = await refundsRes.json();
        if (refundsData.success) {
          setDisputes(refundsData.disputes || []);
        }
      }
    } catch (err) {
      console.error("Admin Load Error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!active) return;
      await loadAdminData();
    }
    void init();
    return () => {
      active = false;
    };
  }, [loadAdminData]);

  const handleUpdateStatus = async (
    hostelId: string,
    newStatus: "VERIFIED" | "UNVERIFIED" | "REJECTED"
  ) => {
    setUpdatingId(hostelId);
    try {
      const res = await fetch(`/api/admin/hostels/${hostelId}/verify`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verificationStatus: newStatus }),
      });
      const data = await res.json();
      if (data.success) {
        setHostels((prev) =>
          prev.map((h) =>
            h.id === hostelId ? { ...h, verificationStatus: newStatus } : h
          )
        );
        if (metrics) {
          const verified = hostels.filter((h) =>
            h.id === hostelId
              ? newStatus === "VERIFIED"
              : h.verificationStatus === "VERIFIED"
          ).length;
          setMetrics({
            ...metrics,
            verifiedHostels: verified,
            unverifiedHostels: hostels.length - verified,
          });
        }
      }
    } catch (err) {
      console.error(err);
      showToast("Failed to update status.");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleGenerateInvite = async (hostelId: string) => {
    setGeneratingInviteId(hostelId);
    try {
      const res = await fetch("/api/admin/claims", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generate_invite", hostelId }),
      });
      const data = await res.json();
      if (res.status === 401) {
        setClaimsAuthRequired(true);
        showToast("Sign in as Admin to generate onboarding codes.");
        return;
      }
      if (data.success && data.inviteCode) {
        setHostels((prev) =>
          prev.map((h) =>
            h.id === hostelId ? { ...h, managerInviteCode: data.inviteCode } : h
          )
        );
        showToast("One-time invite code generated.");
      } else {
        showToast(data.error || "Could not generate code.");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setGeneratingInviteId(null);
    }
  };

  const handleClaimAction = async (
    claimId: string,
    action: "approve_claim" | "reject_claim"
  ) => {
    setProcessingClaimId(claimId);
    try {
      const res = await fetch("/api/admin/claims", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, claimId }),
      });
      const data = await res.json();
      if (data.success) {
        await loadAdminData();
        showToast(action === "approve_claim" ? "Manager claim approved." : "Claim rejected.");
      } else {
        showToast(data.error || "Could not update claim.");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setProcessingClaimId(null);
    }
  };

  const handleRevokeManager = async (hostelId: string) => {
    setUpdatingId(hostelId);
    try {
      const res = await fetch("/api/admin/claims", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "revoke_manager", hostelId }),
      });
      const data = await res.json();
      if (data.success) {
        await loadAdminData();
        showToast("Manager lock released.");
      } else {
        showToast(data.error || "Failed to release lock.");
      }
    } catch (err) {
      console.error(err);
      showToast("Network error while releasing lock.");
    } finally {
      setUpdatingId(null);
      setRevokeTarget(null);
    }
  };

  const handleToggleAgentVerification = async (
    userId: string,
    verified: boolean
  ) => {
    setProcessingAgentId(userId);
    try {
      const res = await fetch("/api/admin/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, verified }),
      });
      const data = await res.json();
      if (data.success) {
        setAgents((prev) =>
          prev.map((a) =>
            a.id === userId ? { ...a, isVerifiedAgent: verified } : a
          )
        );
        showToast(verified ? "Campus Agent verified." : "Agent verification revoked.");
      } else {
        showToast(data.error || "Could not update agent status.");
      }
    } catch (err) {
      console.error(err);
      showToast("Failed to update agent verification.");
    } finally {
      setProcessingAgentId(null);
    }
  };

  const handleRefundDecision = async (
    bookingId: string,
    decision: "APPROVE" | "REJECT"
  ) => {
    setProcessingRefundId(bookingId);
    try {
      const res = await fetch("/api/admin/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId, decision }),
      });
      const data = await res.json();
      if (data.success) {
        await loadAdminData();
        showToast(
          decision === "APPROVE"
            ? "Refund approved & bed restored to marketplace."
            : "Refund request rejected."
        );
      } else {
        showToast(data.error || "Could not process refund decision.");
      }
    } catch (err) {
      console.error(err);
      showToast("Failed to process refund decision.");
    } finally {
      setProcessingRefundId(null);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.push("/login");
  };

  const handleCopyCode = (hostelId: string, code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedId(hostelId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-secondary animate-spin" />
      </div>
    );
  }

  if (adminAuthError) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-surface-container-lowest rounded-2xl p-8 shadow-sm border border-surface-container text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-tertiary-fixed/70 text-on-tertiary-fixed-variant flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="font-headline-sm text-lg font-bold text-on-surface">
            Admin sign-in required
          </h1>
          <p className="text-sm text-on-surface-variant leading-relaxed">{adminAuthError}</p>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              href="/login"
              className="flex-1 py-2.5 px-4 rounded-xl bg-secondary text-on-secondary text-xs font-semibold hover:bg-on-secondary-container transition text-center"
            >
              Sign in as Admin
            </Link>
            <Link
              href="/"
              className="flex-1 py-2.5 px-4 rounded-xl bg-surface-container text-on-surface text-xs font-semibold hover:bg-surface-container-high transition text-center"
            >
              Back to listings
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const targetHostels = 10;
  const verifiedCount = metrics?.verifiedHostels || 0;
  const progressPercent = Math.min(
    Math.round((verifiedCount / targetHostels) * 100),
    100
  );
  const pendingClaims = claims.filter((c) => c.status === "PENDING");
  const filteredHostels =
    hostelStatusFilter === "ALL"
      ? hostels
      : hostels.filter((h) => h.verificationStatus === hostelStatusFilter);

  return (
    <div className="min-h-screen bg-surface text-on-surface pb-20 font-body-md antialiased selection:bg-secondary-container">
      {/* 🧭 HEADER */}
      <header className="cn-workspace-header bg-primary-container text-on-primary border-b border-white/10 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Logo size="sm" showText={false} />
            <div className="min-w-0">
              <span className="font-headline-sm text-[15px] font-extrabold tracking-tight text-white block leading-tight truncate">
                Campus<span className="text-secondary-fixed">Nest</span>{" "}
                <span className="font-semibold text-primary-fixed text-xs">Admin Console</span>
              </span>
              <p className="text-[11px] text-primary-fixed-dim truncate">
                Quality control, ownership &amp; verification panel
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/"
              className="text-xs font-semibold text-primary-fixed hover:text-white flex items-center gap-1 bg-white/10 hover:bg-white/15 px-3 py-1.5 rounded-xl border border-white/10 transition-colors"
            >
              Public Site <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/dashboard"
              className="hidden sm:flex text-xs font-semibold text-primary-fixed hover:text-white items-center gap-1 bg-white/10 hover:bg-white/15 px-3 py-1.5 rounded-xl border border-white/10 transition-colors"
            >
              Agent View
            </Link>
            <Link
              href="/manager"
              className="hidden sm:flex text-xs font-semibold text-primary-fixed hover:text-white items-center gap-1 bg-white/10 hover:bg-white/15 px-3 py-1.5 rounded-xl border border-white/10 transition-colors"
            >
              Manager
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="text-xs font-semibold text-primary-fixed hover:text-white flex items-center gap-1 bg-white/10 hover:bg-white/15 px-3 py-1.5 rounded-xl border border-white/10 transition-colors cursor-pointer"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

        <main className="cn-workspace max-w-6xl mx-auto px-4 py-8 space-y-8">
        {/* PILOT TARGET PROGRESS CARD */}
        <div className="bg-gradient-to-r from-secondary to-primary-container rounded-3xl p-6 text-on-primary shadow-md border border-secondary/30">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
            <div>
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-white/15 text-secondary-fixed border border-secondary-fixed/30">
                UPSA Pilot Traction Goal
              </span>
              <h2 className="font-headline-md text-2xl font-bold mt-2 tabular-nums">
                {verifiedCount} / {targetHostels} Verified Hostels Around UPSA
              </h2>
              <p className="text-xs text-primary-fixed mt-0.5">
                Target: ≥10 verified hostels listed around UPSA to achieve pilot supply traction.
              </p>
            </div>
            <div className="text-right">
              <span className="font-headline-lg text-3xl font-bold text-secondary-fixed tabular-nums">
                {progressPercent}%
              </span>
              <p className="text-[11px] text-primary-fixed-dim font-medium">
                To Launch Target
              </p>
            </div>
          </div>

          <div className="w-full bg-primary-container/60 rounded-full h-3 overflow-hidden border border-white/15">
            <div
              className="bg-secondary-fixed h-full rounded-full transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* METRICS GRID */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-surface-container-lowest p-5 rounded-2xl border border-surface-container shadow-xs">
            <span className="text-xs font-semibold text-on-surface-variant block mb-1">
              Verified Hostels
            </span>
            <span className="font-headline-md text-2xl font-bold text-secondary tabular-nums">
              {metrics?.verifiedHostels}
            </span>
            <span className="text-[11px] text-outline block mt-1 tabular-nums">
              of {metrics?.totalHostels} total audited
            </span>
          </div>

          <div className="bg-surface-container-lowest p-5 rounded-2xl border border-surface-container shadow-xs">
            <span className="text-xs font-semibold text-on-surface-variant block mb-1">
              Active Rooms
            </span>
            <span className="font-headline-md text-2xl font-bold text-on-surface tabular-nums">
              {metrics?.availableRooms}
            </span>
            <span className="text-[11px] text-outline block mt-1 tabular-nums">
              {metrics?.totalRooms} total rooms
            </span>
          </div>

          <div className="bg-surface-container-lowest p-5 rounded-2xl border border-surface-container shadow-xs">
            <span className="text-xs font-semibold text-on-surface-variant block mb-1">
              WhatsApp Taps
            </span>
            <span className="font-headline-md text-2xl font-bold text-secondary flex items-center gap-1.5 tabular-nums">
              <MessageCircle className="w-5 h-5" />
              {metrics?.whatsappContacts}
            </span>
            <span className="text-[11px] text-outline block mt-1">
              Student inquiries
            </span>
          </div>

          <div className="bg-surface-container-lowest p-5 rounded-2xl border border-surface-container shadow-xs">
            <span className="text-xs font-semibold text-on-surface-variant block mb-1">
              Direct Calls
            </span>
            <span className="font-headline-md text-2xl font-bold text-on-surface flex items-center gap-1.5 tabular-nums">
              <Phone className="w-5 h-5 text-secondary" />
              {metrics?.callContacts}
            </span>
            <span className="text-[11px] text-outline block mt-1">
              Phone inquiries
            </span>
          </div>
        </div>

        {/* 🔐 HOSTEL MANAGER OWNERSHIP CLAIMS REVIEW QUEUE */}
        <div className="bg-surface-container-lowest rounded-2xl border border-surface-container shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-surface-container flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-headline-sm text-base font-bold text-on-surface">
                  Hostel Ownership Claims
                </h3>
                {pendingClaims.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-tertiary-fixed/70 text-on-tertiary-fixed-variant text-[11px] font-bold">
                    {pendingClaims.length} Pending Review
                  </span>
                )}
              </div>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Only 1 verified manager can own a hostel. Review proof below or issue a one-time onboarding code on a hostel row.
              </p>
            </div>
          </div>

          {claimsAuthRequired ? (
            <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-tertiary-fixed/30">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-on-tertiary-container shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-on-surface">
                    Admin sign-in required for ownership approvals &amp; invite codes
                  </p>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Sign in with a CampusNest Admin account to approve manager claims or issue one-time hostel codes.
                  </p>
                </div>
              </div>
              <Link
                href="/login"
                className="px-4 py-2 rounded-xl bg-primary-container text-on-primary text-xs font-bold hover:bg-on-surface transition shrink-0 text-center"
              >
                Sign in as Admin →
              </Link>
            </div>
          ) : claims.length === 0 ? (
            <div className="p-6 text-center text-xs text-on-surface-variant">
              No ownership claim requests submitted yet. Managers can redeem a one-time code or submit proof from their portal.
            </div>
          ) : (
            <div className="divide-y divide-surface-container">
              {claims.map((claim) => {
                const isPending = claim.status === "PENDING";
                const isProcessing = processingClaimId === claim.id;

                return (
                  <div
                    key={claim.id}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-surface-container-low/60"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-headline-sm text-sm font-bold text-on-surface">
                          {claim.hostel.name}
                        </h4>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isPending
                              ? "bg-tertiary-fixed/70 text-on-tertiary-fixed-variant"
                              : claim.status === "APPROVED"
                              ? "bg-secondary-container/50 text-on-secondary-container"
                              : "bg-surface-container text-on-surface-variant"
                          }`}
                        >
                          {claim.status}
                        </span>
                      </div>
                      <p className="text-xs text-on-surface">
                        Applicant:{" "}
                        <strong>{claim.manager.fullName || "Manager"}</strong> (
                        <span className="font-label-mono">{claim.manager.phone}</span>)
                      </p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-on-surface-variant">
                        <span>
                          Ghana Card:{" "}
                          <strong className="text-on-surface font-label-mono">
                            {claim.ghanaCardNumber || "—"}
                          </strong>
                        </span>
                        <span>
                          Office Phone:{" "}
                          <strong className="text-on-surface font-label-mono">
                            {claim.officePhone || "—"}
                          </strong>
                        </span>
                        <span>
                          MoMo Merchant:{" "}
                          <strong className="text-on-surface">
                            {claim.momoMerchantName || "—"}
                          </strong>
                        </span>
                      </div>
                      {claim.proofNotes && (
                        <p className="text-xs text-on-surface-variant italic">
                          &ldquo;{claim.proofNotes}&rdquo;
                        </p>
                      )}
                    </div>

                    {isPending && (
                      <div className="flex items-center gap-2 shrink-0">
                        {isProcessing ? (
                          <Loader2 className="w-5 h-5 text-secondary animate-spin" />
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                handleClaimAction(claim.id, "approve_claim")
                              }
                              className="px-3.5 py-2 rounded-xl bg-secondary hover:bg-on-secondary-container text-on-secondary text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              Approve Manager
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleClaimAction(claim.id, "reject_claim")
                              }
                              className="px-3 py-2 rounded-xl bg-surface-container hover:bg-error-container hover:text-on-error-container text-on-surface text-xs font-semibold transition flex items-center gap-1 cursor-pointer"
                            >
                              <UserX className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 🏢 HOSTELS VERIFICATION & ONBOARDING QUEUE */}
        <div className="bg-surface-container-lowest rounded-2xl border border-surface-container shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-surface-container flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-headline-sm text-base font-bold text-on-surface">
                Hostels Verification &amp; Manager Assignment
              </h3>
              <p className="text-xs text-on-surface-variant">
                Verify properties for student search and issue one-time onboarding codes for unclaimed hostels.
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="font-label-mono text-[11px] text-on-surface-variant tabular-nums">
                {filteredHostels.length} of {hostels.length}
              </span>
              <CustomSelect
                ariaLabel="Filter hostels by verification status"
                variant="toolbar-light"
                align="right"
                menuMinWidth={220}
                value={hostelStatusFilter}
                onChange={setHostelStatusFilter}
                options={ADMIN_STATUS_OPTIONS}
                buttonClassName="text-xs font-semibold"
              />
            </div>
          </div>

          <div className="divide-y divide-surface-container">
            {filteredHostels.length === 0 ? (
              <div className="p-8 text-center text-xs text-on-surface-variant">
                No hostels match the selected verification status filter.
              </div>
            ) : (
              filteredHostels.map((h) => {
              const isVerified = h.verificationStatus === "VERIFIED";
              const isRejected = h.verificationStatus === "REJECTED";
              const isUpdating = updatingId === h.id;
              const isGenerating = generatingInviteId === h.id;

              return (
                <div
                  key={h.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-surface-container-low/70 transition"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-headline-sm text-sm font-bold text-on-surface">
                        {h.name}
                      </h4>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          isVerified
                            ? "bg-secondary-container/50 text-on-secondary-container border border-secondary/20"
                            : isRejected
                            ? "bg-error-container text-on-error-container border border-error/20"
                            : "bg-tertiary-fixed/70 text-on-tertiary-fixed-variant border border-tertiary-fixed-dim/60"
                        }`}
                      >
                        {h.verificationStatus}
                      </span>
                      {h.claimedBy ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-primary-container text-on-primary">
                          Managed by {h.claimedBy.fullName || h.claimedBy.phone}
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-surface-container text-on-surface-variant">
                          No manager linked
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-on-surface-variant">
                      📍 {h.addressDescription} ({h.campusVicinity})
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-outline">
                      <span>{h._count.rooms} room types listed</span>
                      <span>•</span>
                      <span className="text-secondary font-semibold">
                        {h._count.contactEvents} student contact taps
                      </span>
                      {h.managerInviteCode && !h.claimedBy && (
                        <>
                          <span>•</span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyCode(h.id, h.managerInviteCode!)
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-secondary-container/30 border border-secondary/25 text-on-secondary-container font-label-mono font-bold hover:bg-secondary-container/50 cursor-pointer"
                          >
                            <span>Invite: {h.managerInviteCode}</span>
                            {copiedId === h.id ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* 1-CLICK ACTIONS */}
                  <div className="flex flex-wrap items-center gap-2 self-end lg:self-center">
                    {!h.claimedBy && !claimsAuthRequired && (
                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={() => handleGenerateInvite(h.id)}
                        className="px-3 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold flex items-center gap-1 transition cursor-pointer disabled:opacity-50"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-secondary" />
                        <span>
                          {isGenerating
                            ? "Generating…"
                            : h.managerInviteCode
                            ? "New Code"
                            : "Generate Code"}
                        </span>
                      </button>
                    )}

                    {h.claimedBy && !claimsAuthRequired && (
                      <button
                        type="button"
                        onClick={() => setRevokeTarget({ id: h.id, name: h.name })}
                        className="px-2.5 py-1.5 rounded-xl bg-surface-container hover:bg-error-container hover:text-on-error-container text-on-surface-variant text-xs font-semibold transition cursor-pointer"
                      >
                        Release Lock
                      </button>
                    )}

                    {isUpdating ? (
                      <Loader2 className="w-5 h-5 text-secondary animate-spin" />
                    ) : isVerified ? (
                      <button
                        onClick={() => handleUpdateStatus(h.id, "UNVERIFIED")}
                        className="px-3 py-1.5 rounded-xl bg-tertiary-fixed/60 hover:bg-tertiary-fixed text-on-tertiary-fixed-variant text-xs font-bold border border-tertiary-fixed-dim/60 transition cursor-pointer"
                      >
                        Revoke Verification
                      </button>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleUpdateStatus(h.id, "VERIFIED")}
                          className="px-3 py-1.5 rounded-xl bg-secondary hover:bg-on-secondary-container text-on-secondary text-xs font-bold transition shadow-sm flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          Approve &amp; Verify
                        </button>
                        <button
                          onClick={() => handleUpdateStatus(h.id, "REJECTED")}
                          className="px-3 py-1.5 rounded-xl bg-surface-container hover:bg-error-container hover:text-on-error-container text-on-surface-variant text-xs font-semibold transition cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
            )}
          </div>
        </div>

        {/* 🛡️ CAMPUS AGENTS VERIFICATION QUEUE */}
        {!claimsAuthRequired && (
          <div className="bg-surface-container-lowest rounded-2xl border border-surface-container shadow-sm overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-surface-container flex items-center justify-between gap-2">
              <div>
                <h3 className="font-headline-sm text-base font-bold text-on-surface">
                  Campus Agents Vetting
                </h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Only verified agents can list rooms into existing verified hostels.
                </p>
              </div>
              <span className="font-label-mono text-[11px] text-on-surface-variant tabular-nums">
                {agents.length} agent{agents.length === 1 ? "" : "s"}
              </span>
            </div>

            {agents.length === 0 ? (
              <div className="p-6 text-center text-xs text-on-surface-variant">
                No agent accounts registered yet.
              </div>
            ) : (
              <div className="divide-y divide-surface-container">
                {agents.map((ag) => (
                  <div
                    key={ag.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-container-low/60"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-headline-sm text-sm font-bold text-on-surface">
                          {ag.fullName || "Campus Agent"}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            ag.isVerifiedAgent
                              ? "bg-secondary-container/50 text-on-secondary-container"
                              : "bg-tertiary-fixed/70 text-on-tertiary-fixed-variant"
                          }`}
                        >
                          {ag.isVerifiedAgent ? "Verified Agent" : "Pending Vetting"}
                        </span>
                      </div>
                      <p className="text-xs text-on-surface-variant font-label-mono">
                        {ag.phone} · {ag._count.rooms} rooms · {ag._count.hostelsCreated} hostels registered
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {processingAgentId === ag.id ? (
                        <Loader2 className="w-5 h-5 text-secondary animate-spin" />
                      ) : ag.isVerifiedAgent ? (
                        <button
                          type="button"
                          onClick={() => handleToggleAgentVerification(ag.id, false)}
                          className="px-3 py-1.5 rounded-xl bg-surface-container hover:bg-error-container hover:text-on-error-container text-on-surface-variant text-xs font-semibold transition cursor-pointer"
                        >
                          Revoke Agent
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleToggleAgentVerification(ag.id, true)}
                          className="px-3.5 py-1.5 rounded-xl bg-secondary hover:bg-on-secondary-container text-on-secondary text-xs font-bold transition cursor-pointer flex items-center gap-1"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          Verify Agent
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 💸 ESCROW REFUND & DISPUTE QUEUE */}
        {!claimsAuthRequired && (
          <div className="bg-surface-container-lowest rounded-2xl border border-surface-container shadow-sm overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-surface-container flex items-center justify-between gap-2">
              <div>
                <h3 className="font-headline-sm text-base font-bold text-on-surface">
                  Escrow Refunds &amp; Student Disputes
                </h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Approving a refund returns the deposit to the student via Paystack and immediately re-opens the bed.
                </p>
              </div>
              <span className="font-label-mono text-[11px] text-on-surface-variant tabular-nums">
                {disputes.filter((d) => d.refundStatus === "REQUESTED").length} pending
              </span>
            </div>

            {disputes.length === 0 ? (
              <div className="p-6 text-center text-xs text-on-surface-variant">
                No escrow refund requests submitted yet.
              </div>
            ) : (
              <div className="divide-y divide-surface-container">
                {disputes.map((d) => (
                  <div
                    key={d.id}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-surface-container-low/60"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-label-mono text-xs font-bold text-on-surface">
                          {d.reference}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            d.escrowStatus === "REFUNDED"
                              ? "bg-secondary-container/50 text-on-secondary-container"
                              : d.refundStatus === "REQUESTED"
                              ? "bg-tertiary-fixed text-on-tertiary-fixed-variant"
                              : "bg-surface-container text-on-surface-variant"
                          }`}
                        >
                          {d.escrowStatus === "REFUNDED"
                            ? "REFUNDED"
                            : d.refundStatus || d.escrowStatus}
                        </span>
                        <span className="font-label-mono text-xs font-bold text-secondary">
                          GHS {d.totalAmount}
                        </span>
                      </div>
                      <p className="text-xs text-on-surface">
                        <strong>{d.hostel.name}</strong> ({d.room.roomType}) · Student:{" "}
                        {d.studentName || d.studentPhone} ({d.studentPhone})
                      </p>
                      {d.refundReason && (
                        <p className="text-xs text-on-surface-variant italic">
                          &ldquo;{d.refundReason}&rdquo;
                        </p>
                      )}
                    </div>

                    {d.refundStatus === "REQUESTED" && d.escrowStatus === "HELD_IN_ESCROW" && (
                      <div className="flex items-center gap-2 shrink-0">
                        {processingRefundId === d.id ? (
                          <Loader2 className="w-5 h-5 text-secondary animate-spin" />
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleRefundDecision(d.id, "APPROVE")}
                              className="px-3.5 py-2 rounded-xl bg-secondary hover:bg-on-secondary-container text-on-secondary text-xs font-bold transition cursor-pointer"
                            >
                              Approve Refund
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRefundDecision(d.id, "REJECT")}
                              className="px-3 py-2 rounded-xl bg-surface-container hover:bg-error-container hover:text-on-error-container text-on-surface text-xs font-semibold transition cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {revokeTarget && (
        <div role="dialog" aria-modal="true" aria-label={`Release manager lock for ${revokeTarget.name}`} className="fixed inset-0 z-50 bg-primary-container/50 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain">
          <div className="bg-surface-container-lowest rounded-2xl max-w-md w-full p-6 shadow-xl border border-surface-container space-y-4">
            <h3 className="font-headline-sm text-base font-bold text-on-surface">
              Release manager lock for {revokeTarget.name}?
            </h3>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              This removes the current manager assignment so a new verified manager can be linked via invite code or claim approval.
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => handleRevokeManager(revokeTarget.id)}
                className="flex-1 py-2.5 bg-error hover:opacity-90 text-on-error rounded-xl text-xs font-bold cursor-pointer"
              >
                Release Lock
              </button>
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className="px-4 py-2.5 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-primary-container text-on-primary px-4 py-3 rounded-xl shadow-lg text-xs font-medium">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
