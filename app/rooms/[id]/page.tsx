"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { formatCampusProximity, formatGHS, formatRelativeTime } from "@/lib/utils";
import { getCachedRoomDetail, saveCachedRoomDetail } from "@/lib/offline-cache";
import { AppIcon } from "@/components/AppIcon";
import { Modal } from "@/components/Modal";
import { SUPPORT_PHONE_E164 } from "@/lib/support-contact";
import { METERS_PER_WALK_MINUTE, upsaDistanceMeters } from "@/lib/hostel-discovery";

interface SiblingRoom {
  id: string;
  roomType: string;
  price: number;
  pricePeriod: string;
  capacity: number;
  availableBeds?: number;
  genderPreference?: string;
  amenities?: string[];
  photos?: string[];
  videos?: string[];
  inspectedEcgMeter?: boolean;
  inspectedWaterFlow?: boolean;
  inspectedSecurity?: boolean;
  inspectionNotes?: string | null;
  inspectedAt?: string | null;
  lastUpdatedAt?: string;
}

interface Hostel {
  id: string;
  name: string;
  slug: string;
  addressDescription: string;
  campusVicinity: string;
  latitude: number;
  longitude: number;
  coverImage: string | null;
  rooms: SiblingRoom[];
}

interface Agent {
  id: string;
  fullName: string | null;
  phone: string;
}

interface RoomDetail {
  id: string;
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
  inspectedEcgMeter?: boolean;
  inspectedWaterFlow?: boolean;
  inspectedSecurity?: boolean;
  inspectionNotes?: string | null;
  inspectedAt?: string | null;
  lastUpdatedAt: string;
  hostel: Hostel;
  agent: Agent | null;
}

export default function RoomDetailPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-surface-container-lowest">
        <div className="text-center space-y-3">
          <AppIcon name="domain" className="text-4xl text-secondary animate-pulse" />
          <p className="font-label-mono text-xs text-on-surface-variant uppercase tracking-wider">Loading room details…</p>
        </div>
      </div>
    }>
      <RoomDetailContent />
    </Suspense>
  );
}

function RoomDetailContent() {
  const params = useParams();
  const router = useRouter();
  const roomId = params?.id as string;

  const [room, setRoom] = useState<RoomDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);
  const [selectedVideoIndex, setSelectedVideoIndex] = useState(0);
  const [mediaMode, setMediaMode] = useState<"photo" | "video">("photo");
  const [selectedTierRoom, setSelectedTierRoom] = useState<SiblingRoom | null>(null);
  const [showEscrowModal, setShowEscrowModal] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  useEffect(() => {
    async function loadRoom() {
      try {
        const res = await fetch(`/api/rooms/${roomId}`);
        const data = await res.json();
        if (data.room) {
          setRoom(data.room);
          void saveCachedRoomDetail(roomId, data.room);
          setSelectedTierRoom({
            id: data.room.id,
            roomType: data.room.roomType,
            price: data.room.price,
            pricePeriod: data.room.pricePeriod,
            capacity: data.room.capacity,
            availableBeds: data.room.availableBeds,
            genderPreference: data.room.genderPreference,
            amenities: data.room.amenities,
            photos: data.room.photos,
            videos: data.room.videos,
            inspectedEcgMeter: data.room.inspectedEcgMeter,
            inspectedWaterFlow: data.room.inspectedWaterFlow,
            inspectedSecurity: data.room.inspectedSecurity,
            inspectionNotes: data.room.inspectionNotes,
            inspectedAt: data.room.inspectedAt,
            lastUpdatedAt: data.room.lastUpdatedAt,
          });
        }
      } catch (err) {
        console.warn("Trying offline cache for room:", err);
        const cached = await getCachedRoomDetail<RoomDetail>(roomId);
        if (cached) {
          setRoom(cached);
          setSelectedTierRoom({
            id: cached.id,
            roomType: cached.roomType,
            price: cached.price,
            pricePeriod: cached.pricePeriod,
            capacity: cached.capacity,
            availableBeds: cached.availableBeds,
            genderPreference: cached.genderPreference,
            amenities: cached.amenities,
            photos: cached.photos,
            videos: cached.videos,
            inspectedEcgMeter: cached.inspectedEcgMeter,
            inspectedWaterFlow: cached.inspectedWaterFlow,
            inspectedSecurity: cached.inspectedSecurity,
            inspectionNotes: cached.inspectionNotes,
            inspectedAt: cached.inspectedAt,
            lastUpdatedAt: cached.lastUpdatedAt,
          });
        }
      } finally {
        setLoading(false);
      }
    }

    if (roomId) loadRoom();
  }, [roomId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <AppIcon name="progress_activity" className="text-4xl text-secondary animate-spin" />
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-screen bg-surface flex flex-col items-center justify-center p-4">
        <h2 className="font-headline-sm text-lg font-bold text-on-surface">Room Listing Not Found</h2>
        <Link href="/" className="mt-4 px-4 py-2 bg-secondary text-white text-xs font-bold rounded-lg">
          ← Return to Student Search
        </Link>
      </div>
    );
  }

  const activeTierId = selectedTierRoom?.id || room.id;
  const currentPrice = selectedTierRoom?.price ?? room.price;
  const currentPeriod = selectedTierRoom?.pricePeriod ?? room.pricePeriod;
  const currentType = selectedTierRoom?.roomType ?? room.roomType;
  const activePhotos =
    selectedTierRoom?.photos && selectedTierRoom.photos.length > 0
      ? selectedTierRoom.photos
      : room.photos;
  const galleryPhotos =
    activePhotos && activePhotos.length > 0
      ? activePhotos
      : [
          room.hostel.coverImage ||
            "/images/hostels/photo-1555854877-bab0e564b8d5.jpg",
        ];
  const safePhotoIndex = Math.min(selectedPhotoIndex, galleryPhotos.length - 1);
  const photoUrl = galleryPhotos[safePhotoIndex];
  const galleryVideos = selectedTierRoom?.videos ?? room.videos ?? [];
  const safeVideoIndex =
    galleryVideos.length > 0
      ? Math.min(selectedVideoIndex, galleryVideos.length - 1)
      : 0;
  const videoUrl = galleryVideos[safeVideoIndex];
  const upsaDist = room.hostel.campusVicinity.toUpperCase().includes("UPSA")
    ? upsaDistanceMeters(room.hostel.latitude, room.hostel.longitude)
    : undefined;
  const rawProximity = formatCampusProximity(
    room.hostel.latitude,
    room.hostel.longitude,
    room.hostel.campusVicinity
  );
  const proximity =
    upsaDist === null
      ? { ...rawProximity, label: "Distance unavailable", detailLabel: "Exact walking distance unavailable" }
      : typeof upsaDist === "number"
      ? {
          ...rawProximity,
          distanceMeters: upsaDist,
          walkMinutes: Math.max(1, Math.ceil(upsaDist / METERS_PER_WALK_MINUTE)),
          label: `Est. ${Math.max(1, Math.ceil(upsaDist / METERS_PER_WALK_MINUTE))} min to UPSA`,
        }
      : rawProximity;
  const activeAmenities = selectedTierRoom?.amenities ?? room.amenities;
  const updatedAgo = formatRelativeTime(
    selectedTierRoom?.lastUpdatedAt ?? room.lastUpdatedAt
  );
  const amenitySummary =
    activeAmenities.slice(0, 2).join(" • ") || "Verified student room";
  const ecgChecked = Boolean(selectedTierRoom?.inspectedEcgMeter ?? room.inspectedEcgMeter);
  const waterChecked = Boolean(selectedTierRoom?.inspectedWaterFlow ?? room.inspectedWaterFlow);
  const securityChecked = Boolean(selectedTierRoom?.inspectedSecurity ?? room.inspectedSecurity);
  const inspectionPassCount =
    (ecgChecked ? 1 : 0) + (waterChecked ? 1 : 0) + (securityChecked ? 1 : 0);
  const inspectionNotes =
    selectedTierRoom?.inspectionNotes ?? room.inspectionNotes;

  const agentPhone = room.agent?.phone || SUPPORT_PHONE_E164;
  const cleanPhone = agentPhone.replace(/\D/g, "");
  const whatsappMsg = encodeURIComponent(
    `Hi Agent, I am inspecting ${room.hostel.name} (${currentType} for ${formatGHS(
      currentPrice
    )}) on CampusNest. Can I book a live physical walkthrough today?`
  );

  const logTap = (type: "WHATSAPP" | "CALL") => {
    fetch("/api/analytics/contact-tap", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomId: room.id,
        hostelId: room.hostel.id,
        contactType: type,
      }),
    }).catch(() => {});
  };

  const handleShare = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    }
  };

  return (
    <div className="bg-surface text-on-surface font-body-md antialiased min-h-screen flex flex-col selection:bg-secondary-container">
      {/* 🧭 FIXED TOP APP BAR */}
      <header className="fixed top-0 w-full z-50 bg-surface/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(11,28,48,0.04)] border-b border-surface-container">
        <div className="h-16 px-4 max-w-2xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => router.back()}
              aria-label="Go Back"
              className="w-9 h-9 flex items-center justify-center rounded-xl bg-surface-container-low hover:bg-surface-container text-on-surface active:scale-95 transition-all shrink-0 cursor-pointer"
            >
              <AppIcon name="arrow_back" className="text-[18px]" />
            </button>
            <div className="flex flex-col min-w-0">
              <h1 className="font-headline-sm text-sm font-bold tracking-tight text-on-surface truncate">
                {room.hostel.name}
              </h1>
              <span className="font-label-mono text-[10px] uppercase text-secondary font-semibold">
                ROOM REF #CN-{activeTierId.substring(0, 6).toUpperCase()}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={handleShare}
              title="Share Listing Link"
              className="w-9 h-9 flex items-center justify-center rounded-xl text-on-surface-variant hover:text-on-surface hover:bg-surface-container active:scale-95 transition-all relative cursor-pointer"
            >
              <AppIcon name="share" className="text-[19px]" />
              {copiedShare && (
                <span className="absolute -bottom-7 right-0 bg-primary-container text-on-primary text-[10px] py-0.5 px-2 rounded shadow-md whitespace-nowrap">
                  Link Copied!
                </span>
              )}
            </button>

            <Link
              href="/"
              className="px-3 py-1.5 rounded-xl bg-surface-container text-xs font-bold text-on-surface hover:bg-surface-container-high transition"
            >
              Search
            </Link>
            <Link
              href="/login"
              className="px-3 py-1.5 rounded-xl bg-secondary text-on-secondary text-xs font-bold hover:bg-on-secondary-container transition shadow-sm"
            >
              Sign In
            </Link>
          </div>
        </div>
      </header>

      {/* 🚀 MAIN CONTENT */}
      <main className="cn-flow cn-room flex-1 w-full bg-surface pt-16 pb-28 max-w-2xl mx-auto">
        <div className="flex flex-col w-full gap-4">
          {/* Breadcrumb Navigation */}
          <nav aria-label="Breadcrumb" className="px-4 pt-2.5 flex items-center gap-1.5 text-xs text-on-surface-variant font-medium">
            <Link href="/" className="hover:text-secondary transition-colors flex items-center gap-1">
              <AppIcon name="home" className="text-[15px]" />
              <span>Hostels</span>
            </Link>
            <span className="text-outline-variant">/</span>
            <Link href="/" className="hover:text-secondary transition-colors">
              {room.hostel.campusVicinity}
            </Link>
            <span className="text-outline-variant">/</span>
            <span className="text-on-surface font-semibold truncate max-w-[200px]">
              {room.hostel.name}
            </span>
          </nav>

          {/* 1. Top Visual Showcase with Scout Micro-Badges */}
          <section className="relative w-full px-4 pt-1">
            <div className="relative w-full h-64 rounded-2xl overflow-hidden bg-surface-container shadow-sm border border-surface-container">
              {mediaMode === "video" ? (
                galleryVideos.length > 0 && videoUrl ? (
                  <>
                    <video
                      key={videoUrl}
                      src={videoUrl}
                      controls
                      autoPlay
                      muted
                      playsInline
                      className="w-full h-full object-cover bg-black"
                    />
                    {galleryVideos.length > 1 && (
                      <div className="absolute top-3 right-3 z-10 inline-flex items-center gap-1 bg-primary/60 backdrop-blur-md p-1 rounded-full shadow-sm">
                        {galleryVideos.map((vUrl, idx) => (
                          <button
                            key={`${vUrl}-${idx}`}
                            type="button"
                            onClick={() => setSelectedVideoIndex(idx)}
                            className={`px-2 py-0.5 rounded-full font-label-mono text-[10px] font-bold transition-all cursor-pointer ${
                              safeVideoIndex === idx
                                ? "bg-secondary text-white shadow-sm"
                                : "text-white/90 hover:text-white"
                            }`}
                          >
                            Clip {idx + 1}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="w-full h-full bg-primary-container text-white flex flex-col items-center justify-center p-6 text-center space-y-2">
                    <AppIcon name="videocam" className="text-4xl text-secondary-fixed" />
                    <p className="font-headline-sm text-sm font-bold">
                      Agent Walkthrough Video
                    </p>
                    <p className="font-body-sm text-xs text-on-primary-container max-w-xs">
                      No video clip attached to this unit yet. Request a live WhatsApp video walk from {room.agent?.fullName || "CampusNest Support"} below.
                    </p>
                  </div>
                )
              ) : (
                <>
                  <img
                    src={photoUrl}
                    alt={room.hostel.name}
                    width={800}
                    height={512}
                    fetchPriority="high"
                    className="w-full h-full object-cover transition-opacity"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-primary/70 via-transparent to-primary/30" />
                  {galleryPhotos.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="Previous photo"
                        onClick={() =>
                          setSelectedPhotoIndex(
                            (safePhotoIndex - 1 + galleryPhotos.length) %
                              galleryPhotos.length
                          )
                        }
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-primary/65 text-white flex items-center justify-center hover:bg-primary cursor-pointer"
                      >
                        <AppIcon name="arrow_back" className="text-[16px]" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next photo"
                        onClick={() =>
                          setSelectedPhotoIndex(
                            (safePhotoIndex + 1) % galleryPhotos.length
                          )
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-primary/65 text-white flex items-center justify-center hover:bg-primary cursor-pointer"
                      >
                        <AppIcon name="arrow_forward" className="text-[16px]" />
                      </button>
                    </>
                  )}
                </>
              )}

              {/* Photo & Video Toggle Chips */}
              <div className="absolute top-3 left-3 z-10">
                <div className="inline-flex items-center gap-1 bg-primary/60 backdrop-blur-md p-1 rounded-full shadow-sm">
                  <button
                    type="button"
                    onClick={() => setMediaMode("video")}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label-mono text-[10px] font-bold transition-all cursor-pointer ${
                      mediaMode === "video"
                        ? "bg-secondary text-white shadow-sm"
                        : "text-white/90 hover:text-white"
                    }`}
                  >
                    <AppIcon name="videocam" className="text-[13px]" />
                    <span>Video {galleryVideos.length ? `(${galleryVideos.length})` : "(Clip)"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaMode("photo")}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label-mono text-[10px] font-bold transition-all cursor-pointer ${
                      mediaMode === "photo"
                        ? "bg-secondary text-white shadow-sm"
                        : "text-white/90 hover:text-white"
                    }`}
                  >
                    <AppIcon name="photo_library" className="text-[13px]" />
                    <span>Photos ({galleryPhotos.length})</span>
                  </button>
                </div>
              </div>

              {/* Verified Agent Bottom Banner (shown in photo mode so video controls stay unobstructed) */}
              {mediaMode === "photo" && (
                <div className="absolute bottom-0 left-0 right-0 z-10 p-3.5 flex items-center justify-between bg-gradient-to-t from-primary/95 to-transparent text-white">
                  <div className="flex items-center gap-2">
                    <AppIcon name="verified" className="text-secondary-fixed text-[18px]" />
                    <span className="font-body-sm text-xs font-medium">
                      Verified by {room.agent?.fullName || "CampusNest Scout"} • <span className="font-label-mono text-[11px] opacity-80">{updatedAgo}</span>
                    </span>
                  </div>
                  <span className="font-label-mono text-[10px] text-white/90 bg-primary/40 px-2 py-0.5 rounded-full backdrop-blur-sm">
                    {safePhotoIndex + 1}/{galleryPhotos.length} PHOTOS
                  </span>
                </div>
              )}
            </div>

            {mediaMode === "photo" && galleryPhotos.length > 1 && (
              <div className="flex items-center gap-2 mt-2.5 overflow-x-auto pb-1">
                {galleryPhotos.map((src, idx) => (
                  <button
                    key={`${src}-${idx}`}
                    type="button"
                    onClick={() => setSelectedPhotoIndex(idx)}
                    className={`w-16 h-12 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer transition-all ${
                      idx === safePhotoIndex
                        ? "border-secondary ring-1 ring-secondary"
                        : "border-transparent opacity-70 hover:opacity-100"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={`${room.hostel.name} view ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </section>

          <div className="cn-room-summary">
          <div className="cn-room-summary-title">
            <h1>{room.hostel.name}</h1>
            <p><strong>{formatGHS(currentPrice)}</strong> <span>/ {currentPeriod}</span></p>
          </div>
          {/* 2. Location & Availability Row */}
          <section className="px-4 flex items-center justify-between">
            <div className="flex items-center gap-1.5 min-w-0">
              <AppIcon name="location_on" className="text-secondary text-[18px]" />
              <span className="font-label-md text-xs font-bold text-on-surface truncate">
                {room.hostel.addressDescription} ({room.hostel.campusVicinity})
              </span>
            </div>
            <span className="font-label-mono text-[10px] px-2 py-0.5 rounded bg-surface-container-high text-on-surface-variant font-bold">
              {proximity.badgeCode}
            </span>
          </section>

          {/* 3. Room Tier Switcher */}
          <section className="px-4">
            <div className="text-xs font-label-mono uppercase tracking-wider text-on-surface-variant font-bold mb-1.5">
              Room options
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 bg-surface-container-low p-1.5 rounded-xl border border-surface-container">
              {room.hostel.rooms && room.hostel.rooms.length > 0 ? (
                room.hostel.rooms.map((sibling) => {
                  const isActive = selectedTierRoom?.id === sibling.id;
                  return (
                    <button
                      key={sibling.id}
                      onClick={() => {
                        setSelectedTierRoom(sibling);
                        setSelectedPhotoIndex(0);
                        setSelectedVideoIndex(0);
                      }}
                      className={`py-3 px-2 rounded-lg text-center transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                        isActive
                          ? "bg-primary text-white shadow-sm border border-primary"
                          : "bg-surface-container-lowest text-on-surface border border-surface-container hover:bg-surface-container"
                      }`}
                    >
                      <div className="font-label-md text-[11px] font-bold leading-tight line-clamp-1">
                        {sibling.roomType}
                      </div>
                      <div className={`font-label-mono text-[11px] font-bold ${isActive ? "text-secondary-fixed" : "text-on-surface-variant"}`}>
                        {formatGHS(sibling.price)}
                      </div>
                      {sibling.capacity > 1 && sibling.availableBeds !== undefined && (
                        <div className={`font-label-mono text-[9px] ${isActive ? "text-white/80" : "text-secondary"}`}>
                          {sibling.availableBeds} of {sibling.capacity} beds left
                        </div>
                      )}
                    </button>
                  );
                })
              ) : (
                <div className="col-span-3 py-3 px-3 rounded-lg bg-primary text-white text-center">
                  <span className="font-bold text-xs">{room.roomType} • {formatGHS(room.price)}</span>
                </div>
              )}
            </div>
          </section>

          </div>

          {/* 4. 3 Verified Agent Inspection Checkpoints */}
          <section className="px-4">
            <div className="bg-surface-container-lowest rounded-xl p-5 shadow-sm flex flex-col gap-4 border border-surface-container">
              <div className="flex items-center justify-between pb-2.5 border-b border-surface-container">
                <div className="flex items-center gap-2">
                  <AppIcon name="verified_user" className="text-[20px] text-secondary" />
                  <h2 className="font-headline-sm text-sm tracking-tight text-on-surface font-bold">
                    In-Person Room Inspection
                  </h2>
                </div>
                <span className={`font-label-mono text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-tight ${
                  inspectionPassCount === 3
                    ? "bg-secondary-fixed text-on-secondary-fixed"
                    : "bg-tertiary-fixed text-on-tertiary-fixed-variant"
                }`}>
                  {inspectionPassCount}/3 Checked
                </span>
              </div>

              <div className="flex flex-col gap-3.5">
                {/* 1. ECG Sub-meter */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-surface-container flex-shrink-0 flex items-center justify-center text-secondary">
                      <AppIcon name="bolt" className="text-[18px]" />
                    </div>
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <div className="flex items-baseline gap-2">
                        <span className="font-label-md text-xs font-bold text-on-surface">
                          Separate ECG Prepaid Meter
                        </span>
                        <span className="font-label-mono text-[9px] text-on-surface-variant font-medium">
                          {ecgChecked ? "Verified" : "Unchecked"}
                        </span>
                      </div>
                      <p className="font-body-sm text-[11px] text-on-surface-variant leading-relaxed">
                        {ecgChecked
                          ? "Individual room prepaid meter checked; ceiling fan and wall sockets working."
                          : "Ask your agent to verify the ECG prepaid meter during your walkthrough."}
                      </p>
                    </div>
                  </div>
                  <span className={`font-label-mono text-[9px] px-2 py-0.5 rounded font-bold shrink-0 ${
                    ecgChecked
                      ? "bg-secondary-fixed/50 text-secondary"
                      : "bg-surface-container text-on-surface-variant"
                  }`}>
                    {ecgChecked ? "PASS" : "PENDING"}
                  </span>
                </div>

                {/* 2. Polytank Water Backup */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-surface-container flex-shrink-0 flex items-center justify-center text-secondary">
                      <AppIcon name="water_drop" className="text-[18px]" />
                    </div>
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <div className="flex items-baseline gap-2">
                        <span className="font-label-md text-xs font-bold text-on-surface">
                          Polytank &amp; Borehole Water
                        </span>
                        <span className="font-label-mono text-[11px] text-secondary font-medium">
                          {waterChecked ? "Flowing" : "Unchecked"}
                        </span>
                      </div>
                      <p className="font-body-sm text-[11px] text-on-surface-variant leading-relaxed">
                        {waterChecked
                          ? "24/7 overhead polytank backup; shower and tap flow tested on site."
                          : "Water flow has not been field-logged yet; confirm tap pressure on arrival."}
                      </p>
                    </div>
                  </div>
                  <span className={`font-label-mono text-[11px] px-2 py-0.5 rounded font-bold shrink-0 ${
                    waterChecked
                      ? "bg-secondary-fixed/50 text-secondary"
                      : "bg-surface-container text-on-surface-variant"
                  }`}>
                    {waterChecked ? "PASS" : "PENDING"}
                  </span>
                </div>

                {/* 3. Security */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-surface-container flex-shrink-0 flex items-center justify-center text-secondary">
                      <AppIcon name="gite" className="text-[18px]" />
                    </div>
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <div className="flex items-baseline gap-2">
                        <span className="font-label-md text-xs font-bold text-on-surface">
                          24/7 Porter &amp; Gate Security
                        </span>
                        <span className="font-label-mono text-[11px] text-on-surface-variant font-medium">
                          {securityChecked ? "Checked" : "Unchecked"}
                        </span>
                      </div>
                      <p className="font-body-sm text-[11px] text-on-surface-variant leading-relaxed">
                        {securityChecked
                          ? "Security guard on duty, room door locks tested, and compound lighting checked."
                          : "Gate porter presence and deadbolt locks have not been logged yet."}
                      </p>
                    </div>
                  </div>
                  <span className={`font-label-mono text-[11px] px-2 py-0.5 rounded font-bold shrink-0 ${
                    securityChecked
                      ? "bg-secondary-fixed/50 text-secondary"
                      : "bg-surface-container text-on-surface-variant"
                  }`}>
                    {securityChecked ? "PASS" : "PENDING"}
                  </span>
                </div>

                {inspectionNotes && (
                  <p className="text-[11px] text-on-surface-variant bg-surface-container-low rounded-lg px-3 py-2 border border-surface-container">
                    <strong>Inspector note:</strong> {inspectionNotes}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* 5. Amenities Micro Matrix */}
          <section className="px-4">
            <div className="bg-surface-container-low p-4 rounded-xl flex flex-col gap-2.5 border border-surface-container">
              <span className="font-label-mono text-[10px] text-on-surface-variant uppercase font-bold tracking-wider px-1">
                Room Amenities & Walking Proximity
              </span>
              <div className="grid grid-cols-2 gap-2">
                {activeAmenities.map((amenity, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2 bg-surface-container-lowest px-3 py-2 rounded-lg shadow-xs border border-surface-container"
                  >
                    <AppIcon name="check" className="text-[16px] text-secondary" />
                    <span className="font-label-md text-xs text-on-surface font-medium truncate">
                      {amenity}
                    </span>
                  </div>
                ))}
                <div className="flex items-center gap-2 bg-surface-container-lowest px-3 py-2 rounded-lg col-span-2 shadow-xs border border-surface-container">
                  <AppIcon name="directions_walk" className="text-[16px] text-secondary" />
                  <span className="font-label-md text-xs text-on-surface font-medium truncate">
                    {proximity.detailLabel}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* 6. Escrow Protection Guarantee Card */}
          <section className="px-4">
            <div className="bg-surface-container-lowest border border-surface-container p-4 rounded-xl flex items-start gap-3.5 shadow-sm">
              <div className="w-9 h-9 rounded-lg bg-secondary-fixed/50 shrink-0 flex items-center justify-center text-secondary">
                <AppIcon name="shield_with_heart" className="text-[20px]" />
              </div>
              <div className="min-w-0 flex-1 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-label-md text-xs font-bold text-on-surface">
                    Before you book
                  </p>
                </div>
                <p className="font-body-sm text-[11px] text-on-surface-variant leading-relaxed">
                  Review the room and payment details before confirming your booking. Contact the agent if you need to arrange a visit.
                </p>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* 💳 STICKY BOTTOM CHECKOUT & SCOUT BAR */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-surface-container-lowest/95 backdrop-blur-md px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.06)] border-t border-surface-container">
        <div className="flex items-center justify-between gap-3 max-w-2xl mx-auto">
          <div className="flex flex-col min-w-0">
            <div className="flex items-baseline gap-1 font-label-mono">
              <span className="text-xl font-bold text-on-surface leading-none tracking-tight">
                {formatGHS(currentPrice)}
              </span>
              <span className="text-[11px] text-on-surface-variant font-semibold">
                / {currentPeriod}
              </span>
            </div>
            <span className="font-label-mono text-[10px] text-secondary font-bold truncate mt-0.5">
              {amenitySummary}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Direct Call Agent */}
            <a
              href={`tel:${agentPhone}`}
              onClick={() => logTap("CALL")}
              aria-label="Call Agent"
              className="w-10 h-10 rounded-lg bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface transition-all border border-surface-container"
            >
              <AppIcon name="call" className="text-[19px] text-on-surface" />
            </a>

            {/* WhatsApp Agent Dispatch */}
            <a
              href={`https://wa.me/${cleanPhone}?text=${whatsappMsg}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => logTap("WHATSAPP")}
              aria-label="Ask Agent on WhatsApp"
              className="w-10 h-10 rounded-lg bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface transition-all border border-surface-container"
            >
              <AppIcon name="chat" className="text-[20px] text-secondary" />
            </a>

            {/* Reserve via Escrow Button */}
            <button
              onClick={() => setShowEscrowModal(true)}
              className="h-10 px-4 rounded-lg bg-secondary hover:bg-on-secondary-container active:scale-95 text-white flex items-center justify-center gap-1.5 transition-all shadow-sm font-headline-sm text-xs font-bold"
            >
              <AppIcon name="lock" className="text-[17px] text-secondary-fixed" />
              <span>Book room</span>
            </button>
          </div>
        </div>
      </div>

      {/* 🔒 ESCROW BOTTOM SHEET MODAL */}
      <Modal
        open={showEscrowModal}
        onClose={() => setShowEscrowModal(false)}
        ariaLabel={`Book ${currentType} safely`}
        backdropClassName="fixed inset-0 z-50 bg-primary/60 backdrop-blur-sm flex flex-col justify-end p-4 overscroll-contain"
        containerClassName="bg-surface-container-lowest max-w-md w-full mx-auto rounded-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl flex flex-col gap-3 border border-surface-container max-h-[90dvh] overflow-y-auto overscroll-contain"
      >
        <div className="w-10 h-1 bg-surface-container-high rounded-full self-center mb-1" />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AppIcon name="verified" className="text-secondary text-2xl" />
            <div>
              <h3 className="font-headline-sm text-sm text-on-surface font-bold">
                Book {currentType} Safely
              </h3>
              <span className="font-label-mono text-[11px] text-secondary font-bold">
                SAFE PAYMENT PROTECTION
              </span>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={() => setShowEscrowModal(false)}
            className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface font-bold text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="bg-surface-container-low p-3.5 rounded-xl flex flex-col gap-2 font-label-mono text-xs border border-surface-container">
          <div className="flex justify-between items-center">
            <span className="text-on-surface-variant">Selected Room:</span>
            <span className="font-bold text-on-surface">{currentType}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-on-surface-variant">Hostel:</span>
            <span className="font-bold text-on-surface">{room.hostel.name}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-on-surface-variant">Rent Amount:</span>
            <span className="font-bold text-secondary text-sm">{formatGHS(currentPrice)}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-on-surface-variant">Paid Out To Hostel:</span>
            <span className="text-secondary font-bold">After you collect keys</span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-on-surface-variant text-[11px] font-medium">
          <AppIcon name="security" className="text-secondary text-[16px]" />
          <span>Your money stays safe with CampusNest until you collect your key.</span>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <Link
            href={`/checkout/${selectedTierRoom?.id || room.id}`}
            onClick={() => setShowEscrowModal(false)}
            className="w-full py-3 rounded-lg bg-secondary text-white font-label-md text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm hover:bg-on-secondary-container transition-colors"
          >
            <AppIcon name="lock" className="text-[16px]" />
            <span>Continue to MoMo Payment</span>
          </Link>

          <a
            href={`https://wa.me/${cleanPhone}?text=${whatsappMsg}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setShowEscrowModal(false)}
            className="w-full py-2.5 rounded-lg bg-surface-container-high text-on-surface font-label-md text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-surface-container-highest transition-colors"
          >
            <AppIcon name="chat" className="text-[16px] text-secondary" />
            <span>Ask Agent on WhatsApp First</span>
          </a>
        </div>
      </Modal>
    </div>
  );
}
