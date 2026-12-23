"use client";

import { Suspense, useEffect, useRef, useState, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CampusNestIcon } from "@/components/Logo";
import { formatGHS, formatRelativeTime } from "@/lib/utils";
import { getCachedRooms, saveCachedRooms } from "@/lib/offline-cache";
import { AppIcon } from "@/components/AppIcon";
import { Modal } from "@/components/Modal";
import { PublicTopBar } from "@/components/PublicTopBar";
import { CustomSelect, SelectOption } from "@/components/CustomSelect";
import { HostelDiscoveryFilters } from "@/components/HostelDiscoveryFilters";
import {
  DISCOVERY_AMENITIES,
  DISCOVERY_AREAS,
  DISCOVERY_ROOM_TYPES,
  DiscoveryFilters,
  EMPTY_DISCOVERY_FILTERS,
  METERS_PER_WALK_MINUTE,
  upsaDistanceMeters,
} from "@/lib/hostel-discovery";
import { SUPPORT_EMAIL, SUPPORT_PHONE_E164, SUPPORT_WHATSAPP_DISPLAY, SUPPORT_WHATSAPP_URL } from "@/lib/support-contact";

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

function parseFiltersFromSearchParams(params: URLSearchParams | Readonly<URLSearchParams>): DiscoveryFilters {
  return {
    area: params.get("area") || "",
    walkMinutes: params.get("walkMinutes") || "",
    minPrice: params.get("minPrice") || "",
    maxPrice: params.get("maxPrice") || "",
    roomTypes: params.getAll("roomType"),
    amenities: params.getAll("amenity"),
  };
}

function parseSortFromSearchParams(params: URLSearchParams | Readonly<URLSearchParams>): string {
  const nextSort = params.get("sort");
  return nextSort && SORT_OPTIONS.some((opt) => opt.value === nextSort) ? nextSort : "featured";
}

export default function StudentHomeDiscovery() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface flex items-center justify-center">
          <div className="text-center space-y-2">
            <AppIcon name="progress_activity" className="text-3xl text-secondary animate-spin" />
            <p className="font-label-mono text-xs text-on-surface-variant uppercase tracking-wider">
              Loading rooms…
            </p>
          </div>
        </div>
      }
    >
      <StudentHomeDiscoveryContent />
    </Suspense>
  );
}

function StudentHomeDiscoveryContent() {
  const searchParams = useSearchParams();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [filters, setFilters] = useState<DiscoveryFilters>(() =>
    parseFiltersFromSearchParams(searchParams)
  );
  const [loadError, setLoadError] = useState(false);
  const [showingCached, setShowingCached] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [sortBy, setSortBy] = useState(() => parseSortFromSearchParams(searchParams));

  // Compare Drawer & UI Modals state
  const [comparedRoomIds, setComparedRoomIds] = useState<string[]>([]);
  const [comparedRoomMap, setComparedRoomMap] = useState<Record<string, Room>>({});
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

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ vicinity: "UPSA", sort: sortBy, limit: "24" });
    if (filters.area) params.set("area", filters.area);
    if (filters.walkMinutes) params.set("walkMinutes", filters.walkMinutes);
    if (filters.minPrice) params.set("minPrice", filters.minPrice);
    if (filters.maxPrice) params.set("maxPrice", filters.maxPrice);
    filters.roomTypes.forEach((value) => params.append("roomType", value));
    filters.amenities.forEach((value) => params.append("amenity", value));
    return params.toString();
  }, [filters, sortBy]);
  const hasActiveFilters = Boolean(filters.area || filters.walkMinutes || filters.minPrice ||
    filters.maxPrice || filters.roomTypes.length || filters.amenities.length);

  useEffect(() => {
    const urlParams = new URLSearchParams();
    if (sortBy !== "featured") urlParams.set("sort", sortBy);
    if (filters.area) urlParams.set("area", filters.area);
    if (filters.walkMinutes) urlParams.set("walkMinutes", filters.walkMinutes);
    if (filters.minPrice) urlParams.set("minPrice", filters.minPrice);
    if (filters.maxPrice) urlParams.set("maxPrice", filters.maxPrice);
    filters.roomTypes.forEach((value) => urlParams.append("roomType", value));
    filters.amenities.forEach((value) => urlParams.append("amenity", value));
    const qs = urlParams.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", nextUrl);
  }, [filters, sortBy]);

  useEffect(() => {
    const controller = new AbortController();
    async function fetchRooms() {
      setLoading(true);
      setLoadError(false);
      setShowingCached(false);
      try {
        const res = await fetch("/api/rooms?" + queryString + "&page=1", { signal: controller.signal });
        if (!res.ok) throw new Error("Could not load rooms");
        const data = await res.json();
        if (!controller.signal.aborted) {
          setRooms(data.rooms);
          setPage(1);
          setHasMore(Boolean(data.hasMore));
          setTotalCount(data.totalCount ?? data.rooms.length);
          void saveCachedRooms(data.rooms);
        }
      } catch {
        if (!controller.signal.aborted) {
          const cached = await getCachedRooms<Room>();
          if (!controller.signal.aborted && cached && cached.length > 0) {
            setRooms(cached);
            setHasMore(false);
            setTotalCount(cached.length);
            setShowingCached(true);
          } else if (!controller.signal.aborted) {
            setRooms([]);
            setHasMore(false);
            setTotalCount(0);
            setLoadError(true);
          }
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void fetchRooms();
    return () => controller.abort();
  }, [queryString, retryNonce]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const res = await fetch("/api/rooms?" + queryString + "&page=" + nextPage);
      if (!res.ok) throw new Error("Could not load more rooms");
      const data = await res.json();
      setRooms((previous) => {
        const seen = new Set(previous.map((room) => room.id));
        return [...previous, ...data.rooms.filter((room: Room) => !seen.has(room.id))];
      });
      setPage(nextPage);
      setHasMore(Boolean(data.hasMore));
      setTotalCount(data.totalCount);
    } catch {
      showToast("Could not load more rooms. Please try again.");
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
      const match = rooms.find((r) => r.id === roomId);
      if (match) {
        setComparedRoomMap((map) => ({ ...map, [roomId]: match }));
      }
      return [...prev, roomId];
    });
  };

  const filteredRooms = rooms;
  // Compared Room Objects (persisted across filter changes)
  const comparedRooms = useMemo(() => {
    return comparedRoomIds
      .map((id) => rooms.find((r) => r.id === id) ?? comparedRoomMap[id])
      .filter((r): r is Room => Boolean(r));
  }, [rooms, comparedRoomIds, comparedRoomMap]);

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
    if (filters.area) {
      const areaLabel = DISCOVERY_AREAS.find((a) => a.value === filters.area)?.label || filters.area;
      chips.push({
        key: `area-${filters.area}`,
        label: areaLabel,
        onRemove: () => setFilters((prev) => ({ ...prev, area: "" })),
      });
    }
    if (filters.walkMinutes) {
      chips.push({
        key: `walk-${filters.walkMinutes}`,
        label: `Up to ${filters.walkMinutes} min walk`,
        onRemove: () => setFilters((prev) => ({ ...prev, walkMinutes: "" })),
      });
    }
    if (filters.minPrice) {
      chips.push({
        key: `min-${filters.minPrice}`,
        label: `Min ${formatGHS(Number(filters.minPrice))}`,
        onRemove: () => setFilters((prev) => ({ ...prev, minPrice: "" })),
      });
    }
    if (filters.maxPrice) {
      chips.push({
        key: `max-${filters.maxPrice}`,
        label: `Max ${formatGHS(Number(filters.maxPrice))}`,
        onRemove: () => setFilters((prev) => ({ ...prev, maxPrice: "" })),
      });
    }
    filters.roomTypes.forEach((value) => {
      const label = DISCOVERY_ROOM_TYPES.find((r) => r.value === value)?.label || value;
      chips.push({
        key: `type-${value}`,
        label,
        onRemove: () =>
          setFilters((prev) => ({
            ...prev,
            roomTypes: prev.roomTypes.filter((item) => item !== value),
          })),
      });
    });
    filters.amenities.forEach((value) => {
      const label = DISCOVERY_AMENITIES.find((a) => a.value === value)?.label || value;
      chips.push({
        key: `amenity-${value}`,
        label,
        onRemove: () =>
          setFilters((prev) => ({
            ...prev,
            amenities: prev.amenities.filter((item) => item !== value),
          })),
      });
    });
    return chips;
  }, [filters]);

  return (
    <div className="bg-surface font-body-md text-on-surface antialiased min-h-screen flex flex-col selection:bg-secondary-container">
      {/* 🧭 FIXED DARK-GLASS EDITORIAL HEADER WITH SLIDING PILL TABS */}
      <PublicTopBar
        activeTab={activeNavTab}
        onSelectSection={handleSelectSection}
        compareAction={{
          count: comparedRoomIds.length,
          onClick: () => setShowCompareDrawer((prev) => !prev),
        }}
      />

      {/* 🚀 MAIN CONTENT */}
      <main id="main-content" className="cn-home w-full pt-[75px] bg-surface flex-1">
        {/* EDITORIAL HERO + DARK-GLASS DISCOVERY DOCK (SANDWICH LAYOUT) */}
        <section className="cn-home-hero relative isolate bg-slate-950">
          <img
            src="/images/hostels/campus-hero-bedroom.webp"
            alt=""
            width={1600}
            height={900}
            fetchPriority="high"
            className="cn-home-hero-photo absolute inset-0 -z-20 h-full w-full object-cover"
          />
          <div className="cn-home-shade absolute inset-0 -z-10" />
          <div className="cn-home-intro mx-auto max-w-[1440px] px-margin pb-14 pt-10 text-white sm:pb-16 sm:pt-14">
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-amber-300">CampusNest · UPSA</p>
            <h1 className="max-w-2xl font-editorial-serif text-4xl font-bold leading-tight sm:text-5xl">Find your campus home here</h1>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-200 sm:text-base">Discover verified hostels near UPSA that fit your budget and preferred location around campus.</p>
          </div>
        <div className="cn-home-discovery relative z-10 mx-auto max-w-[1440px] px-margin">
            <HostelDiscoveryFilters
              key={JSON.stringify(filters)}
              value={filters}
              onApply={(next) => {
                setFilters(next);
                document.getElementById("verified-listings")?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            />
        </div>
        </section>
        <section id="verified-listings" className="cn-listings w-full py-space-xl scroll-mt-20">
          <div className="mx-auto max-w-[1440px] px-margin space-y-space-lg">
            <div className="cn-listings-heading flex flex-col sm:flex-row sm:items-end justify-between gap-space-sm border-b border-surface-container pb-4">
              <div>
                <div className="flex items-center gap-space-xs font-label-md text-[12px] text-secondary font-semibold">
                  <span className="h-2 w-2 rounded-full bg-secondary" /> Room listings
                </div>
                <h2 className="font-headline-lg text-headline-lg text-on-surface mt-1">
                  Student rooms near UPSA
                </h2>
                <p className="font-body-md text-body-md text-on-surface-variant">
                  Compare available rooms by location, price and amenities.
                </p>
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                <span className="font-label-md text-[13px] text-secondary font-semibold tabular-nums">
                  {totalCount} verified rooms available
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

            {/* Active Filter Chips & Offline Cached Notice */}
            {showingCached && (
              <div
                role="status"
                aria-live="polite"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-2.5 text-xs text-amber-950"
              >
                <span>Showing saved listings from your last visit because the server couldn&apos;t be reached.</span>
                <button
                  type="button"
                  onClick={() => setRetryNonce((n) => n + 1)}
                  className="font-bold underline cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {activeFilterChips.length > 0 && (
              <div className="flex flex-wrap items-center gap-2" aria-label="Active filters">
                {activeFilterChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={chip.onRemove}
                    className="inline-flex items-center gap-1.5 rounded-full border border-secondary/30 bg-secondary-container/25 px-3 py-1 text-xs font-semibold text-on-surface hover:bg-secondary-container/45 transition-colors cursor-pointer"
                    aria-label={`Remove filter ${chip.label}`}
                  >
                    <span>{chip.label}</span>
                    <span aria-hidden="true">✕</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setFilters(EMPTY_DISCOVERY_FILTERS)}
                  className="text-xs font-semibold text-secondary underline underline-offset-4 px-1 cursor-pointer"
                >
                  Clear all
                </button>
              </div>
            )}

            {/* Room Cards Grid */}
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-space-md">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-96 rounded-xl bg-surface-container-low animate-pulse" />
                ))}
              </div>
            ) : loadError ? (
              <div role="alert" className="rounded-2xl bg-surface-container-low p-8 text-center">
                <p>We couldn’t load rooms right now.</p>
                <button
                  type="button"
                  onClick={() => setRetryNonce((n) => n + 1)}
                  className="mt-3 font-semibold text-secondary underline cursor-pointer"
                >
                  Try again
                </button>
              </div>
            ) : filteredRooms.length === 0 ? (
              <div className="rounded-2xl bg-surface-container-low p-8 text-center">
                <AppIcon name="hotel" className="mb-2 text-4xl text-on-surface-variant" />
                <h3 className="font-headline-sm text-on-surface">{hasActiveFilters ? "No rooms match these filters" : "No verified rooms listed yet"}</h3>
                <p className="mt-1 text-sm text-on-surface-variant">{hasActiveFilters ? "Try a different area, budget or distance." : "Check back as properties are added near UPSA."}</p>
                {hasActiveFilters && <a href="#hostel-search" className="mt-4 inline-block font-semibold text-secondary underline">Edit filters</a>}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-space-md">
                {filteredRooms.map((room) => {
                  const isCompared = comparedRoomIds.includes(room.id);
                  const photo =
                    room.photos[0] ||
                    room.hostel.coverImage ||
                    "/images/hostels/photo-1555854877-bab0e564b8d5.jpg";

                  const distance = upsaDistanceMeters(room.hostel.latitude, room.hostel.longitude);
                  const proximity = { label: distance === null ? "Distance unavailable" :
                    "Est. " + Math.max(1, Math.ceil(distance / METERS_PER_WALK_MINUTE)) + " min to UPSA" };
                  const updatedAgo = formatRelativeTime(room.lastUpdatedAt);
                  const shownPrice = room.price;
                  const shownPeriod = room.pricePeriod;
                  const topAmenitiesSummary =
                    room.amenities.slice(0, 2).join(" • ") || "Verified unit";

                  const agentPhone = room.agent?.phone || SUPPORT_PHONE_E164;
                  const cleanPhone = agentPhone.replace(/\D/g, "");
                  const whatsappMsg = encodeURIComponent(
                    `Hi, I saw ${room.hostel.name} (${room.roomType} for ${formatGHS(shownPrice)}) on CampusNest. I want to schedule a physical walkthrough.`
                  );

                  return (
                    <article
                      key={room.id}
                      className="cn-listing-card group flex flex-col rounded-xl bg-surface-container-lowest p-space-md shadow-md transition-shadow hover:shadow-xl border border-surface-container"
                    >
                      {/* Photo Container */}
                      <div className="relative h-48 w-full overflow-hidden rounded-lg bg-surface-container">
                        <Link href={`/rooms/${room.id}`} className="block h-full w-full">
                          <img
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            src={photo}
                            alt={room.hostel.name}
                            width={640}
                            height={384}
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
                        Verified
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
                              aria-label={`Compare ${room.hostel.name}`}
                              className="accent-secondary"
                            />
                            Compare
                          </label>
                        </div>
                      </div>

                      {/* Content Body */}
                      <div className="cn-card-body mt-space-sm flex flex-col flex-1 justify-between gap-space-sm">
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
                          <p className="mt-1 text-xs text-on-surface-variant">Updated {updatedAgo}</p>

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
        <section id="how-escrow-works" className="cn-how scroll-mt-20 border-y border-surface-container bg-surface-container-low py-10">
          <div className="mx-auto max-w-[1440px] px-margin">
            <h2 className="font-headline-lg text-on-surface">How CampusNest works</h2>
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {[
                ["01", "Explore rooms", "Choose an area and budget, then compare available rooms near UPSA."],
                ["02", "Review the details", "Check the photos, amenities and inspection information for each room."],
                ["03", "Plan a visit", "Contact the listed agent to confirm availability and arrange a walkthrough."],
              ].map(([number, title, description]) => (
                <div key={number} className="rounded-xl border border-surface-container bg-surface-container-lowest p-5">
                  <span className="text-sm font-bold text-secondary">{number}</span>
                  <h3 className="mt-2 font-headline-sm text-on-surface">{title}</h3>
                  <p className="mt-1 text-sm text-on-surface-variant">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* 📊 LIVE COMPARE DRAWER (OVERLAY) */}
      <Modal
        open={showCompareDrawer}
        onClose={() => setShowCompareDrawer(false)}
        ariaLabel="Side-by-side hostel comparison"
        backdropClassName="fixed inset-0 z-50 bg-primary-container/35 backdrop-blur-[1px] flex items-end justify-center overscroll-contain"
        containerClassName="w-full bg-white border-t-2 border-secondary shadow-2xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))] max-h-[80dvh] overflow-y-auto overscroll-contain"
      >
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between pb-3 border-b border-surface-container mb-4">
            <div className="flex items-center gap-2">
              <AppIcon name="balance" className="text-secondary" />
              <h3 className="font-headline-sm text-on-surface font-bold">
                Side-by-Side Hostel Comparison ({comparedRooms.length} Selected)
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowCompareDrawer(false)}
              className="text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 px-3 py-1.5 rounded-lg cursor-pointer"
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
                  <div className="flex justify-between items-start gap-2 mb-2">
                    <h4 className="font-bold text-sm text-on-surface">{room.hostel.name}</h4>
                    <button
                      type="button"
                      onClick={() => toggleCompare(room.id)}
                      aria-label={`Remove ${room.hostel.name} from comparison`}
                      className="text-xs text-error font-bold cursor-pointer shrink-0"
                    >
                      ✕
                    </button>
                  </div>
                  <p className="text-xs font-bold text-secondary">{formatGHS(room.price)} / {room.pricePeriod}</p>
                  <p className="text-[11px] text-on-surface-variant mt-1">{room.roomType}</p>
                  <div className="mt-2 text-[11px] space-y-1 text-slate-600">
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
      </Modal>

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
                Explore student rooms near UPSA and contact CampusNest for help.
              </p>
              <div className="flex items-center gap-space-md pt-space-xs">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-secondary/25 bg-secondary-container/30 text-on-secondary-container font-label-md text-[12px] font-semibold">
                  <AppIcon name="gpp_good" className="text-[14px]" />
                  Student hostel discovery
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
              <button type="button" onClick={() => setPolicyModal("refund")} className="hover:text-on-surface transition-colors cursor-pointer">Refund Requests</button>
            </div>
          </div>
        </div>
      </footer>

      {/* 📜 POLICY / REFUND GUARANTEE MODAL */}
      <Modal
        open={Boolean(policyModal)}
        onClose={() => setPolicyModal(null)}
        ariaLabel={
          policyModal === "terms"
            ? "Safety and Refund Terms"
            : policyModal === "privacy"
            ? "Student Privacy Policy"
            : "Refund Requests"
        }
        containerClassName="bg-surface-container-lowest rounded-2xl max-w-md w-full p-6 shadow-2xl border border-surface-container space-y-4 max-h-[90dvh] overflow-y-auto overscroll-contain"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-headline-sm text-base font-bold text-on-surface">
            {policyModal === "terms"
              ? "Safety & Refund Terms"
              : policyModal === "privacy"
              ? "Student Privacy Policy"
              : "Refund Requests"}
          </h3>
          <button
            type="button"
            onClick={() => setPolicyModal(null)}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-xs font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
        <div className="text-xs text-on-surface-variant leading-relaxed space-y-2">
          {policyModal === "refund" && (
            <>
              <p>
                If you have a question about a payment or want to request a refund, contact CampusNest support with your booking reference.
              </p>
              <p>
                Support can review your request and explain the applicable next steps.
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
      </Modal>

      {/* 🔔 TOAST */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 bg-primary-container text-on-primary px-4 py-3 rounded-xl shadow-lg text-xs font-medium"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
