"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatGHS, formatRelativeTime } from "@/lib/utils";
import { AppIcon } from "@/components/AppIcon";
import { CampusNestIcon } from "@/components/Logo";
import { PhotoUploadField } from "@/components/PhotoUploadField";
import { VideoUploadField } from "@/components/VideoUploadField";
import { CustomSelect, SelectOption } from "@/components/CustomSelect";

const AGENT_ROOM_TYPE_OPTIONS: SelectOption[] = [
  { value: "1-in-a-room", label: "1-in-a-room (Private)", description: "Single occupancy studio", icon: "bed" },
  { value: "2-in-a-room", label: "2-in-a-room (Self-Contained)", description: "Shared with 1 roommate", icon: "bed" },
  { value: "3-in-a-room", label: "3-in-a-room (Budget)", description: "Shared with 2 roommates", icon: "bed" },
  { value: "4-in-a-room", label: "4-in-a-room", description: "4-bed shared suite", icon: "bed" },
];

const AGENT_PERIOD_OPTIONS: SelectOption[] = [
  { value: "YEAR", label: "Per Academic Year", description: "Full 2-semester rate", icon: "event" },
  { value: "SEMESTER", label: "Per Semester", description: "Single semester rate", icon: "timer" },
];

const AGENT_GENDER_OPTIONS: SelectOption[] = [
  { value: "any", label: "Any / Mixed", description: "Open to all students" },
  { value: "female", label: "Females Only", description: "Female students only" },
  { value: "male", label: "Males Only", description: "Male students only" },
];

const CAMPUS_VICINITY_OPTIONS: SelectOption[] = [
  { value: "UPSA", label: "UPSA (Main Gate / Madina / Agbogba)", icon: "school" },
  { value: "UG-Legon", label: "UG Legon (Legon East / TF)", icon: "apartment" },
  { value: "Pentagon", label: "Pentagon / Okponglo", icon: "location_on" },
];

const QUICK_AMENITIES: Array<{ label: string; icon: string }> = [
  { label: "Self-Contained", icon: "home" },
  { label: "AC", icon: "star" },
  { label: "24/7 Water", icon: "water_drop" },
  { label: "Standby Gen", icon: "bolt" },
  { label: "Fast WiFi", icon: "wifi" },
  { label: "CCTV", icon: "security" },
  { label: "Study Desk", icon: "checklist" },
  { label: "Balcony", icon: "apartment" },
];

type MissionTab = "missions" | "listings" | "leads" | "wallet";
type RoomFilter = "ALL" | "STALE" | "AVAILABLE" | "RESERVED" | "TAKEN";

const NAV_TABS: Array<{
  id: MissionTab;
  label: string;
  mobileLabel: string;
  icon: string;
}> = [
  { id: "missions", label: "Missions", mobileLabel: "Missions", icon: "radar" },
  { id: "listings", label: "Listings", mobileLabel: "Listings", icon: "bed" },
  { id: "leads", label: "Student Leads", mobileLabel: "Leads", icon: "chat" },
  { id: "wallet", label: "MoMo Wallet", mobileLabel: "Wallet", icon: "account_balance_wallet" },
];

const STALE_THRESHOLD_MS = 24 * 60 * 60 * 1000;

interface UserSession {
  userId: string;
  phone: string;
  role: string;
  fullName?: string;
  isVerifiedAgent?: boolean;
}

interface Hostel {
  id: string;
  name: string;
  addressDescription: string;
  campusVicinity: string;
  verificationStatus: string;
}

interface RoomItem {
  id: string;
  roomType: string;
  price: number;
  pricePeriod: string;
  capacity: number;
  availableBeds?: number;
  genderPreference?: string;
  availabilityStatus: "AVAILABLE" | "TAKEN" | "RESERVED";
  amenities?: string[];
  photos: string[];
  videos?: string[];
  inspectedEcgMeter?: boolean;
  inspectedWaterFlow?: boolean;
  inspectedSecurity?: boolean;
  inspectionNotes?: string | null;
  lastUpdatedAt: string;
  hostel: Hostel;
  _count?: {
    contactEvents: number;
  };
}

interface RecentInquiry {
  id: string;
  contactType: string;
  createdAt: string;
  hostel: { name: string };
  room: { roomType: string };
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function isRoomStale(room: RoomItem, nowMs: number): boolean {
  if (nowMs <= 0 || room.availabilityStatus !== "AVAILABLE") return false;
  const updatedMs = new Date(room.lastUpdatedAt).getTime();
  return Number.isFinite(updatedMs) && nowMs - updatedMs > STALE_THRESHOLD_MS;
}

export default function AgentMissionControl() {
  const router = useRouter();
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<MissionTab>("missions");
  const [roomFilter, setRoomFilter] = useState<RoomFilter>("ALL");
  const [roomSearch, setRoomSearch] = useState("");
  const [nowMs, setNowMs] = useState<number>(0);

  const [rooms, setRooms] = useState<RoomItem[]>([]);
  const [stats, setStats] = useState({
    totalListings: 0,
    totalContacts: 0,
    bookingsCount: 0,
    earnedCommission: 0,
    pendingCommission: 0,
  });
  const [recentInquiries, setRecentInquiries] = useState<RecentInquiry[]>([]);
  const [hostels, setHostels] = useState<Hostel[]>([]);
  const [onDuty, setOnDuty] = useState(true);
  const [savingDutyStatus, setSavingDutyStatus] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [bumpingAll, setBumpingAll] = useState(false);

  // Modals
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState<RoomItem | null>(null);
  const [editingRoom, setEditingRoom] = useState<RoomItem | null>(null);
  const [editRoomType, setEditRoomType] = useState("1-in-a-room");
  const [editPriceInput, setEditPriceInput] = useState("");
  const [editPricePeriod, setEditPricePeriod] = useState("YEAR");
  const [editCapacity, setEditCapacity] = useState("1");
  const [editGenderPreference, setEditGenderPreference] = useState("any");
  const [editSelectedAmenities, setEditSelectedAmenities] = useState<string[]>([]);
  const [editCustomAmenityInput, setEditCustomAmenityInput] = useState("");
  const [editPhotos, setEditPhotos] = useState<string[]>([]);
  const [editPhotoUrlInput, setEditPhotoUrlInput] = useState("");
  const [editVideos, setEditVideos] = useState<string[]>([]);
  const [editVideoUrlInput, setEditVideoUrlInput] = useState("");
  const [editInspectedEcgMeter, setEditInspectedEcgMeter] = useState(false);
  const [editInspectedWaterFlow, setEditInspectedWaterFlow] = useState(false);
  const [editInspectedSecurity, setEditInspectedSecurity] = useState(false);
  const [editInspectionNotes, setEditInspectionNotes] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // 60-second Scout Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formHostelId, setFormHostelId] = useState("");
  const [newHostelName, setNewHostelName] = useState("");
  const [newHostelAddress, setNewHostelAddress] = useState("");
  const [newCampusVicinity, setNewCampusVicinity] = useState("UPSA");
  const [newLatitude, setNewLatitude] = useState("");
  const [newLongitude, setNewLongitude] = useState("");
  const [capturingGps, setCapturingGps] = useState(false);
  const [roomType, setRoomType] = useState("1-in-a-room");
  const [price, setPrice] = useState("");
  const [pricePeriod, setPricePeriod] = useState("YEAR");
  const [capacity, setCapacity] = useState("1");
  const [genderPreference, setGenderPreference] = useState("any");
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([
    "Self-Contained",
    "AC",
    "24/7 Water",
  ]);
  const [customAmenityInput, setCustomAmenityInput] = useState("");
  const [uploadedPhotos, setUploadedPhotos] = useState<string[]>([]);
  const [photoUrlInput, setPhotoUrlInput] = useState("");
  const [uploadedVideos, setUploadedVideos] = useState<string[]>([]);
  const [videoUrlInput, setVideoUrlInput] = useState("");
  const [inspectedEcgMeter, setInspectedEcgMeter] = useState(false);
  const [inspectedWaterFlow, setInspectedWaterFlow] = useState(false);
  const [inspectedSecurity, setInspectedSecurity] = useState(false);
  const [inspectionNotes, setInspectionNotes] = useState("");

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      try {
        const authRes = await fetch("/api/auth/me");
        const authData = await authRes.json();
        if (!authData.user) {
          router.push("/login");
          return;
        }
        if (!active) return;
        setUser(authData.user);

        const [listingsRes, hostelsRes, profileRes] = await Promise.all([
          fetch("/api/agent/listings"),
          fetch("/api/hostels"),
          fetch("/api/agent/profile"),
        ]);

        if (profileRes.ok) {
          const profileData = await profileRes.json();
          if (active && profileData.success) setOnDuty(profileData.isOnDuty);
        }

        if (listingsRes.status === 401 || listingsRes.status === 403) {
          const errData = await listingsRes.json().catch(() => ({}));
          if (active) {
            setAuthError(
              errData.error ||
                "Please sign in with a Campus Agent, Manager, or Admin account to access Agent Mission Control."
            );
          }
          return;
        }

        const listingsData = await listingsRes.json();
        if (active && listingsData.rooms) {
          setRooms(listingsData.rooms);
          setStats({
            totalListings: listingsData.stats?.totalListings || 0,
            totalContacts: listingsData.stats?.totalContacts || 0,
            bookingsCount: listingsData.stats?.bookingsCount || 0,
            earnedCommission: listingsData.stats?.earnedCommission || 0,
            pendingCommission: listingsData.stats?.pendingCommission || 0,
          });
          setRecentInquiries(listingsData.recentInquiries || []);
          setNowMs(Date.now());
        }

        const hostelsData = await hostelsRes.json();
        if (active && hostelsData.hostels) {
          setHostels(hostelsData.hostels);
          if (hostelsData.hostels.length > 0) {
            setFormHostelId(hostelsData.hostels[0].id);
          } else {
            setFormHostelId("NEW");
          }
        }
      } catch (err) {
        console.error("Dashboard Load Error:", err);
        if (active) {
          setAuthError("Could not load Agent Mission Control right now.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDashboard();
    return () => {
      active = false;
    };
  }, [router]);

  const availableRooms = useMemo(
    () => rooms.filter((r) => r.availabilityStatus === "AVAILABLE"),
    [rooms]
  );

  const staleRooms = useMemo(
    () => availableRooms.filter((r) => isRoomStale(r, nowMs)),
    [availableRooms, nowMs]
  );

  const freshCount = availableRooms.length - staleRooms.length;
  const freshnessPct =
    availableRooms.length > 0
      ? Math.round((freshCount / availableRooms.length) * 100)
      : 100;

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return rooms.filter((r) => {
      const matchesStatus =
        roomFilter === "ALL"
          ? true
          : roomFilter === "STALE"
          ? isRoomStale(r, nowMs)
          : r.availabilityStatus === roomFilter;
      const matchesQuery =
        !q ||
        r.hostel.name.toLowerCase().includes(q) ||
        r.roomType.toLowerCase().includes(q) ||
        r.hostel.campusVicinity.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [rooms, roomFilter, roomSearch, nowMs]);

  const topRoomsByLeads = useMemo(
    () =>
      [...rooms]
        .sort(
          (a, b) =>
            (b._count?.contactEvents || 0) - (a._count?.contactEvents || 0)
        )
        .slice(0, 5),
    [rooms]
  );

  const handleToggleDuty = async () => {
    if (savingDutyStatus) return;
    const nextStatus = !onDuty;
    setSavingDutyStatus(true);
    try {
      const res = await fetch("/api/agent/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isOnDuty: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not update availability.");
      }
      setOnDuty(data.isOnDuty);
      showToast(data.isOnDuty ? "You are now on duty." : "You are now on standby.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update availability.");
    } finally {
      setSavingDutyStatus(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  };

  const handleBump = async (roomId: string) => {
    try {
      const res = await fetch(`/api/agent/listings/${roomId}/bump`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.success) {
        const ts = new Date().toISOString();
        setRooms((prev) =>
          prev.map((r) =>
            r.id === roomId
              ? { ...r, lastUpdatedAt: ts, availabilityStatus: "AVAILABLE" }
              : r
          )
        );
        showToast("Confirmed still available — boosted to top of search.");
      } else {
        showToast(data.error || "Could not refresh listing.");
      }
    } catch {
      showToast("Network error while refreshing listing.");
    }
  };

  const handleConfirmAllFresh = async () => {
    if (staleRooms.length === 0 || bumpingAll) return;
    setBumpingAll(true);
    try {
      const results = await Promise.allSettled(
        staleRooms.map(async (r) => {
          const res = await fetch(`/api/agent/listings/${r.id}/bump`, {
            method: "POST",
          });
          const data = await res.json();
          if (!res.ok || !data.success) throw new Error("Bump failed");
          return r.id;
        })
      );

      const bumpedIds = new Set(
        results
          .filter(
            (r): r is PromiseFulfilledResult<string> => r.status === "fulfilled"
          )
          .map((r) => r.value)
      );

      if (bumpedIds.size > 0) {
        const ts = new Date().toISOString();
        setRooms((prev) =>
          prev.map((r) =>
            bumpedIds.has(r.id)
              ? { ...r, lastUpdatedAt: ts, availabilityStatus: "AVAILABLE" }
              : r
          )
        );
        showToast(
          `Confirmed ${bumpedIds.size} room${bumpedIds.size === 1 ? "" : "s"} fresh for today.`
        );
      } else {
        showToast("Could not refresh stale rooms.");
      }
    } finally {
      setBumpingAll(false);
    }
  };

  const handleToggleStatus = async (roomId: string, currentStatus: string) => {
    const nextStatus = currentStatus === "AVAILABLE" ? "TAKEN" : "AVAILABLE";
    try {
      const res = await fetch(`/api/agent/listings/${roomId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ availabilityStatus: nextStatus }),
      });
      const data = await res.json();
      if (data.success) {
        setRooms((prev) =>
          prev.map((r) =>
            r.id === roomId
              ? {
                  ...r,
                  availabilityStatus: nextStatus,
                  lastUpdatedAt: new Date().toISOString(),
                }
              : r
          )
        );
        showToast(
          nextStatus === "AVAILABLE"
            ? "Room re-opened for student search."
            : "Room marked as taken."
        );
      } else {
        showToast(data.error || "Could not update room status.");
      }
    } catch {
      showToast("Network error while updating status.");
    }
  };

  const combineListingFields = (
    selected: string[],
    customInput: string,
    photosList: string[],
    photoFallback: string,
    videosList: string[],
    videoFallback: string
  ) => {
    const extraAmenities = customInput
      .split(",")
      .map((a) => a.trim())
      .filter(Boolean);
    const amenities = Array.from(new Set([...selected, ...extraAmenities]));
    const photos = [
      ...photosList,
      ...(photoFallback.trim() ? [photoFallback.trim()] : []),
    ];
    if (photos.length === 0) {
      photos.push("/images/hostels/photo-1555854877-bab0e564b8d5.jpg");
    }
    const videos = [
      ...videosList,
      ...(videoFallback.trim() ? [videoFallback.trim()] : []),
    ].slice(0, 4);
    return { amenities, photos, videos };
  };

  const openEditRoomModal = (room: RoomItem) => {
    const quickLabels = new Set(QUICK_AMENITIES.map((a) => a.label));
    const existingAmenities = room.amenities || [];
    setEditingRoom(room);
    setEditRoomType(room.roomType);
    setEditPriceInput(room.price.toString());
    setEditPricePeriod(room.pricePeriod || "YEAR");
    setEditCapacity(String(room.capacity || 1));
    setEditGenderPreference(room.genderPreference || "any");
    setEditSelectedAmenities(existingAmenities.filter((a) => quickLabels.has(a)));
    setEditCustomAmenityInput(
      existingAmenities.filter((a) => !quickLabels.has(a)).join(", ")
    );
    setEditPhotos(room.photos || []);
    setEditPhotoUrlInput("");
    setEditVideos(room.videos || []);
    setEditVideoUrlInput("");
    setEditInspectedEcgMeter(Boolean(room.inspectedEcgMeter));
    setEditInspectedWaterFlow(Boolean(room.inspectedWaterFlow));
    setEditInspectedSecurity(Boolean(room.inspectedSecurity));
    setEditInspectionNotes(room.inspectionNotes || "");
  };

  const handleCaptureGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      showToast("Location access is unavailable in this browser.");
      return;
    }
    setCapturingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setNewLatitude(pos.coords.latitude.toFixed(5));
        setNewLongitude(pos.coords.longitude.toFixed(5));
        setCapturingGps(false);
        showToast("Hostel GPS coordinates captured.");
      },
      () => {
        setCapturingGps(false);
        showToast("Could not get GPS fix. Campus hub coordinates will be used.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSaveRoomEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoom) return;
    const parsedPrice = Number(editPriceInput);
    const parsedCapacity = Number(editCapacity);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      showToast("Enter a valid rent amount above GHS 0.");
      return;
    }
    if (!Number.isFinite(parsedCapacity) || parsedCapacity < 1 || parsedCapacity > 10) {
      showToast("Beds / capacity must be between 1 and 10.");
      return;
    }

    const { amenities, photos, videos } = combineListingFields(
      editSelectedAmenities,
      editCustomAmenityInput,
      editPhotos,
      editPhotoUrlInput,
      editVideos,
      editVideoUrlInput
    );

    setSavingEdit(true);
    try {
      const res = await fetch(`/api/agent/listings/${editingRoom.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomType: editRoomType,
          price: parsedPrice,
          pricePeriod: editPricePeriod,
          capacity: parsedCapacity,
          genderPreference: editGenderPreference,
          amenities,
          photos,
          videos,
          inspectedEcgMeter: editInspectedEcgMeter,
          inspectedWaterFlow: editInspectedWaterFlow,
          inspectedSecurity: editInspectedSecurity,
          inspectionNotes: editInspectionNotes.trim() || null,
        }),
      });
      const data = await res.json();
      if (data.success && data.room) {
        setRooms((prev) =>
          prev.map((r) =>
            r.id === editingRoom.id
              ? {
                  ...r,
                  ...data.room,
                  _count: r._count,
                }
              : r
          )
        );
        setEditingRoom(null);
        showToast("Room details & inspection checks updated.");
      } else {
        showToast(data.error || "Could not update room.");
      }
    } catch {
      showToast("Network error while updating room.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (roomId: string) => {
    try {
      const res = await fetch(`/api/agent/listings/${roomId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setRooms((prev) => prev.filter((r) => r.id !== roomId));
        setStats((prev) => ({
          ...prev,
          totalListings: Math.max(0, prev.totalListings - 1),
        }));
        showToast("Listing deleted.");
      } else {
        showToast("Could not delete listing.");
      }
    } catch {
      showToast("Network error while deleting listing.");
    } finally {
      setConfirmDeleteRoom(null);
    }
  };

  const toggleAmenity = (label: string) => {
    setSelectedAmenities((prev) =>
      prev.includes(label) ? prev.filter((a) => a !== label) : [...prev, label]
    );
  };

  const toggleEditAmenity = (label: string) => {
    setEditSelectedAmenities((prev) =>
      prev.includes(label) ? prev.filter((a) => a !== label) : [...prev, label]
    );
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { amenities, photos, videos } = combineListingFields(
        selectedAmenities,
        customAmenityInput,
        uploadedPhotos,
        photoUrlInput,
        uploadedVideos,
        videoUrlInput
      );

      const parsedLat = Number(newLatitude);
      const parsedLng = Number(newLongitude);
      const hasCoords =
        formHostelId === "NEW" &&
        newLatitude.trim() !== "" &&
        newLongitude.trim() !== "" &&
        Number.isFinite(parsedLat) &&
        Number.isFinite(parsedLng);

      const res = await fetch("/api/agent/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hostelId: formHostelId === "NEW" ? null : formHostelId,
          newHostelName: formHostelId === "NEW" ? newHostelName : null,
          newHostelAddress: formHostelId === "NEW" ? newHostelAddress : null,
          campusVicinity: newCampusVicinity,
          ...(hasCoords ? { latitude: parsedLat, longitude: parsedLng } : {}),
          roomType,
          price,
          pricePeriod,
          capacity,
          genderPreference,
          amenities,
          photos,
          videos,
          inspectedEcgMeter,
          inspectedWaterFlow,
          inspectedSecurity,
          inspectionNotes: inspectionNotes.trim() || null,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setRooms((prev) => [data.room, ...prev]);
        setStats((prev) => ({ ...prev, totalListings: prev.totalListings + 1 }));
        if (formHostelId === "NEW" && data.room?.hostel) {
          setHostels((prev) => [data.room.hostel, ...prev]);
          setFormHostelId(data.room.hostel.id);
        }
        setShowAddModal(false);
        setPrice("");
        setUploadedPhotos([]);
        setPhotoUrlInput("");
        setUploadedVideos([]);
        setVideoUrlInput("");
        setCustomAmenityInput("");
        setNewHostelName("");
        setNewHostelAddress("");
        setNewLatitude("");
        setNewLongitude("");
        setInspectedEcgMeter(false);
        setInspectedWaterFlow(false);
        setInspectedSecurity(false);
        setInspectionNotes("");
        showToast("Room scouted & published to student search!");
      } else {
        showToast(data.error || "Failed to publish listing");
      }
    } catch {
      showToast("Network error while publishing listing.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <div className="text-center space-y-3">
          <AppIcon name="progress_activity" className="text-3xl text-secondary animate-spin" />
          <p className="font-label-mono text-xs text-on-surface-variant">
            Opening Agent Mission Control…
          </p>
        </div>
      </div>
    );
  }

  if (authError) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-surface-container-lowest rounded-2xl p-8 shadow-sm border border-surface-container text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-tertiary-fixed/70 text-on-tertiary-fixed-variant flex items-center justify-center mx-auto">
            <AppIcon name="lock_person" className="text-2xl" />
          </div>
          <h1 className="font-headline-sm text-lg font-bold text-on-surface">
            Campus Agent sign-in required
          </h1>
          <p className="text-sm text-on-surface-variant leading-relaxed">
            {authError}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              href="/login"
              className="flex-1 py-2.5 px-4 rounded-xl bg-secondary text-on-secondary text-xs font-semibold hover:bg-on-secondary-container transition text-center"
            >
              Sign in as Agent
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

  const displayName = user?.fullName || "Campus Agent";
  const firstName = displayName.split(" ")[0];
  const payoutWhatsAppHref = `https://wa.me/233200000001?text=${encodeURIComponent(
    `Hello CampusNest Admin, I am Agent ${displayName} (${user?.phone || ""}) requesting payout of ${formatGHS(
      stats.earnedCommission
    )} commission.`
  )}`;

  const renderRoomCard = (room: RoomItem) => {
    const isAvail = room.availabilityStatus === "AVAILABLE";
    const isTaken = room.availabilityStatus === "TAKEN";
    const isVerified = room.hostel.verificationStatus === "VERIFIED";
    const stale = isRoomStale(room, nowMs);

    return (
      <div
        key={room.id}
        className={`rounded-2xl border p-4 flex flex-col justify-between transition-colors ${
          stale
            ? "bg-tertiary-fixed/20 border-tertiary-fixed-dim/70"
            : isAvail
            ? "bg-surface-container-lowest border-surface-container hover:border-outline-variant/60"
            : isTaken
            ? "bg-surface-container-low/70 border-surface-container"
            : "bg-tertiary-fixed/25 border-tertiary-fixed-dim/60"
        }`}
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={
                  room.photos[0] ||
                  "/images/hostels/photo-1555854877-bab0e564b8d5.jpg"
                }
                alt={room.hostel.name}
                className="w-14 h-14 rounded-xl object-cover shrink-0 bg-surface-container"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-bold text-on-surface truncate">
                    {room.hostel.name}
                  </h3>
                  {isVerified && (
                    <AppIcon
                      name="verified"
                      className="text-[14px] text-secondary shrink-0"
                    />
                  )}
                </div>
                <p className="text-xs text-on-surface-variant truncate">
                  {room.roomType} · {room.hostel.campusVicinity}
                </p>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="text-sm font-bold text-on-surface tabular-nums">
                    {formatGHS(room.price)}
                  </span>
                  <span className="text-xs text-on-surface-variant">
                    / {room.pricePeriod.toLowerCase()}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditRoomModal(room)}
                    className="text-outline hover:text-secondary ml-0.5 cursor-pointer"
                    title="Edit room details"
                  >
                    <AppIcon name="edit" className="text-[14px] align-middle" />
                  </button>
                </div>
              </div>
            </div>

            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                stale
                  ? "bg-tertiary-fixed text-on-tertiary-fixed-variant"
                  : isAvail
                  ? "bg-secondary-container/50 text-on-secondary-container"
                  : isTaken
                  ? "bg-surface-container text-on-surface-variant"
                  : "bg-tertiary-fixed/70 text-on-tertiary-fixed-variant"
              }`}
            >
              {stale
                ? "Needs check"
                : isAvail
                ? "Live"
                : isTaken
                ? "Taken"
                : "Reserved"}
            </span>
          </div>

          <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-surface-container-low text-xs text-on-surface-variant">
            <span className="flex items-center gap-1.5 font-label-mono text-[11px] tabular-nums">
              <span
                className={`w-2 h-2 rounded-full ${
                  stale
                    ? "bg-on-tertiary-container"
                    : isAvail
                    ? "bg-secondary"
                    : "bg-outline"
                }`}
              />
              Checked {formatRelativeTime(room.lastUpdatedAt)}
            </span>
            <span className="text-secondary font-semibold tabular-nums">
              {room._count?.contactEvents || 0} leads
            </span>
          </div>
        </div>

        <div className="mt-3.5 pt-3 border-t border-surface-container flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleBump(room.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                stale
                  ? "bg-secondary text-on-secondary hover:bg-on-secondary-container shadow-xs"
                  : "bg-secondary-container/40 hover:bg-secondary-container/65 text-on-secondary-container"
              }`}
            >
              <AppIcon name="refresh" className="text-[14px]" />
              <span>Still available</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleToggleStatus(room.id, room.availabilityStatus)
              }
              className="px-2.5 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-medium transition-colors cursor-pointer"
            >
              {isAvail ? "Mark taken" : "Re-open"}
            </button>
          </div>

          <div className="flex items-center gap-1">
            <Link
              href={`/rooms/${room.id}`}
              className="text-xs font-medium text-on-surface-variant hover:text-secondary flex items-center gap-0.5 transition-colors px-1.5 py-1"
            >
              <span>Preview</span>
              <AppIcon name="arrow_outward" className="text-[14px]" />
            </Link>
            <button
              type="button"
              onClick={() => setConfirmDeleteRoom(room)}
              className="p-1.5 text-outline hover:text-error rounded-lg transition cursor-pointer"
              aria-label="Delete listing"
              title="Delete listing"
            >
              <AppIcon name="delete" className="text-[16px]" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-surface font-body-md text-on-surface antialiased flex flex-col pb-24 md:pb-12 selection:bg-secondary-container">
      {/* ================================================================= */}
      {/* TOP FIELD COMMAND BAR                                             */}
      {/* ================================================================= */}
      <header className="cn-workspace-header sticky top-0 z-40 bg-surface/90 backdrop-blur-xl border-b border-surface-container shadow-[0_1px_8px_rgba(11,28,48,0.04)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Left: Brand + Duty Pill */}
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" className="flex items-center gap-2.5 shrink-0">
              <CampusNestIcon className="w-8 h-8" />
              <div className="flex flex-col">
                <span className="font-headline-sm text-[15px] font-extrabold tracking-tight text-on-surface leading-none">
                  Campus<span className="text-secondary">Nest</span>
                </span>
                <span className="font-label-mono text-[10px] uppercase tracking-wider text-on-surface-variant font-semibold mt-0.5 leading-none">
                  Mission Control
                </span>
              </div>
            </Link>

            {user?.role === "AGENT" && (
              <button
                type="button"
                onClick={() => void handleToggleDuty()}
                disabled={savingDutyStatus}
                aria-pressed={onDuty}
                aria-label={`Set availability to ${onDuty ? "standby" : "on duty"}`}
                className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors cursor-pointer ${
                  onDuty
                    ? "bg-secondary-container/45 border-secondary/25 text-on-secondary-container"
                    : "bg-surface-container border-surface-container text-on-surface-variant"
                } disabled:opacity-60`}
              >
                <span className="relative flex h-2 w-2">
                  {onDuty && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-secondary opacity-75" />
                  )}
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 ${
                      onDuty ? "bg-secondary" : "bg-outline"
                    }`}
                  />
                </span>
                <span>{onDuty ? "On duty" : "Standby"}</span>
              </button>
            )}
          </div>

          {/* Center: Desktop Segmented Tabs */}
          <nav
            aria-label="Agent navigation"
            className="hidden md:flex items-center gap-1 p-1 rounded-full bg-surface-container-low border border-surface-container"
          >
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? "bg-primary-container text-on-primary shadow-xs"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  <AppIcon
                    name={tab.icon}
                    className={`text-[15px] ${
                      active ? "text-secondary-fixed" : "text-outline"
                    }`}
                  />
                  <span>{tab.label}</span>
                  {tab.id === "missions" && staleRooms.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-tertiary-fixed text-on-tertiary-fixed font-label-mono text-[10px] font-bold">
                      {staleRooms.length}
                    </span>
                  )}
                  {tab.id === "leads" && stats.totalContacts > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full font-label-mono text-[10px] font-bold ${
                        active
                          ? "bg-secondary text-on-secondary"
                          : "bg-secondary-container text-on-secondary-container"
                      }`}
                    >
                      {stats.totalContacts}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Quick Site Link, Avatar, Logout */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              href="/"
              className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-on-surface-variant hover:text-secondary px-2 py-1 transition-colors"
            >
              <span>Public Site</span>
              <AppIcon name="arrow_outward" className="text-[14px]" />
            </Link>

            <div className="flex items-center gap-2 pl-0 sm:pl-2 sm:border-l sm:border-surface-container">
              <div className="w-8 h-8 rounded-full bg-primary-container text-secondary-fixed flex items-center justify-center text-xs font-bold shrink-0">
                {getInitials(displayName)}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="px-2.5 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-on-surface transition-colors cursor-pointer"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* ================================================================= */}
      {/* MAIN MISSION WORKSPACE                                            */}
      {/* ================================================================= */}
          <main className="cn-workspace cn-agent-workspace max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 sm:pt-7 space-y-6">
        {/* DARK NAVY MISSION HERO BANNER */}
        <section className="cn-agent-overview rounded-3xl bg-primary-container text-on-primary p-5 sm:p-7 shadow-md border border-white/10 relative overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2 max-w-xl">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-secondary/25 border border-secondary-fixed/30 text-secondary-fixed font-label-mono text-[10px] font-bold uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-secondary-fixed animate-pulse" />
                  Campus Field Agent
                </span>
                <span className="font-label-mono text-[11px] text-primary-fixed-dim">
                  {user?.phone}
                </span>
              </div>

              <h1 className="font-headline-md sm:font-headline-lg text-2xl sm:text-[28px] font-extrabold tracking-tight text-white">
                {getGreeting()}, {firstName}
              </h1>

              <p className="text-xs sm:text-sm text-primary-fixed leading-relaxed">
                {staleRooms.length > 0
                  ? `${staleRooms.length} active listing${
                      staleRooms.length === 1 ? " needs" : "s need"
                    } a 1-tap availability check today so students see accurate rooms first.`
                  : availableRooms.length > 0
                  ? `All ${availableRooms.length} active listings are verified fresh today. Scout another vacant room to grow your leads.`
                  : "Scout your first verified room near campus to start receiving direct student inquiries and escrow commissions."}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              {staleRooms.length > 0 && (
                <button
                  type="button"
                  disabled={bumpingAll}
                  onClick={handleConfirmAllFresh}
                  className="px-4 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <AppIcon
                    name="refresh"
                    className={`text-[16px] text-secondary-fixed ${
                      bumpingAll ? "animate-spin" : ""
                    }`}
                  />
                  <span>
                    {bumpingAll
                      ? "Refreshing…"
                      : `Confirm ${staleRooms.length} fresh`}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="px-5 py-3 rounded-xl bg-secondary hover:bg-on-secondary-container text-on-secondary text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
              >
                <AppIcon name="bolt" className="text-[17px] text-secondary-fixed" />
                <span>Scout new room</span>
              </button>
            </div>
          </div>

          {/* 4 COMPACT STAT STRIP INSIDE HERO */}
          <div className="cn-agent-stats mt-6 pt-5 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-3.5">
              <span className="font-label-mono text-[10px] uppercase tracking-wider text-primary-fixed-dim block">
                Live listings
              </span>
              <span className="font-headline-sm text-xl font-extrabold text-white tabular-nums mt-1 block">
                {availableRooms.length}
                <span className="text-xs font-normal text-primary-fixed-dim ml-1">
                  / {rooms.length}
                </span>
              </span>
            </div>

            <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-3.5">
              <span className="font-label-mono text-[10px] uppercase tracking-wider text-primary-fixed-dim block">
                24h Freshness
              </span>
              <span className="font-headline-sm text-xl font-extrabold text-secondary-fixed tabular-nums mt-1 block">
                {freshnessPct}%
              </span>
            </div>

            <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-3.5">
              <span className="font-label-mono text-[10px] uppercase tracking-wider text-primary-fixed-dim block">
                Student leads
              </span>
              <span className="font-headline-sm text-xl font-extrabold text-white tabular-nums mt-1 block">
                {stats.totalContacts}
              </span>
            </div>

              <button
                type="button"
                onClick={() => setActiveTab("wallet")}
                className="rounded-2xl bg-secondary/25 hover:bg-secondary/35 border border-secondary-fixed/25 p-3.5 text-left transition-colors cursor-pointer"
              >
                <span className="font-label-mono text-[10px] uppercase tracking-wider text-secondary-fixed block">
                  Cleared MoMo earned
                </span>
                <span className="font-headline-sm text-xl font-extrabold text-white tabular-nums mt-1 block">
                  {formatGHS(stats.earnedCommission)}
                </span>
                {stats.pendingCommission > 0 && (
                  <span className="font-label-mono text-[10px] text-primary-fixed-dim block mt-0.5">
                    +{formatGHS(stats.pendingCommission)} in escrow
                  </span>
                )}
              </button>
            </div>
          </section>

          {user?.role === "AGENT" && !user.isVerifiedAgent && (
            <div className="rounded-2xl bg-tertiary-fixed/50 border border-tertiary-fixed-dim px-4 py-3 flex items-start gap-3 text-xs text-on-tertiary-fixed">
              <AppIcon name="verified_user" className="text-[18px] text-on-tertiary-container shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Agent Verification Pending</p>
                <p className="text-on-tertiary-fixed-variant mt-0.5">
                  You can register new hostels for quality review, but adding rooms directly to existing verified hostels requires Admin verification.
                </p>
              </div>
            </div>
          )}

        {/* ================================================================= */}
        {/* TAB 1: MISSIONS OVERVIEW                                          */}
        {/* ================================================================= */}
        {activeTab === "missions" && (
          <div className="space-y-6">
            {/* Priority Freshness Queue */}
            {staleRooms.length > 0 && (
              <section className="bg-surface-container-lowest rounded-2xl border border-tertiary-fixed-dim/70 p-4 sm:p-5 space-y-3 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-on-tertiary-container animate-pulse shrink-0" />
                    <h2 className="font-headline-sm text-sm font-bold text-on-surface">
                      Needs availability check ({staleRooms.length})
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setRoomFilter("STALE");
                      setActiveTab("listings");
                    }}
                    className="text-xs font-semibold text-secondary hover:underline cursor-pointer"
                  >
                    See all →
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {staleRooms.slice(0, 4).map((room) => (
                    <div
                      key={room.id}
                      className="p-3 rounded-xl bg-surface-container-low border border-surface-container flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-on-surface truncate">
                          {room.hostel.name}
                        </p>
                        <p className="text-[11px] text-on-surface-variant truncate">
                          {room.roomType} · Checked {formatRelativeTime(room.lastUpdatedAt)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleBump(room.id)}
                        className="px-3 py-1.5 rounded-xl bg-secondary hover:bg-on-secondary-container text-on-secondary text-xs font-semibold shrink-0 transition-colors cursor-pointer"
                      >
                        Still available ✓
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Split Grid: Quick Units + Leads/Wallet */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 7 Cols: Active Rooms Preview */}
              <div className="lg:col-span-7 bg-surface-container-lowest rounded-2xl border border-surface-container p-5 space-y-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-headline-sm text-base font-bold text-on-surface">
                      Active scouted rooms
                    </h2>
                    <p className="text-xs text-on-surface-variant">
                      Tap &ldquo;Still available&rdquo; or edit rent inline
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setRoomFilter("ALL");
                      setActiveTab("listings");
                    }}
                    className="text-xs font-semibold text-secondary hover:underline cursor-pointer"
                  >
                    All ({rooms.length}) →
                  </button>
                </div>

                {rooms.length === 0 ? (
                  <div className="py-10 text-center space-y-3 bg-surface-container-low/70 rounded-xl border border-dashed border-outline-variant/60">
                    <AppIcon name="bed" className="text-3xl text-outline" />
                    <p className="text-sm font-semibold text-on-surface">
                      No rooms scouted yet
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowAddModal(true)}
                      className="px-4 py-2 rounded-xl bg-secondary text-on-secondary text-xs font-semibold cursor-pointer"
                    >
                      Scout your first room
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {rooms.slice(0, 4).map((room) => renderRoomCard(room))}
                  </div>
                )}
              </div>

              {/* Right 5 Cols: Recent Leads + MoMo Wallet */}
              <div className="lg:col-span-5 space-y-5">
                <div className="bg-surface-container-lowest rounded-2xl border border-surface-container p-5 space-y-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="font-headline-sm text-sm font-bold text-on-surface">
                      Live student inquiries
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab("leads")}
                      className="text-xs font-semibold text-secondary hover:underline cursor-pointer"
                    >
                      View all →
                    </button>
                  </div>

                  {recentInquiries.length === 0 ? (
                    <p className="text-xs text-on-surface-variant leading-relaxed">
                      No WhatsApp or call taps logged yet. Refresh your rooms or scout a new hostel near UPSA Main Gate.
                    </p>
                  ) : (
                    <div className="divide-y divide-surface-container">
                      {recentInquiries.slice(0, 5).map((inq) => (
                        <div
                          key={inq.id}
                          className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-surface-container-low text-secondary flex items-center justify-center shrink-0">
                              <AppIcon
                                name={inq.contactType === "CALL" ? "call" : "chat"}
                                className="text-[16px]"
                              />
                            </div>
                            <div className="min-w-0">
                              <span className="font-semibold text-on-surface truncate block">
                                {inq.hostel.name}
                              </span>
                              <span className="text-[11px] text-on-surface-variant truncate block">
                                {inq.room.roomType} ·{" "}
                                {inq.contactType === "CALL" ? "Phone call" : "WhatsApp"}
                              </span>
                            </div>
                          </div>
                          <span className="font-label-mono text-[11px] text-secondary font-semibold shrink-0">
                            {formatRelativeTime(inq.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-surface-container-lowest rounded-2xl border border-surface-container p-5 space-y-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-on-surface-variant">
                      Available MoMo commission
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-secondary-container/40 text-on-secondary-container text-[10px] font-bold">
                      {stats.bookingsCount} booking{stats.bookingsCount === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="font-headline-lg text-2xl font-bold text-secondary tabular-nums">
                    {formatGHS(stats.earnedCommission)}
                  </div>
                  <div className="flex gap-2.5">
                    <a
                      href={payoutWhatsAppHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-2.5 px-3 rounded-xl bg-secondary hover:bg-on-secondary-container text-on-secondary text-xs font-semibold transition-colors text-center"
                    >
                      Request payout
                    </a>
                    <button
                      type="button"
                      onClick={() => setActiveTab("wallet")}
                      className="px-4 py-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Wallet
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: FULL LISTINGS INVENTORY                                    */}
        {/* ================================================================= */}
        {activeTab === "listings" && (
          <section className="bg-surface-container-lowest rounded-2xl border border-surface-container p-5 sm:p-6 space-y-5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-headline-sm text-base font-bold text-on-surface">
                  All scouted listings
                </h2>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Search, update rent, or confirm rooms are still vacant.
                </p>
              </div>

              <div className="relative w-full sm:w-64">
                <AppIcon
                  name="search"
                  className="text-[17px] text-outline absolute left-3 top-1/2 -translate-y-1/2"
                />
                <input
                  type="text"
                  value={roomSearch}
                  onChange={(e) => setRoomSearch(e.target.value)}
                  placeholder="Filter hostel, room, or area…"
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-container-low border border-surface-container text-xs text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container-lowest focus:border-secondary transition-colors"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 border-b border-surface-container pb-3 overflow-x-auto">
              {(
                [
                  { id: "ALL", label: `All (${rooms.length})` },
                  { id: "STALE", label: `Needs check (${staleRooms.length})` },
                  {
                    id: "AVAILABLE",
                    label: `Available (${availableRooms.length})`,
                  },
                  {
                    id: "RESERVED",
                    label: `Reserved (${
                      rooms.filter((r) => r.availabilityStatus === "RESERVED").length
                    })`,
                  },
                  {
                    id: "TAKEN",
                    label: `Taken (${
                      rooms.filter((r) => r.availabilityStatus === "TAKEN").length
                    })`,
                  },
                ] as { id: RoomFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setRoomFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    roomFilter === f.id
                      ? "bg-primary-container text-on-primary font-semibold"
                      : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredRooms.length === 0 ? (
              <div className="py-12 text-center space-y-2.5 bg-surface-container-low/70 rounded-xl border border-dashed border-outline-variant/60">
                <AppIcon name="bed" className="text-3xl text-outline" />
                <p className="text-sm font-semibold text-on-surface">
                  No rooms match this view
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setRoomFilter("ALL");
                    setRoomSearch("");
                  }}
                  className="px-4 py-2 rounded-xl bg-surface-container text-on-surface text-xs font-semibold cursor-pointer"
                >
                  Reset filter
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredRooms.map((room) => renderRoomCard(room))}
              </div>
            )}
          </section>
        )}

        {/* ================================================================= */}
        {/* TAB 3: STUDENT LEADS                                              */}
        {/* ================================================================= */}
        {activeTab === "leads" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-surface-container-lowest rounded-2xl p-6 border border-surface-container shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-4 border-b border-surface-container">
                <div>
                  <h2 className="font-headline-sm text-base font-bold text-on-surface">
                    Student inquiry feed
                  </h2>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    WhatsApp &amp; direct phone clicks on your listings
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-secondary-container/40 text-on-secondary-container text-[11px] font-semibold tabular-nums">
                  {stats.totalContacts} total
                </span>
              </div>

              {recentInquiries.length === 0 ? (
                <div className="py-10 text-center bg-surface-container-low/70 rounded-xl border border-dashed border-outline-variant/60 text-xs text-on-surface-variant">
                  No student inquiries recorded yet. Refresh your active listings so students see them first.
                </div>
              ) : (
                <div className="divide-y divide-surface-container">
                  {recentInquiries.map((inq) => (
                    <div
                      key={inq.id}
                      className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-secondary-container/35 text-secondary flex items-center justify-center shrink-0">
                          <AppIcon
                            name={inq.contactType === "CALL" ? "call" : "chat"}
                            className="text-[18px]"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-on-surface truncate">
                            {inq.hostel.name}
                          </p>
                          <p className="text-xs text-on-surface-variant truncate">
                            {inq.room.roomType} ·{" "}
                            {inq.contactType === "CALL"
                              ? "Direct phone call"
                              : "WhatsApp tour inquiry"}
                          </p>
                        </div>
                      </div>
                      <span className="font-label-mono text-xs text-secondary font-semibold shrink-0">
                        {formatRelativeTime(inq.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-surface-container-lowest rounded-2xl p-6 border border-surface-container shadow-xs space-y-4">
              <div>
                <h3 className="font-headline-sm text-base font-bold text-on-surface">
                  Top rooms by interest
                </h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Your highest-converting room tiers
                </p>
              </div>

              {topRoomsByLeads.length === 0 ? (
                <p className="text-xs text-on-surface-variant">
                  Scout a room to track inquiry volume by tier.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {topRoomsByLeads.map((room) => (
                    <div
                      key={room.id}
                      className="p-3 rounded-xl bg-surface-container-low border border-surface-container flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-on-surface truncate">
                          {room.hostel.name}
                        </p>
                        <p className="text-[11px] text-on-surface-variant truncate">
                          {room.roomType} · {formatGHS(room.price)}
                        </p>
                      </div>
                      <span className="font-label-mono text-xs font-bold text-secondary shrink-0 tabular-nums">
                        {room._count?.contactEvents || 0} taps
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 4: MOMO WALLET                                                */}
        {/* ================================================================= */}
        {activeTab === "wallet" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-surface-container-lowest rounded-2xl p-6 border border-surface-container shadow-xs space-y-5">
              <div>
                <span className="text-xs font-medium text-on-surface-variant">
                  Total earned agent commission
                </span>
                <div className="font-headline-lg text-3xl font-bold text-secondary tabular-nums mt-1">
                  {formatGHS(stats.earnedCommission)}
                </div>
                <p className="text-xs text-on-surface-variant mt-1.5 leading-relaxed">
                  You earn the scout inspection fee whenever a student reserves one of your verified listings through CampusNest escrow.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-surface-container">
                <div className="p-4 rounded-xl bg-surface-container-low border border-surface-container">
                  <span className="text-xs text-on-surface-variant block">
                    Completed bookings
                  </span>
                  <span className="font-headline-md text-xl font-bold text-on-surface tabular-nums mt-1 block">
                    {stats.bookingsCount}
                  </span>
                </div>
                <div className="p-4 rounded-xl bg-surface-container-low border border-surface-container">
                  <span className="text-xs text-on-surface-variant block">
                    Payout rail
                  </span>
                  <span className="font-headline-sm text-sm font-bold text-on-surface mt-1.5 block">
                    MTN / Telecel Cash
                  </span>
                </div>
              </div>

              <a
                href={payoutWhatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-3 rounded-xl bg-secondary hover:bg-on-secondary-container text-on-secondary text-xs font-semibold transition-colors"
              >
                <AppIcon name="payments" className="text-[16px]" />
                <span>Request MoMo payout</span>
              </a>
            </div>

            <div className="lg:col-span-5 bg-surface-container-lowest rounded-2xl p-6 border border-surface-container shadow-xs space-y-4">
              <h3 className="font-headline-sm text-base font-bold text-on-surface">
                60-second scouting playbook
              </h3>
              <div className="space-y-3 text-xs text-on-surface-variant">
                {[
                  {
                    icon: "photo_library",
                    title: "Snap bright room & bathroom shots",
                    desc: "Uploads compress automatically to <100KB WebP for fast student loading.",
                  },
                  {
                    icon: "refresh",
                    title: "Confirm freshness every morning",
                    desc: "Listings verified within 24h stay pinned above older listings.",
                  },
                  {
                    icon: "verified_user",
                    title: "Use CampusNest escrow checkout",
                    desc: "Your commission credits automatically once a student completes MoMo booking.",
                  },
                ].map((tip) => (
                  <div
                    key={tip.title}
                    className="flex items-start gap-3 p-3 rounded-xl bg-surface-container-low border border-surface-container"
                  >
                    <AppIcon
                      name={tip.icon}
                      className="text-[18px] text-secondary shrink-0 mt-0.5"
                    />
                    <div>
                      <p className="font-semibold text-on-surface">{tip.title}</p>
                      <p className="mt-0.5 leading-relaxed">{tip.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ================================================================= */}
      {/* MOBILE FIXED BOTTOM NAVIGATION DOCK                               */}
      {/* ================================================================= */}
      <nav
        aria-label="Mobile Agent Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface-container-lowest/95 backdrop-blur-xl border-t border-surface-container shadow-[0_-4px_16px_rgba(11,28,48,0.06)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 h-16 px-2">
          {NAV_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active ? "text-secondary font-bold" : "text-on-surface-variant"
                }`}
              >
                <div className="relative">
                  <AppIcon name={tab.icon} className="text-[21px]" />
                  {tab.id === "missions" && staleRooms.length > 0 && (
                    <span className="absolute -top-1 -right-2 px-1 min-w-[16px] h-4 rounded-full bg-on-tertiary-container text-white font-label-mono text-[9px] font-bold flex items-center justify-center">
                      {staleRooms.length}
                    </span>
                  )}
                  {tab.id === "leads" && stats.totalContacts > 0 && (
                    <span className="absolute -top-1 -right-2 px-1 min-w-[16px] h-4 rounded-full bg-secondary text-white font-label-mono text-[9px] font-bold flex items-center justify-center">
                      {stats.totalContacts}
                    </span>
                  )}
                </div>
                <span className="text-[11px] truncate">{tab.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* ================================================================= */}
      {/* MODAL: 60-SECOND FIELD SCOUT FORM                                 */}
      {/* ================================================================= */}
      {showAddModal && (
        <div role="dialog" aria-modal="true" aria-label="Scout and list a vacant room" className="fixed inset-0 z-50 bg-primary-container/50 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain">
          <div className="bg-surface-container-lowest rounded-2xl max-w-lg w-full p-6 sm:p-7 shadow-2xl max-h-[90vh] overflow-y-auto overscroll-contain border border-surface-container">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-surface-container">
              <div>
                <div className="flex items-center gap-1.5">
                  <AppIcon name="bolt" className="text-[18px] text-secondary" />
                  <h3 className="text-base font-bold text-on-surface">
                    Scout &amp; list a vacant room
                  </h3>
                </div>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  3 quick steps — goes live to searching students right away.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowAddModal(false)}
                className="text-outline hover:text-on-surface text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

                  <form onSubmit={handleCreateRoom} className="cn-workspace-form space-y-5">
              {/* Step 1: Property */}
              <div className="space-y-2.5">
                <span className="font-label-mono text-[10px] uppercase tracking-wider text-secondary font-bold block">
                  1 · Hostel property
                </span>
                <CustomSelect
                  ariaLabel="Select Hostel"
                  variant="light"
                  value={formHostelId}
                  onChange={setFormHostelId}
                  leadingIcon="apartment"
                  options={[
                    ...hostels.map((h) => ({
                      value: h.id,
                      label: h.name,
                      description: h.campusVicinity,
                      badge: h.verificationStatus === "VERIFIED" ? "Verified" : undefined,
                      icon: "apartment",
                    })),
                    {
                      value: "NEW",
                      label: "+ Add a new hostel",
                      description: "Register a new hostel building",
                      icon: "add",
                    },
                  ]}
                />

                {formHostelId === "NEW" && (
                  <div className="p-3.5 bg-secondary-container/20 rounded-xl border border-secondary/30 space-y-3">
                    <div>
                      <label className="block text-[11px] font-bold text-on-surface mb-1">
                        Hostel name
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Masada Hostels"
                        value={newHostelName}
                        onChange={(e) => setNewHostelName(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-surface-container text-xs text-on-surface bg-surface-container-lowest focus:outline-none focus:border-secondary"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-on-surface mb-1">
                          Campus area
                        </label>
                        <CustomSelect
                          ariaLabel="Campus vicinity"
                          variant="light"
                          value={newCampusVicinity}
                          onChange={setNewCampusVicinity}
                          options={CAMPUS_VICINITY_OPTIONS}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-on-surface mb-1">
                          Address / landmark
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Behind UPSA Main Gate"
                          value={newHostelAddress}
                          onChange={(e) => setNewHostelAddress(e.target.value)}
                          className="w-full p-2.5 rounded-xl border border-surface-container text-xs text-on-surface bg-surface-container-lowest focus:outline-none focus:border-secondary"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleCaptureGps}
                        disabled={capturingGps}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-surface-container hover:border-secondary text-[11px] font-semibold text-on-surface cursor-pointer disabled:opacity-50"
                      >
                        <AppIcon name="my_location" className="text-[14px] text-secondary" />
                        <span>{capturingGps ? "Getting GPS…" : "Use My GPS"}</span>
                      </button>
                      <span className="text-[11px] text-on-surface-variant font-label-mono">
                        {newLatitude && newLongitude
                          ? `${newLatitude}, ${newLongitude}`
                          : "Optional — defaults to selected campus hub"}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Step 2: Room & Rent */}
              <div className="space-y-3 pt-1 border-t border-surface-container">
                <span className="font-label-mono text-[10px] uppercase tracking-wider text-secondary font-bold block pt-2">
                  2 · Room specs &amp; rent
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-on-surface mb-1.5">
                      Room type
                    </label>
                    <CustomSelect
                      ariaLabel="Room Type"
                      variant="light"
                      align="left"
                      menuMinWidth={230}
                      value={roomType}
                      onChange={setRoomType}
                      options={AGENT_ROOM_TYPE_OPTIONS}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-on-surface mb-1.5">
                      Rent (GHS)
                    </label>
                    <input
                      type="number"
                      required
                      placeholder="e.g. 4800"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-surface-container text-xs text-on-surface bg-surface-container-low focus:bg-surface-container-lowest focus:outline-none focus:border-secondary"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-on-surface mb-1.5">
                      Period
                    </label>
                    <CustomSelect
                      ariaLabel="Billing Period"
                      variant="light"
                      align="left"
                      menuMinWidth={210}
                      value={pricePeriod}
                      onChange={setPricePeriod}
                      options={AGENT_PERIOD_OPTIONS}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-on-surface mb-1.5">
                      Beds
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="10"
                      value={capacity}
                      onChange={(e) => setCapacity(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-surface-container text-xs text-on-surface bg-surface-container-low focus:bg-surface-container-lowest focus:outline-none focus:border-secondary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-on-surface mb-1.5">
                      Gender
                    </label>
                    <CustomSelect
                      ariaLabel="Gender Preference"
                      variant="light"
                      align="right"
                      menuMinWidth={200}
                      value={genderPreference}
                      onChange={setGenderPreference}
                      options={AGENT_GENDER_OPTIONS}
                    />
                  </div>
                </div>
              </div>

              {/* Step 3: Tap Amenities & Photos */}
              <div className="space-y-3 pt-1 border-t border-surface-container">
                <span className="font-label-mono text-[10px] uppercase tracking-wider text-secondary font-bold block pt-2">
                  3 · Verified features &amp; photos
                </span>

                <div>
                  <label className="block text-xs font-medium text-on-surface mb-2">
                    Tap verified amenities
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_AMENITIES.map((item) => {
                      const active = selectedAmenities.includes(item.label);
                      return (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => toggleAmenity(item.label)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? "bg-secondary text-on-secondary border-secondary"
                              : "bg-surface-container-low text-on-surface-variant border-surface-container hover:border-outline-variant"
                          }`}
                        >
                          <AppIcon name={item.icon} className="text-[14px]" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    value={customAmenityInput}
                    onChange={(e) => setCustomAmenityInput(e.target.value)}
                    placeholder="Other amenities (comma separated, optional)"
                    className="w-full mt-2 p-2.5 rounded-xl border border-surface-container text-xs text-on-surface bg-surface-container-low focus:bg-surface-container-lowest focus:outline-none focus:border-secondary"
                  />
                </div>

                <PhotoUploadField
                  photos={uploadedPhotos}
                  onChange={setUploadedPhotos}
                  fallbackUrlInput={photoUrlInput}
                  onFallbackUrlChange={setPhotoUrlInput}
                />

                <VideoUploadField
                  videos={uploadedVideos}
                  onChange={setUploadedVideos}
                  fallbackUrlInput={videoUrlInput}
                  onFallbackUrlChange={setVideoUrlInput}
                />

                <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label-mono text-[10px] uppercase tracking-wider text-secondary font-bold">
                      On-site inspection checks
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setInspectedEcgMeter(true);
                        setInspectedWaterFlow(true);
                        setInspectedSecurity(true);
                      }}
                      className="text-[11px] font-semibold text-secondary hover:underline cursor-pointer"
                    >
                      Mark all 3 passed
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <label className="flex items-center gap-2 text-xs text-on-surface cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inspectedEcgMeter}
                        onChange={(e) => setInspectedEcgMeter(e.target.checked)}
                        className="accent-secondary"
                      />
                      <span>ECG prepaid meter</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-on-surface cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inspectedWaterFlow}
                        onChange={(e) => setInspectedWaterFlow(e.target.checked)}
                        className="accent-secondary"
                      />
                      <span>Water flow &amp; tank</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-on-surface cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inspectedSecurity}
                        onChange={(e) => setInspectedSecurity(e.target.checked)}
                        className="accent-secondary"
                      />
                      <span>Locks &amp; gate desk</span>
                    </label>
                  </div>
                  <input
                    type="text"
                    value={inspectionNotes}
                    onChange={(e) => setInspectionNotes(e.target.value)}
                    placeholder="Inspection notes (e.g. Sub-meter tested, steady borehole flow)"
                    className="w-full p-2 rounded-lg border border-surface-container text-xs text-on-surface bg-surface-container-lowest focus:outline-none focus:border-secondary"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 bg-secondary hover:bg-on-secondary-container text-on-secondary rounded-xl text-xs font-bold transition shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {submitting ? "Publishing room…" : "Publish scouted room"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: EDIT ROOM DETAILS                                          */}
      {/* ================================================================= */}
      {editingRoom && (
        <div role="dialog" aria-modal="true" aria-label={`Edit room — ${editingRoom.hostel.name}`} className="fixed inset-0 z-50 bg-primary-container/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 overscroll-contain">
          <div className="bg-surface-container-lowest rounded-t-2xl sm:rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto overscroll-contain p-6 shadow-xl border border-surface-container">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-headline-sm text-base font-bold text-on-surface">
                  Edit room — {editingRoom.hostel.name}
                </h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Update rent, specs, media, or on-site inspection status.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRoom(null)}
                className="p-1.5 rounded-lg hover:bg-surface-container text-on-surface-variant cursor-pointer"
                aria-label="Close"
              >
                <AppIcon name="close" className="text-[18px]" />
              </button>
            </div>

                  <form onSubmit={handleSaveRoomEdit} className="cn-workspace-form space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-on-surface mb-1.5">
                    Room type
                  </label>
                  <CustomSelect
                    ariaLabel="Edit Room Type"
                    variant="light"
                    align="left"
                    menuMinWidth={230}
                    value={editRoomType}
                    onChange={setEditRoomType}
                    options={AGENT_ROOM_TYPE_OPTIONS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-on-surface mb-1.5">
                    Rent (GHS)
                  </label>
                  <input
                    type="number"
                    required
                    value={editPriceInput}
                    onChange={(e) => setEditPriceInput(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-surface-container text-xs font-semibold text-on-surface bg-surface-container-low focus:bg-surface-container-lowest focus:outline-none focus:border-secondary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-on-surface mb-1.5">
                    Period
                  </label>
                  <CustomSelect
                    ariaLabel="Edit Billing Period"
                    variant="light"
                    align="left"
                    menuMinWidth={210}
                    value={editPricePeriod}
                    onChange={setEditPricePeriod}
                    options={AGENT_PERIOD_OPTIONS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-on-surface mb-1.5">
                    Beds
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={editCapacity}
                    onChange={(e) => setEditCapacity(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-surface-container text-xs text-on-surface bg-surface-container-low focus:bg-surface-container-lowest focus:outline-none focus:border-secondary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-on-surface mb-1.5">
                    Gender
                  </label>
                  <CustomSelect
                    ariaLabel="Edit Gender Preference"
                    variant="light"
                    align="right"
                    menuMinWidth={200}
                    value={editGenderPreference}
                    onChange={setEditGenderPreference}
                    options={AGENT_GENDER_OPTIONS}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-on-surface mb-2">
                  Verified amenities
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_AMENITIES.map((item) => {
                    const active = editSelectedAmenities.includes(item.label);
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => toggleEditAmenity(item.label)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? "bg-secondary text-on-secondary border-secondary"
                            : "bg-surface-container-low text-on-surface-variant border-surface-container hover:border-outline-variant"
                        }`}
                      >
                        <AppIcon name={item.icon} className="text-[14px]" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={editCustomAmenityInput}
                  onChange={(e) => setEditCustomAmenityInput(e.target.value)}
                  placeholder="Other amenities (comma separated, optional)"
                  className="w-full mt-2 p-2.5 rounded-xl border border-surface-container text-xs text-on-surface bg-surface-container-low focus:bg-surface-container-lowest focus:outline-none focus:border-secondary"
                />
              </div>

              <PhotoUploadField
                photos={editPhotos}
                onChange={setEditPhotos}
                fallbackUrlInput={editPhotoUrlInput}
                onFallbackUrlChange={setEditPhotoUrlInput}
              />

              <VideoUploadField
                videos={editVideos}
                onChange={setEditVideos}
                fallbackUrlInput={editVideoUrlInput}
                onFallbackUrlChange={setEditVideoUrlInput}
              />

              <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container space-y-2">
                <span className="font-label-mono text-[10px] uppercase tracking-wider text-secondary font-bold block">
                  On-site inspection checks
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="flex items-center gap-2 text-xs text-on-surface cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editInspectedEcgMeter}
                      onChange={(e) => setEditInspectedEcgMeter(e.target.checked)}
                      className="accent-secondary"
                    />
                    <span>ECG prepaid meter</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-on-surface cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editInspectedWaterFlow}
                      onChange={(e) => setEditInspectedWaterFlow(e.target.checked)}
                      className="accent-secondary"
                    />
                    <span>Water flow &amp; tank</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-on-surface cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editInspectedSecurity}
                      onChange={(e) => setEditInspectedSecurity(e.target.checked)}
                      className="accent-secondary"
                    />
                    <span>Locks &amp; gate desk</span>
                  </label>
                </div>
                <input
                  type="text"
                  value={editInspectionNotes}
                  onChange={(e) => setEditInspectionNotes(e.target.value)}
                  placeholder="Inspection notes (optional)"
                  className="w-full p-2 rounded-lg border border-surface-container text-xs text-on-surface bg-surface-container-lowest focus:outline-none focus:border-secondary"
                />
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex-1 py-2.5 bg-secondary hover:bg-on-secondary-container text-on-secondary rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? "Saving changes…" : "Save changes"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingRoom(null)}
                  className="px-4 py-2.5 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-xl text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: DELETE CONFIRMATION                                        */}
      {/* ================================================================= */}
      {confirmDeleteRoom && (
        <div role="dialog" aria-modal="true" aria-label="Delete room listing confirmation" className="fixed inset-0 z-50 bg-primary-container/50 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain">
          <div className="bg-surface-container-lowest rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-surface-container space-y-4">
            <h3 className="font-headline-sm text-base font-bold text-on-surface">
              Delete this room listing?
            </h3>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              This immediately removes{" "}
              <strong className="text-on-surface">
                {confirmDeleteRoom.hostel.name} ({confirmDeleteRoom.roomType})
              </strong>{" "}
              from student search.
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => handleDelete(confirmDeleteRoom.id)}
                className="flex-1 py-2.5 bg-error hover:opacity-90 text-on-error rounded-xl text-xs font-bold cursor-pointer"
              >
                Delete listing
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteRoom(null)}
                className="px-4 py-2.5 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🔔 TOAST */}
      {toastMsg && (
        <div className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-50 bg-primary-container text-on-primary px-4 py-3 rounded-xl shadow-lg flex items-center gap-2 text-xs font-medium">
          <AppIcon name="check_circle" className="text-secondary-fixed text-lg" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
