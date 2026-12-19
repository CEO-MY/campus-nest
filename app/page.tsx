"use client";

import { useEffect, useRef, useState, useMemo } from "react";
import Link from "next/link";
import { CampusNestIcon } from "@/components/Logo";
import { formatCampusProximity, formatGHS, formatRelativeTime } from "@/lib/utils";
import { getCachedRooms, saveCachedRooms } from "@/lib/offline-cache";
import { AppIcon } from "@/components/AppIcon";
import { PublicTopBar } from "@/components/PublicTopBar";
import { CustomSelect, SelectOption } from "@/components/CustomSelect";
import { SUPPORT_EMAIL, SUPPORT_WHATSAPP_DISPLAY, SUPPORT_WHATSAPP_URL } from "@/lib/support-contact";

const MOVE_IN_TERM_OPTIONS: SelectOption[] = [
  {
    value: "Full Academic Year (Sep - May)",
    label: "Full Academic Year (Sep - May)",
    description: "Both semesters • Best academic rate",
    icon: "event",
  },
  {
    value: "First Semester Only (Sep - Dec)",
    label: "First Semester Only (Sep - Dec)",
    description: "4-month semester residency",
    icon: "event",
  },
  {
    value: "Second Semester Only (Jan - May)",
    label: "Second Semester Only (Jan - May)",
    description: "5-month spring residency",
    icon: "event",
  },
  {
    value: "Vacation / Resit Stay",
    label: "Vacation / Resit Stay",
    description: "Short modular summer stay",
    icon: "timer",
  },
];

const ROOM_TYPE_OPTIONS: SelectOption[] = [
  {
    value: "ALL",
    label: "All Room Types",
    description: "Compare every occupancy tier",
    icon: "bed",
  },
  {
    value: "1-in-a-room",
    label: "1-in-a-Room (Self-Contained)",
    description: "Private room with en-suite bath",
    icon: "bed",
  },
  {
    value: "2-in-a-room",
    label: "2-in-a-Room",
    description: "Shared with 1 roommate",
    icon: "bed",
  },
  {
    value: "3-in-a-room",
    label: "3-in-a-Room",
    description: "Shared with 2 roommates",
    icon: "bed",
  },
  {
    value: "4-in-a-room",
    label: "4-in-a-Room",
    description: "Budget 4-bed student suite",
    icon: "bed",
  },
];

const SORT_OPTIONS: SelectOption[] = [
  {
    value: "featured",
    label: "Recently Checked",
    description: "Freshest verified listings first",
    icon: "verified",
  },
  {
    value: "price_asc",
    label: "Price: Low to High",
    description: "Most affordable options first",
    icon: "payments",
  },
  {
    value: "price_desc",
    label: "Price: High to Low",
    description: "Executive suites first",
    icon: "payments",
  },
  {
    value: "closest",
    label: "Closest to Gate",
    description: "Shortest walk to UPSA Main Gate",
    icon: "directions_walk",
  },
];

interface Hostel {
  id: string;
  name: string;
  slug: string;
  addressDescription: string;
  campusVicinity: string;
  latitude: number;
  longitude: number;
  verificationStatus: string;
  coverImage: string | null;
}

interface Agent {
  id: string;
  fullName: string | null;
  phone: string;
}

interface Room {
  id: string;
  hostelId: string;
  roomType: string;
  price: number;
  pricePeriod: string;
  capacity: number;
  availableBeds?: number;
  genderPreference: string;
  amenities: string[];
  photos: string[];
  videos?: string[];
  availabilityStatus: string;
  source: string;
  lastUpdatedAt: string;
  hostel: Hostel;
  agent: Agent | null;
}

export default function StudentHomeDiscovery() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [targetCampus, setTargetCampus] = useState("All Campuses (UPSA & Legon)");
  const [searchQuery, setSearchQuery] = useState("");
  const [moveInTerm, setMoveInTerm] = useState("Full Academic Year (Sep - May)");
  const [roomType, setRoomType] = useState("ALL");
  const [budgetMax, setBudgetMax] = useState<number>(6500);
  const [debouncedBudgetMax, setDebouncedBudgetMax] = useState<number>(6500);
  const [activeFastFilter, setActiveFastFilter] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState("featured");

  // Compare Drawer & UI Modals state
  const [comparedRoomIds, setComparedRoomIds] = useState<string[]>([]);
  const [showCompareDrawer, setShowCompareDrawer] = useState(false);
  const [activeNavTab, setActiveNavTab] = useState<"hostels" | "escrow">("hostels");
  const manualNavLockUntilRef = useRef<number>(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [policyModal, setPolicyModal] = useState<"terms" | "privacy" | "refund" | null>(null);

  // Sync top bar active tab with scroll position (#how-escrow-works vs hostels)
  useEffect(() => {
    const updateActiveTabFromScroll = () => {
      if (Date.now() < manualNavLockUntilRef.current) return;
      const escrowEl = document.getElementById("how-escrow-works");
      if (!escrowEl) return;
      const rect = escrowEl.getBoundingClientRect();
      const nextTab = rect.top <= window.innerHeight * 0.45 ? "escrow" : "hostels";
      setActiveNavTab((prev) => (prev === nextTab ? prev : nextTab));
    };

    updateActiveTabFromScroll();
    window.addEventListener("scroll", updateActiveTabFromScroll, { passive: true });
    return () => window.removeEventListener("scroll", updateActiveTabFromScroll);
  }, []);

  const handleSelectSection = (tab: "hostels" | "escrow") => {
    setActiveNavTab(tab);
    manualNavLockUntilRef.current = Date.now() + 750;
    const targetId = tab === "escrow" ? "how-escrow-works" : "verified-listings";
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  // Read ?campus= URL parameter on initial mount
  useEffect(() => {
    let active = true;
    const campusParam = new URLSearchParams(window.location.search)
      .get("campus")
      ?.toLowerCase();
    if (campusParam === "upsa" || campusParam === "ug") {
      Promise.resolve().then(() => {
        if (!active) return;
        setTargetCampus(
          campusParam === "upsa"
            ? "UPSA (Legon East / Madina)"
            : "UG Legon (Legon East / TF)"
        );
      });
    }
    return () => {
      active = false;
    };
  }, []);

  // Debounce budget slider so dragging doesn't flood /api/rooms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedBudgetMax(budgetMax);
    }, 200);
    return () => clearTimeout(timer);
  }, [budgetMax]);

  // Fetch real rooms from PostgreSQL API (paginated)
  useEffect(() => {
    let active = true;
    async function fetchRooms() {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (debouncedBudgetMax) params.set("maxPrice", debouncedBudgetMax.toString());
        if (roomType !== "ALL") params.set("roomType", roomType);
        params.set("page", "1");
        params.set("limit", "24");

        const res = await fetch(`/api/rooms?${params.toString()}`);
        const data = await res.json();
        if (active && data.rooms) {
          setRooms(data.rooms);
          setPage(data.page || 1);
          setHasMore(Boolean(data.hasMore));
          setTotalCount(data.totalCount ?? data.rooms.length);
          void saveCachedRooms(data.rooms);
        }
      } catch (err) {
        console.warn("Using offline cached rooms:", err);
        const cached = await getCachedRooms<Room>();
        if (active && cached) {
          setRooms(cached);
          setHasMore(false);
          setTotalCount(cached.length);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchRooms();
    return () => {
      active = false;
    };
  }, [debouncedBudgetMax, roomType]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const params = new URLSearchParams();
      if (debouncedBudgetMax) params.set("maxPrice", debouncedBudgetMax.toString());
      if (roomType !== "ALL") params.set("roomType", roomType);
      params.set("page", String(nextPage));
      params.set("limit", "24");

      const res = await fetch(`/api/rooms?${params.toString()}`);
      const data = await res.json();
      if (data.rooms) {
        setRooms((prev) => {
          const seen = new Set(prev.map((r) => r.id));
          return [...prev, ...data.rooms.filter((r: Room) => !seen.has(r.id))];
        });
        setPage(data.page || nextPage);
        setHasMore(Boolean(data.hasMore));
        setTotalCount(data.totalCount ?? totalCount);
      }
    } finally {
      setLoadingMore(false);
    }
  };

  // Handle Contact Tap Analytics
  const logContactTap = (roomId: string, hostelId: string, type: "WHATSAPP" | "CALL") => {
    fetch("/api/analytics/contact-tap", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ roomId, hostelId, contactType: type }),
    }).catch(() => {});
  };

  // Compare Toggle Handler
  const toggleCompare = (roomId: string) => {
    setComparedRoomIds((prev) => {
      if (prev.includes(roomId)) {
        return prev.filter((id) => id !== roomId);
      }
      if (prev.length >= 4) {
        showToast("You can compare up to 4 rooms at a time.");
        return prev;
      }
      return [...prev, roomId];
    });
  };

  // Filtered & sorted rooms
  const filteredRooms = useMemo(() => {
    const matched = rooms.filter((r) => {
      const matchesCampus =
        targetCampus.startsWith("All") ||
        (targetCampus.includes("UPSA") &&
          (r.hostel.campusVicinity.toLowerCase().includes("upsa") ||
            r.hostel.addressDescription.toLowerCase().includes("upsa") ||
            r.hostel.addressDescription.toLowerCase().includes("madina") ||
            r.hostel.addressDescription.toLowerCase().includes("agbogba"))) ||
        (targetCampus.includes("Legon") &&
          (r.hostel.addressDescription.toLowerCase().includes("legon") ||
            r.hostel.name.toLowerCase().includes("prestige") ||
            r.hostel.name.toLowerCase().includes("tf")));

      const matchesSearch =
        !searchQuery.trim() ||
        r.hostel.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.hostel.addressDescription.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.roomType.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesFastFilter =
        !activeFastFilter ||
        (activeFastFilter === "close_to_gate"
          ? formatCampusProximity(
              r.hostel.latitude,
              r.hostel.longitude,
              r.hostel.campusVicinity
            ).distanceMeters <= 800
          : r.amenities.some((a) => a.toLowerCase().includes(activeFastFilter.toLowerCase())));

      return matchesCampus && matchesSearch && matchesFastFilter;
    });

    if (sortBy === "price_asc") {
      return [...matched].sort((a, b) => a.price - b.price);
    }
    if (sortBy === "price_desc") {
      return [...matched].sort((a, b) => b.price - a.price);
    }
    if (sortBy === "closest") {
      return [...matched].sort(
        (a, b) =>
          formatCampusProximity(
            a.hostel.latitude,
            a.hostel.longitude,
            a.hostel.campusVicinity
          ).distanceMeters -
          formatCampusProximity(
            b.hostel.latitude,
            b.hostel.longitude,
            b.hostel.campusVicinity
          ).distanceMeters
      );
    }
    return matched;
  }, [rooms, targetCampus, searchQuery, activeFastFilter, sortBy]);

  // Compared Room Objects
  const comparedRooms = useMemo(() => {
    return rooms.filter((r) => comparedRoomIds.includes(r.id));
  }, [rooms, comparedRoomIds]);

  return (
    <div className="bg-surface font-body-md text-on-surface antialiased min-h-screen flex flex-col selection:bg-secondary-container">
      {/* 🧭 FIXED DARK-GLASS EDITORIAL HEADER WITH SLIDING PILL TABS */}
      <PublicTopBar
        activeTab={activeNavTab}
        onSelectSection={handleSelectSection}
        campusFilter={{
          value: targetCampus,
          onChange: setTargetCampus,
        }}
        compareAction={{
          count: comparedRoomIds.length,
          onClick: () => setShowCompareDrawer((prev) => !prev),
        }}
      />

      {/* 🚀 MAIN CONTENT */}
      <main id="top" className="w-full pt-[75px] bg-surface flex-1">
        {/* EDITORIAL HERO + DARK-GLASS DISCOVERY DOCK (SANDWICH LAYOUT) */}
        <section className="relative w-full overflow-hidden bg-slate-950 min-h-[78svh] lg:min-h-[84svh] flex flex-col justify-between">
          {/* Real Local Hostel Photograph */}
          <img
            src="/images/hostels/photo-1522708323590-d24dbb6b0267.jpg"
            alt="Verified student residence interior near UPSA and Legon"
            className="absolute inset-0 h-full w-full object-cover object-center opacity-85"
          />

          {/* Moody Left-to-Right Editorial Vignette Scrim */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(105deg, rgba(8,13,24,0.94) 0%, rgba(8,13,24,0.78) 46%, rgba(8,13,24,0.34) 100%)",
            }}
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-44"
            style={{
              background:
                "linear-gradient(to top, rgba(8,13,24,0.92) 0%, rgba(8,13,24,0.45) 55%, transparent 100%)",
            }}
          />

          {/* TOP LAYER: Left-Aligned Editorial Stack */}
          <div className="relative z-10 mx-auto w-full max-w-[1440px] px-margin pt-12 sm:pt-20 pb-8 flex-1 flex items-center">
            <div className="max-w-xl space-y-5 text-left">
              <p className="font-label-mono text-[11px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-amber-400">
                Verified Student Living · UPSA &amp; Legon
              </p>

              <h1 className="font-editorial-serif text-4xl sm:text-6xl font-bold tracking-tight text-white leading-[1.06] drop-shadow-sm">
                Hostels Verified
                <span className="block italic text-amber-400 mt-1">
                  Before You Pay.
                </span>
              </h1>

              <p className="font-body-md sm:font-body-lg text-sm sm:text-base text-slate-200/90 max-w-md leading-relaxed">
                In-person checked hostels around UPSA, Madina, and East Legon—with confirmed water flow, prepaid meters, and MoMo payment protection until keys are in hand.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById("verified-listings");
                    if (el) el.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="inline-flex items-center gap-2.5 bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-label-mono text-xs font-extrabold uppercase tracking-[0.14em] px-6 py-3.5 rounded-sm shadow-lg transition-all cursor-pointer"
                >
                  <span>Explore Verified Hostels</span>
                  <AppIcon name="arrow_forward" className="text-[16px]" />
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectSection("escrow")}
                  className="text-xs font-semibold text-slate-200 hover:text-amber-300 transition-colors underline underline-offset-4 cursor-pointer"
                >
                  How MoMo Protection Works
                </button>
              </div>
            </div>
          </div>

          {/* BOTTOM EDGE OF HERO: Slim Dark-Glass Quick Search Strip + Fast Filter Pills */}
          <div className="relative z-10 mx-auto w-full max-w-[1440px] px-margin pb-8 sm:pb-10">
            <div className="rounded-xl bg-slate-950/75 backdrop-blur-xl p-2.5 sm:p-3 shadow-2xl border border-white/15 text-white">
              <div className="grid grid-cols-2 lg:grid-cols-12 gap-2 items-stretch">
                {/* 1. Hostel or Area */}
                <div className="col-span-2 lg:col-span-3 flex flex-col justify-center gap-0.5 rounded-lg bg-white/5 px-3.5 py-2 border border-white/10 focus-within:border-amber-400/60 focus-within:bg-white/10 transition-colors">
                  <span className="font-label-mono text-[10px] uppercase tracking-wider font-semibold text-amber-300 flex items-center gap-1">
                    <AppIcon name="search" className="text-[13px]" /> Hostel or Area
                  </span>
                  <input
                    aria-label="Hostel or Area"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="e.g. Evandy, TF Hostel, Agbogba..."
                    className="w-full bg-transparent text-[13px] font-semibold text-white focus:outline-none placeholder:text-slate-400 placeholder:font-normal"
                    type="text"
                  />
                </div>

                {/* 2. Move-in Term */}
                <div className="col-span-1 lg:col-span-3 flex flex-col justify-center gap-0.5 rounded-lg bg-white/5 hover:bg-white/[0.08] px-3.5 py-2 border border-white/10 focus-within:border-amber-400/60 transition-colors">
                  <span className="font-label-mono text-[10px] uppercase tracking-wider font-semibold text-slate-300 flex items-center gap-1">
                    <AppIcon name="event" className="text-[13px]" /> Move-in Term
                  </span>
                  <CustomSelect
                    ariaLabel="Move-in Term"
                    variant="dark-glass"
                    align="left"
                    menuMinWidth={265}
                    value={moveInTerm}
                    onChange={setMoveInTerm}
                    options={MOVE_IN_TERM_OPTIONS}
                  />
                </div>

                {/* 3. Room Type */}
                <div className="col-span-1 lg:col-span-2 flex flex-col justify-center gap-0.5 rounded-lg bg-white/5 hover:bg-white/[0.08] px-3.5 py-2 border border-white/10 focus-within:border-amber-400/60 transition-colors">
                  <span className="font-label-mono text-[10px] uppercase tracking-wider font-semibold text-slate-300 flex items-center gap-1">
                    <AppIcon name="bed" className="text-[13px]" /> Room Type
                  </span>
                  <CustomSelect
                    ariaLabel="Room Type"
                    variant="dark-glass"
                    align="left"
                    menuMinWidth={255}
                    value={roomType}
                    onChange={setRoomType}
                    options={ROOM_TYPE_OPTIONS}
                  />
                </div>

                {/* 4. Max Budget */}
                <div className="col-span-1 lg:col-span-2 flex flex-col justify-center gap-1 rounded-lg bg-white/5 px-3.5 py-2 border border-white/10">
                  <div className="flex items-center justify-between">
                    <span className="font-label-mono text-[10px] uppercase tracking-wider font-semibold text-slate-300">Budget Max</span>
                    <span className="font-label-mono text-[12px] font-bold text-amber-400 tabular-nums">{formatGHS(budgetMax)}</span>
                  </div>
                  <input
                    aria-label="Academic Term Budget Range"
                    className="w-full accent-amber-400 cursor-pointer h-1.5 bg-white/20 rounded-lg"
                    max="10000"
                    min="2000"
                    step="500"
                    type="range"
                    value={budgetMax}
                    onChange={(e) => setBudgetMax(Number(e.target.value))}
                  />
                </div>

                {/* 5. Find Rooms CTA */}
                <div className="col-span-1 lg:col-span-2 flex">
                  <button
                    onClick={() => {
                      const el = document.getElementById("verified-listings");
                      if (el) el.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="group flex h-full min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-secondary px-3.5 font-label-lg text-[13px] font-bold text-white transition-all duration-150 hover:bg-on-secondary-container active:scale-[0.99] shadow-sm cursor-pointer"
                    type="button"
                  >
                    <span>Find Rooms ({filteredRooms.length})</span>
                    <AppIcon name="arrow_forward" className="text-[16px] transition-transform duration-150 group-hover:translate-x-1" />
                  </button>
                </div>
              </div>
            </div>

            {/* Popular Filter Chips */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="font-label-mono text-[11px] uppercase tracking-wider text-slate-300 font-semibold mr-1">
                Quick filters:
              </span>

              {[
                { label: "Standby Generator", icon: "bolt", query: "generator" },
                { label: "Fast WiFi", icon: "wifi", query: "wifi" },
                { label: "Close to Gate", icon: "directions_walk", query: "close_to_gate" },
                { label: "CCTV & Security", icon: "lock", query: "cctv" },
                { label: "Borehole Water", icon: "water_drop", query: "water" },
              ].map((pill, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveFastFilter(activeFastFilter === pill.query ? null : pill.query)}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1 font-label-md text-[12px] font-medium backdrop-blur-md transition-all cursor-pointer ${
                    activeFastFilter === pill.query
                      ? "border-amber-300 bg-amber-400 text-slate-950 font-bold shadow-sm"
                      : "border-white/20 bg-slate-950/60 text-slate-100 hover:bg-slate-900/80"
                  }`}
                >
                  <AppIcon name={pill.icon} className="text-[13px]" />
                  {pill.label}
                </button>
              ))}

              {activeFastFilter && (
                <button
                  onClick={() => setActiveFastFilter(null)}
                  className="rounded-full bg-white/90 px-2.5 py-1 text-xs text-error font-semibold underline cursor-pointer"
                >
                  Clear Filter
                </button>
              )}
            </div>
          </div>
        </section>

        {/* 🛡️ TRUST METRICS STRIP BRIDGING INTO LIGHT MARKETPLACE */}
        <section className="w-full bg-surface-container-low border-b border-surface-container py-6">
          <div className="mx-auto max-w-[1440px] px-margin grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="flex flex-col gap-1 rounded-xl border border-surface-container bg-surface-container-lowest p-space-md shadow-xs">
              <div className="flex items-center gap-1.5 font-label-md text-[12px] font-semibold text-secondary">
                <AppIcon name="verified" className="text-[16px]" />
                In-Person Checked
              </div>
              <span className="font-headline-md text-[22px] sm:text-[24px] font-bold tracking-tight text-on-surface tabular-nums">100% Real</span>
              <span className="font-body-sm text-[12px] text-on-surface-variant">Photos &amp; utilities checked on site</span>
            </div>

            <div className="flex flex-col gap-1 rounded-xl border border-surface-container bg-surface-container-lowest p-space-md shadow-xs">
              <div className="flex items-center gap-1.5 font-label-md text-[12px] font-semibold text-secondary">
                <AppIcon name="gpp_good" className="text-[16px]" />
                Payment Protection
              </div>
              <span className="font-headline-md text-[22px] sm:text-[24px] font-bold tracking-tight text-on-surface">Zero Scams</span>
              <span className="font-body-sm text-[12px] text-on-surface-variant">Full refund if room doesn&apos;t match</span>
            </div>

            <div className="flex flex-col gap-1 rounded-xl border border-surface-container bg-surface-container-lowest p-space-md shadow-xs">
              <div className="flex items-center gap-1.5 font-label-md text-[12px] font-semibold text-on-tertiary-container">
                <AppIcon name="support_agent" className="text-[16px]" />
                Campus Agents
              </div>
              <span className="font-headline-md text-[22px] sm:text-[24px] font-bold tracking-tight text-on-surface tabular-nums">Free Tours</span>
              <span className="font-body-sm text-[12px] text-on-surface-variant">Walk with an agent from Main Gate</span>
            </div>

            <div className="flex flex-col gap-1 rounded-xl border border-surface-container bg-surface-container-lowest p-space-md shadow-xs">
              <div className="flex items-center gap-1.5 font-label-md text-[12px] font-semibold text-on-secondary-container">
                <AppIcon name="star" className="text-[16px]" />
                Key-First Release
              </div>
              <span className="font-headline-md text-[22px] sm:text-[24px] font-bold tracking-tight text-on-surface tabular-nums">Porter PIN</span>
              <span className="font-body-sm text-[12px] text-on-surface-variant">Landlord paid after you collect keys</span>
            </div>
          </div>
        </section>

        {/* 🏢 NEIGHBORHOOD RAIL: VERIFIED HOSTELS LISTINGS */}
        <section id="verified-listings" className="w-full py-space-xl scroll-mt-20">
          <div className="mx-auto max-w-[1440px] px-margin space-y-space-lg">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-space-sm border-b border-surface-container pb-4">
              <div>
                <div className="flex items-center gap-space-xs font-label-md text-[12px] text-secondary font-semibold">
                  <span className="h-2 w-2 rounded-full bg-secondary animate-pulse" /> Inspected &amp; Ready to Tour
                </div>
                <h2 className="font-headline-lg text-headline-lg text-on-surface mt-1">
                  Verified Student Hostels Near UPSA &amp; Legon
                </h2>
                <p className="font-body-md text-body-md text-on-surface-variant">
                  Safe, well-lit streets with confirmed water flow, standby generators, and 24/7 hostel security.
                </p>
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                <span className="font-label-md text-[13px] text-secondary font-semibold tabular-nums">
                  {filteredRooms.length} verified rooms available
                </span>
                <CustomSelect
                  ariaLabel="Sort listings"
                  variant="toolbar-light"
                  align="right"
                  menuMinWidth={230}
                  value={sortBy}
                  onChange={setSortBy}
                  options={SORT_OPTIONS}
                  buttonClassName="text-xs font-semibold bg-white shadow-xs"
                />
              </div>
            </div>

            {/* Room Cards Grid */}
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-space-md">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-96 rounded-xl bg-surface-container-low animate-pulse" />
                ))}
              </div>
            ) : filteredRooms.length === 0 ? (
              <div className="p-12 text-center bg-surface-container-low rounded-2xl max-w-lg mx-auto">
                <AppIcon name="hotel" className="text-4xl text-on-surface-variant mb-2" />
                <h3 className="font-headline-sm text-on-surface">No rooms found matching your filter</h3>
                <p className="text-sm text-on-surface-variant mt-1 mb-4">
                  Try adjusting your budget or clearing the fast filter.
                </p>
                <button
                  onClick={() => {
                    setTargetCampus("All Campuses (UPSA & Legon)");
                    setBudgetMax(10000);
                    setRoomType("ALL");
                    setActiveFastFilter(null);
                    setSearchQuery("");
                  }}
                  className="px-4 py-2 bg-secondary text-white rounded-lg text-xs font-bold"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-space-md">
                {filteredRooms.map((room) => {
                  const isCompared = comparedRoomIds.includes(room.id);
                  const photo =
                    room.photos[0] ||
                    room.hostel.coverImage ||
                    "/images/hostels/photo-1555854877-bab0e564b8d5.jpg";

                  const proximity = formatCampusProximity(
                    room.hostel.latitude,
                    room.hostel.longitude,
                    room.hostel.campusVicinity
                  );
                  const updatedAgo = formatRelativeTime(room.lastUpdatedAt);
                  const isSemesterFilter = moveInTerm
                    .toLowerCase()
                    .includes("semester");
                  const shownPrice =
                    isSemesterFilter && room.pricePeriod === "YEAR"
                      ? Math.round(room.price * 0.535)
                      : room.price;
                  const shownPeriod =
                    isSemesterFilter && room.pricePeriod === "YEAR"
                      ? "SEMESTER"
                      : room.pricePeriod;
                  const topAmenitiesSummary =
                    room.amenities.slice(0, 2).join(" • ") || "Verified unit";

                  const agentPhone = room.agent?.phone || "+233240001122";
                  const cleanPhone = agentPhone.replace(/\D/g, "");
                  const whatsappMsg = encodeURIComponent(
                    `Hi, I saw ${room.hostel.name} (${room.roomType} for ${formatGHS(shownPrice)}) on CampusNest. I want to schedule a physical walkthrough.`
                  );

                  return (
                    <article
                      key={room.id}
                      className="group flex flex-col rounded-xl bg-surface-container-lowest p-space-md shadow-md transition-shadow hover:shadow-xl border border-surface-container"
                    >
                      {/* Photo Container */}
                      <div className="relative h-48 w-full overflow-hidden rounded-lg bg-surface-container">
                        <Link href={`/rooms/${room.id}`} className="block h-full w-full">
                          <img
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            src={photo}
                            alt={room.hostel.name}
                            loading="lazy"
                          />
                        </Link>
                        {/* Top Badges */}
                        <div className="absolute left-2 top-2 flex flex-col gap-1 pointer-events-none">
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-secondary/25 bg-surface-container-lowest/95 px-2.5 py-0.5 font-label-md text-[11px] font-semibold text-secondary backdrop-blur-md">
                            <span className="h-1.5 w-1.5 rounded-full bg-secondary animate-pulse" />
                            {room.capacity === 1
                              ? "Private Room · Available"
                              : `${room.capacity}-Bed Unit · ${room.availableBeds ?? room.capacity} bed${(room.availableBeds ?? room.capacity) === 1 ? "" : "s"} left`}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md border border-outline-variant/60 bg-surface-container-lowest/95 px-2.5 py-0.5 font-label-md text-[11px] font-semibold text-on-surface backdrop-blur-md">
                            <AppIcon name="verified_user" className="text-[12px] text-secondary" />
                            Verified · {updatedAgo}
                          </span>
                          {room.videos && room.videos.length > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-secondary/30 bg-primary-container/90 px-2.5 py-0.5 font-label-md text-[11px] font-semibold text-secondary-fixed backdrop-blur-md">
                              <AppIcon name="videocam" className="text-[12px]" />
                              Video Tour
                            </span>
                          )}
                        </div>
                        {/* Compare Checkbox */}
                        <div className="absolute right-2 top-2 z-10">
                          <label className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-label-md text-[11px] backdrop-blur-md cursor-pointer transition-colors ${
                            isCompared
                              ? "bg-secondary text-white font-semibold border-secondary"
                              : "border-outline-variant/60 bg-surface-container-lowest/95 text-on-surface hover:bg-surface-container-lowest"
                          }`}>
                            <input
                              type="checkbox"
                              checked={isCompared}
                              onChange={() => toggleCompare(room.id)}
                              className="accent-secondary"
                            />
                            Compare
                          </label>
                        </div>
                      </div>

                      {/* Content Body */}
                      <div className="mt-space-sm flex flex-col flex-1 justify-between gap-space-sm">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 rounded-md bg-secondary-container/30 px-2 py-0.5 font-label-md text-[11px] text-secondary font-semibold border border-secondary/20">
                              {proximity.label}
                            </span>
                            <div className="flex items-center gap-1 text-on-surface-variant font-label-mono text-[11px] font-semibold">
                              <AppIcon name="location_on" className="text-[13px] text-secondary" />
                              {room.hostel.campusVicinity}
                            </div>
                          </div>

                          <Link href={`/rooms/${room.id}`} className="hover:text-secondary transition-colors block">
                            <h3 className="font-headline-sm text-headline-sm text-on-surface mt-1 line-clamp-1 hover:text-secondary">
                              {room.hostel.name}
                            </h3>
                          </Link>
                          <p className="font-body-sm text-[12px] text-on-surface-variant line-clamp-1">
                            {room.roomType} • {room.hostel.addressDescription}
                          </p>

                          {/* Amenities Chips */}
                          <div className="mt-space-sm flex flex-wrap gap-1.5">
                            {room.amenities.slice(0, 4).map((amenity, idx) => (
                              <span
                                key={idx}
                                className="rounded-md border border-outline-variant/50 bg-surface-container-low px-2 py-0.5 font-body-sm text-[11px] text-on-surface-variant font-medium"
                              >
                                {amenity}
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* Price & Action Buttons */}
                        <div className="pt-space-xs border-t border-surface-container">
                          <div className="flex items-baseline justify-between py-1 gap-2">
                            <div>
                              <span className="font-headline-md text-headline-md font-bold text-on-surface tabular-nums">
                                {formatGHS(shownPrice)}
                              </span>
                              <span className="font-body-sm text-[12px] text-on-surface-variant">
                                {" "} / {shownPeriod}
                              </span>
                            </div>
                            <span className="rounded-md border border-secondary/25 bg-secondary-container/20 px-2 py-0.5 font-label-md text-[11px] text-secondary font-semibold truncate max-w-[155px]">
                              {topAmenitiesSummary}
                            </span>
                          </div>

                          <div className="mt-space-xs flex flex-col gap-2">
                            {/* View Details & 40-Point Agent Audit */}
                            <Link
                              href={`/rooms/${room.id}`}
                              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-surface-container-high font-label-md text-label-md text-on-surface hover:bg-surface-container-highest transition-colors font-medium border border-outline-variant/30"
                            >
                              <AppIcon name="verified" className="text-[16px] text-secondary" />
                              <span>View Details &amp; Room Photos</span>
                            </Link>

                            <div className="flex items-center gap-2">
                              {/* WhatsApp Tour Dispatch */}
                              <a
                                href={`https://wa.me/${cleanPhone}?text=${whatsappMsg}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => logContactTap(room.id, room.hostel.id, "WHATSAPP")}
                                className="flex-1 flex h-9 items-center justify-center gap-1 rounded-lg bg-surface-container-lowest border border-surface-container font-label-md text-label-md text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
                              >
                                <AppIcon name="chat" className="text-[16px] text-secondary" />
                                <span>WhatsApp</span>
                              </a>

                              {/* Direct Dial */}
                              <a
                                href={`tel:${agentPhone}`}
                                onClick={() => logContactTap(room.id, room.hostel.id, "CALL")}
                                aria-label="Call Agent"
                                title={`Call ${agentPhone}`}
                                className="w-9 h-9 shrink-0 flex items-center justify-center rounded-lg bg-surface-container-lowest border border-surface-container text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
                              >
                                <AppIcon name="call" className="text-[16px]" />
                              </a>

                              {/* Direct Escrow Reservation */}
                              <Link
                                href={`/rooms/${room.id}`}
                                className="flex-1 flex h-9 items-center justify-center gap-1 rounded-lg bg-secondary font-label-md text-label-md text-on-secondary hover:bg-on-secondary-container transition-colors shadow-sm cursor-pointer"
                              >
                                <AppIcon name="lock" className="text-[16px]" />
                                <span>Reserve</span>
                              </Link>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {hasMore && !loading && (
              <div className="pt-4 flex justify-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={handleLoadMore}
                  className="px-6 py-2.5 rounded-xl bg-surface-container-high hover:bg-secondary hover:text-white text-on-surface text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {loadingMore
                    ? "Loading more rooms…"
                    : `Load More Rooms (${rooms.length} of ${totalCount})`}
                </button>
              </div>
            )}
          </div>
        </section>

        {/* 🔒 HOW ESCROW & AGENTS WORK (3 STEPS) */}
        <section id="how-escrow-works" className="w-full bg-surface-container-low py-space-xl border-y border-surface-container scroll-mt-20">
          <div className="mx-auto max-w-[1440px] px-margin">
            <div className="max-w-2xl space-y-2">
              <span className="font-label-mono text-label-mono uppercase text-secondary font-bold">
                Safety by Architecture
              </span>
              <h2 className="font-headline-lg text-headline-lg text-on-surface">
                How CampusNest Protects Your Tenancy
              </h2>
              <p className="font-body-md text-body-md text-on-surface-variant">
                We removed deceptive middlemen and phantom listings. Your money never touches the landlord until you inspect the room and turn the lock yourself.
              </p>
            </div>

            <div className="mt-space-lg grid grid-cols-1 md:grid-cols-3 gap-space-md">
              <div className="flex flex-col rounded-xl bg-surface-container-lowest p-space-lg shadow-sm border border-surface-container">
                <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-secondary-container text-on-secondary-container font-headline-sm text-[18px] font-bold border border-secondary/30 tabular-nums">
                  01
                </div>
                <h3 className="font-headline-sm text-headline-sm text-on-surface mt-space-md">Search Verified Rooms</h3>
                <p className="font-body-md text-body-md text-on-surface-variant mt-space-xs">
                  Every single hostel is in-person inspected. We check shower water pressure, test door deadbolts, measure WiFi speed, and verify clear emergency exits.
                </p>
                <div className="mt-space-md inline-flex items-center gap-1.5 rounded-lg border border-secondary/25 bg-secondary-container/20 px-3 py-1.5 font-label-md text-[12px] font-semibold text-secondary w-fit">
                  <AppIcon name="checklist" className="text-[14px]" />
                  Full Room &amp; Facility Check
                </div>
              </div>

              <div className="flex flex-col rounded-xl bg-surface-container-lowest p-space-lg shadow-sm border border-surface-container">
                <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-surface-container-highest text-on-surface font-headline-sm text-[18px] font-bold border border-outline-variant/60 tabular-nums">
                  02
                </div>
                <h3 className="font-headline-sm text-headline-sm text-on-surface mt-space-md">Tour with a Campus Agent</h3>
                <p className="font-body-md text-body-md text-on-surface-variant mt-space-xs">
                  Meet a certified campus agent at the campus gate. They guide you safely through the neighborhood, show you the actual vacant room, and give candid peer advice.
                </p>
                <div className="mt-space-md inline-flex items-center gap-1.5 rounded-lg border border-outline-variant/60 bg-surface-container-low px-3 py-1.5 font-label-md text-[12px] font-semibold text-on-surface w-fit">
                  <AppIcon name="directions_walk" className="text-[14px]" />
                  Zero-Pressure Guided Tours
                </div>
              </div>

              <div className="flex flex-col rounded-xl bg-surface-container-lowest p-space-lg shadow-sm border border-surface-container">
                <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-tertiary-fixed text-on-tertiary-fixed font-headline-sm text-[18px] font-bold border border-on-tertiary-fixed/30 tabular-nums">
                  03
                </div>
                <h3 className="font-headline-sm text-headline-sm text-on-surface mt-space-md">Lock Bed with Escrow</h3>
                <p className="font-body-md text-body-md text-on-surface-variant mt-space-xs">
                  Pay your holding deposit securely via MTN MoMo, Telecel Cash, or local bank transfer into verified escrow. Funds remain frozen until physical key handoff.
                </p>
                <div className="mt-space-md inline-flex items-center gap-1.5 rounded-lg border border-secondary/25 bg-secondary-container/20 px-3 py-1.5 font-label-md text-[12px] font-semibold text-secondary w-fit">
                  <AppIcon name="lock" className="text-[14px]" />
                  100% Money-Back Guarantee
                </div>
              </div>
            </div>

            {/* Trust Assurance Box */}
            <div className="mt-space-lg flex flex-col sm:flex-row items-center justify-between gap-space-md rounded-xl bg-primary-container p-space-md text-on-primary">
              <div className="flex items-center gap-space-sm">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-secondary/40 bg-secondary text-on-secondary shadow-sm">
                  <AppIcon name="shield" className="text-[20px]" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-headline-sm text-[15px] font-bold text-on-primary">
                      Escrow Protection Guarantee
                    </h4>
                    <span className="rounded-full bg-secondary/30 px-2 py-0.5 font-label-md text-[10px] font-semibold text-secondary-container border border-secondary/40">
                      Active Escrow
                    </span>
                  </div>
                  <p className="font-body-sm text-[13px] text-on-primary-container mt-0.5">
                    If your assigned room does not match verified specs, you get immediate alternate placement or a full refund within 2 hours.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPolicyModal("refund")}
                className="shrink-0 rounded-lg border border-outline-variant/40 bg-surface-container-lowest px-4 py-2 font-label-md text-[13px] font-semibold text-on-surface hover:bg-surface transition-colors shadow-sm cursor-pointer"
              >
                Read Refund Guarantee
              </button>
            </div>
          </div>
        </section>

        {/* 📚 STUDENT SOCIAL PROOF */}
        <section className="w-full bg-surface-container-low/70 py-space-xl">
          <div className="mx-auto max-w-[1440px] px-margin space-y-space-lg">
            <div className="text-center max-w-xl mx-auto space-y-1">
              <span className="font-label-mono text-label-mono uppercase text-secondary font-bold">Real Student Experiences</span>
              <h2 className="font-headline-lg text-headline-lg text-on-surface">Moving to campus with zero panic</h2>
              <p className="font-body-md text-body-md text-on-surface-variant">
                How our campus agents and verified listings turned Level 100 hostel hunting into a stress-free check-in.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md">
              <div className="flex flex-col justify-between rounded-xl bg-surface-container-lowest p-space-md shadow-sm border border-surface-container">
                <div className="space-y-space-xs">
                  <div className="flex items-center gap-1 text-on-tertiary-container">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <AppIcon key={s} name="star" className="text-[16px]" />
                    ))}
                  </div>
                  <p className="font-body-md text-body-md text-on-surface italic">
                    &quot;Last year my cousin sent a deposit directly to a random phone number and the hostel didn&apos;t even exist. Using CampusNest, my money was safely in escrow until Agent Kofi literally handed me the room key at Evandy.&quot;
                  </p>
                </div>
                <div className="mt-space-md flex items-center gap-space-sm pt-space-xs border-t border-surface-container">
                  <div className="h-9 w-9 rounded-full bg-surface-container-highest flex items-center justify-center font-label-md text-label-md font-bold text-on-surface">
                    AB
                  </div>
                  <div>
                    <h4 className="font-label-md text-label-md font-bold text-on-surface">Abena Boateng</h4>
                    <p className="font-body-sm text-[12px] text-on-surface-variant">UPSA Accounting • Level 200 Resident at Evandy</p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-xl bg-surface-container-lowest p-space-md shadow-sm border border-surface-container">
                <div className="space-y-space-xs">
                  <div className="flex items-center gap-1 text-on-tertiary-container">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <AppIcon key={s} name="star" className="text-[16px]" />
                    ))}
                  </div>
                  <p className="font-body-md text-body-md text-on-surface italic">
                    &quot;The walking time filters are extraordinarily precise. It says 6 minutes to the lecture halls and it really is a 6-minute walk. Plus, knowing backup power is 100% verified saved my mid-semester coding assignments.&quot;
                  </p>
                </div>
                <div className="mt-space-md flex items-center gap-space-sm pt-space-xs border-t border-surface-container">
                  <div className="h-9 w-9 rounded-full bg-secondary-container flex items-center justify-center font-label-md text-label-md font-bold text-on-secondary-container">
                    KO
                  </div>
                  <div>
                    <h4 className="font-label-md text-label-md font-bold text-on-surface">Kwaku Ofori</h4>
                    <p className="font-body-sm text-[12px] text-on-surface-variant">BSc Information Technology • Resident at Premier</p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-xl bg-surface-container-lowest p-space-md shadow-sm border border-surface-container">
                <div className="space-y-space-xs">
                  <div className="flex items-center gap-1 text-on-tertiary-container">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <AppIcon key={s} name="star" className="text-[16px]" />
                    ))}
                  </div>
                  <p className="font-body-md text-body-md text-on-surface italic">
                    &quot;Being able to compare 3 rooms side by side for water billing and curfew rules meant my parents and I could agree on a place in 10 minutes from Kumasi before I traveled down to Accra.&quot;
                  </p>
                </div>
                <div className="mt-space-md flex items-center gap-space-sm pt-space-xs border-t border-surface-container">
                  <div className="h-9 w-9 rounded-full bg-tertiary-fixed flex items-center justify-center font-label-md text-label-md font-bold text-on-tertiary-fixed">
                    EM
                  </div>
                  <div>
                    <h4 className="font-label-md text-label-md font-bold text-on-surface">Efua Mensah</h4>
                    <p className="font-body-sm text-[12px] text-on-surface-variant">UPSA Business Administration • Masada Hostel</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

      </main>

      {/* 📊 LIVE COMPARE DRAWER (OVERLAY) */}
      {showCompareDrawer && (
        <div className="fixed bottom-0 left-0 right-0 z-50 bg-white border-t-2 border-secondary shadow-2xl p-4 max-h-[80vh] overflow-y-auto">
          <div className="max-w-6xl mx-auto">
            <div className="flex items-center justify-between pb-3 border-b border-surface-container mb-4">
              <div className="flex items-center gap-2">
                <AppIcon name="balance" className="text-secondary" />
                <h3 className="font-headline-sm text-on-surface font-bold">
                  Side-by-Side Hostel Comparison ({comparedRooms.length} Selected)
                </h3>
              </div>
              <button
                onClick={() => setShowCompareDrawer(false)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 bg-slate-100 px-3 py-1.5 rounded-lg"
              >
                ✕ Close Drawer
              </button>
            </div>

            {comparedRooms.length === 0 ? (
              <p className="text-sm text-on-surface-variant py-4 text-center">
                No hostels selected. Check the &quot;Compare&quot; box on any listing to view differences.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                {comparedRooms.map((room) => (
                  <div key={room.id} className="p-3 bg-surface-container-low rounded-xl border border-surface-container">
                    <div className="flex justify-between items-start mb-2">
                      <h4 className="font-bold text-sm text-on-surface">{room.hostel.name}</h4>
                      <button
                        onClick={() => toggleCompare(room.id)}
                        className="text-xs text-error font-bold"
                      >
                        ✕
                      </button>
                    </div>
                    <p className="text-xs font-bold text-secondary">{formatGHS(room.price)} / {room.pricePeriod}</p>
                    <p className="text-[11px] text-on-surface-variant mt-1">{room.roomType}</p>
                    <div className="mt-2 text-[10px] space-y-1 text-slate-600">
                      <div>📍 {room.hostel.addressDescription}</div>
                      <div>🛡️ Status: Verified</div>
                      <div>⚡ Amenities: {room.amenities.slice(0, 3).join(", ")}</div>
                    </div>
                    <Link
                      href={`/rooms/${room.id}`}
                      className="mt-3 flex items-center justify-center gap-1 w-full py-1.5 bg-secondary text-white rounded-lg text-xs font-bold hover:bg-on-secondary-container transition-colors shadow-sm"
                    >
                      <span>See Room Details</span>
                      <AppIcon name="arrow_forward" className="text-[14px]" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 🦶 COMPREHENSIVE FOOTER */}
      <footer className="w-full bg-surface-container-lowest shadow-[0_1px_8px_rgba(0,0,0,0.04)] border-t border-surface-container">
        <div className="max-w-[1440px] mx-auto px-margin py-space-xl">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-space-xl pb-space-xl">
            <div className="lg:col-span-2 space-y-space-md">
              <div className="flex items-center gap-space-sm">
                <CampusNestIcon className="h-8 w-8" />
                <span className="font-headline-sm text-headline-sm text-on-surface tracking-tight font-extrabold">
                  Campus<span className="text-secondary">Nest</span>
                </span>
              </div>
              <p className="font-body-sm text-body-sm text-on-surface-variant max-w-sm">
                The verified student hostel marketplace. Protecting students from rental scams through in-person hostel checks, safe MoMo holding, and verified campus agents.
              </p>
              <div className="flex items-center gap-space-md pt-space-xs">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-secondary/25 bg-secondary-container/30 text-on-secondary-container font-label-md text-[12px] font-semibold">
                  <AppIcon name="gpp_good" className="text-[14px]" />
                  Verified Student Escrow Platform
                </div>
              </div>
            </div>

            <div>
              <h4 className="font-label-lg text-label-lg text-on-surface uppercase tracking-wider mb-space-md font-bold">
                Portals &amp; Workspaces
              </h4>
              <ul className="space-y-space-xs font-body-sm text-body-sm text-on-surface-variant">
                <li>
                  <Link className="hover:text-secondary font-medium transition-colors flex items-center gap-1.5" href="/">
                    <AppIcon name="school" className="text-[15px] text-secondary" />
                    <span>Student Discovery</span>
                  </Link>
                </li>
                <li>
                  <Link className="hover:text-secondary font-medium transition-colors flex items-center gap-1.5" href="/dashboard">
                    <AppIcon name="support_agent" className="text-[15px] text-secondary" />
                    <span>Campus Agent Portal</span>
                  </Link>
                </li>
                <li>
                  <Link className="hover:text-secondary font-medium transition-colors flex items-center gap-1.5" href="/login">
                    <AppIcon name="key" className="text-[15px] text-secondary" />
                    <span>Sign In / Auth</span>
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-label-lg text-label-lg text-on-surface uppercase tracking-wider mb-space-md font-bold">
                Campus Hubs
              </h4>
              <ul className="space-y-space-xs font-body-sm text-body-sm text-on-surface-variant">
                <li><Link className="hover:text-secondary transition-colors" href="/?campus=upsa">UPSA (Accra / Legon East)</Link></li>
                <li><Link className="hover:text-secondary transition-colors" href="/?campus=ug">University of Ghana (Legon)</Link></li>
                <li><Link className="hover:text-secondary transition-colors" href="/?campus=knust">KNUST (Kumasi)</Link></li>
                <li><a className="hover:text-secondary transition-colors" href="#how-escrow-works">Escrow Protection Guide</a></li>
                <li><a className="hover:text-secondary transition-colors" href="#top">Back to Top ↑</a></li>
              </ul>
            </div>

            <div>
              <h4 className="font-label-lg text-label-lg text-on-surface uppercase tracking-wider mb-space-md font-bold">
                CampusNest Support
              </h4>
              <div className="space-y-space-sm">
                <div className="p-space-sm rounded-lg bg-surface-container-low">
                  <div className="font-label-mono text-label-mono uppercase text-error font-semibold flex items-center gap-space-xs">
                    <AppIcon name="support_agent" className="text-[14px]" />
                    Student support
                  </div>
                  <div className="font-headline-sm text-headline-sm text-on-surface tracking-tight mt-1 font-extrabold">
                    <a href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="hover:underline">
                      WhatsApp {SUPPORT_WHATSAPP_DISPLAY}
                    </a>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
                    <a href={`mailto:${SUPPORT_EMAIL}`} className="hover:underline break-all">{SUPPORT_EMAIL}</a>
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-space-lg flex flex-col sm:flex-row items-center justify-between gap-space-md font-body-sm text-body-sm text-on-surface-variant border-t border-surface-container">
            <p>© 2026 CampusNest Technologies. Academic Housing Standards & Trust Network.</p>
            <div className="flex items-center gap-space-lg">
              <button type="button" onClick={() => setPolicyModal("terms")} className="hover:text-on-surface transition-colors cursor-pointer">Safety &amp; Refund Terms</button>
              <button type="button" onClick={() => setPolicyModal("privacy")} className="hover:text-on-surface transition-colors cursor-pointer">Privacy Policy</button>
              <button type="button" onClick={() => setPolicyModal("refund")} className="hover:text-on-surface transition-colors cursor-pointer">Refund Guarantee</button>
            </div>
          </div>
        </div>
      </footer>

      {/* 📜 POLICY / REFUND GUARANTEE MODAL */}
      {policyModal && (
        <div className="fixed inset-0 z-50 bg-primary-container/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-2xl max-w-md w-full p-6 shadow-2xl border border-surface-container space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-headline-sm text-base font-bold text-on-surface">
                {policyModal === "terms"
                  ? "Safety & Refund Terms"
                  : policyModal === "privacy"
                  ? "Student Privacy Policy"
                  : "CampusNest Refund Guarantee"}
              </h3>
              <button
                type="button"
                onClick={() => setPolicyModal(null)}
                className="w-7 h-7 rounded-full bg-surface-container flex items-center justify-center text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="text-xs text-on-surface-variant leading-relaxed space-y-2">
              {policyModal === "refund" && (
                <>
                  <p>
                    Every MTN MoMo, Telecel Cash, or AT Money payment on CampusNest is held safely until you arrive at the hostel, inspect the room in person, and collect your key from the Porter.
                  </p>
                  <p>
                    If the room does not match the verified photos, utilities, or price shown on CampusNest, you receive an immediate room swap or a 100% MoMo refund.
                  </p>
                </>
              )}
              {policyModal === "terms" && (
                <>
                  <p>
                    Hostels listed on CampusNest are visited and checked in person by campus agents before appearing in student search.
                  </p>
                  <p>
                    Never send cash or MoMo directly to an unverified number outside CampusNest before inspecting the room and confirming with the Porter&apos;s Lodge.
                  </p>
                </>
              )}
              {policyModal === "privacy" && (
                <>
                  <p>
                    Your phone number is used strictly for SMS verification, your Hostel Check-In Pass, and coordinating your walkthrough with your assigned Campus Agent or Hostel Porter.
                  </p>
                  <p>
                    We never sell or share student contact details with third-party marketers.
                  </p>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setPolicyModal(null)}
              className="w-full py-2.5 rounded-xl bg-secondary text-white text-xs font-bold cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}

      {/* 🔔 TOAST */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-primary-container text-on-primary px-4 py-3 rounded-xl shadow-lg text-xs font-medium">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
