"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppIcon } from "@/components/AppIcon";
import { PublicTopBar } from "@/components/PublicTopBar";
import { formatGHS } from "@/lib/utils";

interface StudentBooking {
  id: string;
  reference: string;
  porterPin: string;
  roomId: string;
  term: string;
  rentAmount: number;
  scoutFee: number;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: "PENDING" | "PAID" | "FAILED";
  escrowStatus: "HELD_IN_ESCROW" | "CLEARED" | "SWEPT" | "REFUNDED" | "CANCELLED";
  refundStatus?: "REQUESTED" | "APPROVED" | "REJECTED" | null;
  createdAt: string;
  hostel: {
    id: string;
    name: string;
    addressDescription: string;
    campusVicinity: string;
    coverImage: string | null;
  };
  room: {
    id: string;
    roomType: string;
    photos: string[];
  };
}

export default function StudentBookingsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [bookings, setBookings] = useState<StudentBooking[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch("/api/bookings/me");
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to load bookings");
        }
        if (active) setBookings(data.bookings || []);
      } catch (err: unknown) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load bookings");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col">
      <PublicTopBar activeTab="bookings" />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 pt-24 pb-10 space-y-6">
        <div>
          <p className="font-label-mono text-[11px] uppercase tracking-wider text-secondary font-bold">
            Student Pass Hub
          </p>
          <h1 className="font-headline-lg text-2xl font-extrabold text-on-surface mt-1">
            My Hostel Bookings &amp; Check-In Passes
          </h1>
          <p className="text-xs text-on-surface-variant mt-1">
            Show your Porter Check-In PIN at the hostel gate when collecting your room key.
          </p>
        </div>

        {loading ? (
          <div className="py-16 text-center space-y-3">
            <AppIcon name="progress_activity" className="text-3xl text-secondary animate-spin" />
            <p className="text-xs text-on-surface-variant font-label-mono">
              Loading your bookings…
            </p>
          </div>
        ) : error ? (
          <div className="p-6 rounded-2xl bg-error-container/50 border border-error/20 text-sm text-on-error-container">
            {error}
          </div>
        ) : bookings.length === 0 ? (
          <div className="bg-surface-container-lowest rounded-2xl border border-surface-container p-10 text-center space-y-3 shadow-xs">
            <AppIcon name="hotel" className="text-4xl text-on-surface-variant" />
            <h2 className="font-headline-sm text-base font-bold text-on-surface">
              No hostel bookings yet
            </h2>
            <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
              Once you book a verified room with MoMo, your Check-In Pass and Porter PIN will stay saved here.
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 mt-2 px-4 py-2.5 rounded-xl bg-secondary text-white text-xs font-bold hover:bg-on-secondary-container transition"
            >
              <span>Explore Verified Hostels</span>
              <AppIcon name="arrow_forward" className="text-[15px]" />
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {bookings.map((b) => {
              const photo =
                b.room?.photos?.[0] ||
                b.hostel.coverImage ||
                "/images/hostels/photo-1555854877-bab0e564b8d5.jpg";
              const isPaid = b.paymentStatus === "PAID";
              const isHeld = b.escrowStatus === "HELD_IN_ESCROW";

              return (
                <div
                  key={b.id}
                  className="bg-surface-container-lowest rounded-2xl border border-surface-container p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo}
                      alt={b.hostel.name}
                      className="w-16 h-16 rounded-xl object-cover shrink-0 bg-surface-container"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-label-mono text-[11px] font-bold text-on-surface-variant">
                          {b.reference}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            b.escrowStatus === "REFUNDED"
                              ? "bg-secondary-container/60 text-on-secondary-container"
                              : b.escrowStatus === "CANCELLED" || b.paymentStatus === "FAILED"
                              ? "bg-error-container/60 text-on-error-container"
                              : !isPaid
                              ? "bg-amber-100 text-amber-800"
                              : b.refundStatus === "REQUESTED"
                              ? "bg-tertiary-fixed text-on-tertiary-fixed-variant"
                              : isHeld
                              ? "bg-secondary-container/60 text-on-secondary-container"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {b.escrowStatus === "REFUNDED"
                            ? "Refunded"
                            : b.escrowStatus === "CANCELLED" || b.paymentStatus === "FAILED"
                            ? "Cancelled / Expired"
                            : !isPaid
                            ? "Payment Pending"
                            : b.refundStatus === "REQUESTED"
                            ? "Refund Requested"
                            : isHeld
                            ? "Awaiting Key Handoff"
                            : "Keys Collected"}
                        </span>
                      </div>
                      <h2 className="font-headline-sm text-base font-bold text-on-surface truncate">
                        {b.hostel.name}
                      </h2>
                      <p className="text-xs text-on-surface-variant">
                        {b.room.roomType} • {formatGHS(b.totalAmount)} ({b.paymentMethod})
                      </p>
                      <p className="text-[11px] text-on-surface-variant">
                        {b.hostel.addressDescription}
                      </p>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2.5 shrink-0 border-t sm:border-t-0 pt-3 sm:pt-0 border-surface-container">
                    <div className="text-left sm:text-right">
                      <span className="block text-[10px] font-label-mono uppercase text-on-surface-variant">
                        Porter PIN
                      </span>
                      <span className="font-label-mono text-sm font-extrabold text-secondary tracking-wider">
                        {isPaid ? b.porterPin : "Pending"}
                      </span>
                    </div>
                    <Link
                      href={`/checkout/${b.roomId}/success?ref=${encodeURIComponent(b.reference)}`}
                      className="px-3.5 py-2 rounded-xl bg-secondary hover:bg-on-secondary-container text-white text-xs font-bold transition shadow-xs"
                    >
                      View Pass →
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
