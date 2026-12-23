"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CampusNestIcon } from "@/components/Logo";
import { formatGHS } from "@/lib/utils";
import { AppIcon } from "@/components/AppIcon";
import { PhotoUploadField } from "@/components/PhotoUploadField";
import { VideoUploadField } from "@/components/VideoUploadField";
import { CustomSelect, SelectOption } from "@/components/CustomSelect";
import { SUPPORT_WHATSAPP_URL } from "@/lib/support-contact";

const MANAGER_ROOM_TYPE_OPTIONS: SelectOption[] = [
  { value: "1-in-a-room (Executive)", label: "1-in-a-room (Executive)", description: "Single occupancy private room", icon: "bed" },
  { value: "2-in-a-room (Self-Contained)", label: "2-in-a-room (Self-Contained)", description: "Shared 2-bed en-suite", icon: "bed" },
  { value: "3-in-a-room (Standard)", label: "3-in-a-room (Standard)", description: "Shared 3-bed student room", icon: "bed" },
  { value: "4-in-a-room (Budget)", label: "4-in-a-room (Budget)", description: "Shared 4-bed economy room", icon: "bed" },
];

const MANAGER_PERIOD_OPTIONS: SelectOption[] = [
  { value: "YEAR", label: "Per year", description: "Full academic year", icon: "event" },
  { value: "SEMESTER", label: "Per semester", description: "Single semester", icon: "timer" },
];

const MANAGER_GENDER_OPTIONS: SelectOption[] = [
  { value: "any", label: "Any / Mixed", description: "Open to all students" },
  { value: "female", label: "Females only", description: "Female residents only" },
  { value: "male", label: "Males only", description: "Male residents only" },
];

type ManagerTab = "matrix" | "checkins" | "audits" | "settlements";
type RoomStatusFilter = "ALL" | "AVAILABLE" | "RESERVED" | "TAKEN";

interface ManagerSession {
  userId: string;
  fullName: string;
  phone: string;
  role: string;
}

interface AgentInfo {
  id: string;
  fullName: string | null;
  phone: string;
}

interface ManagerRoom {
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
  inspectedEcgMeter?: boolean;
  inspectedWaterFlow?: boolean;
  inspectedSecurity?: boolean;
  inspectionNotes?: string | null;
  inspectedAt?: string | null;
  availabilityStatus: "AVAILABLE" | "TAKEN" | "RESERVED";
  source: string;
  lastUpdatedAt: string;
  agent: AgentInfo | null;
  _count?: {
    contactEvents: number;
  };
}

interface ManagedHostel {
  id: string;
  name: string;
  slug: string;
  addressDescription: string;
  campusVicinity: string;
  verificationStatus: string;
  coverImage: string | null;
  momoPayoutAccount?: string | null;
  bankPayoutAccount?: string | null;
  momoNumber?: string | null;
  momoNetwork?: string | null;
  momoAccountName?: string | null;
  bankCode?: string | null;
  bankAccountNumber?: string | null;
  bankAccountName?: string | null;
  rooms: ManagerRoom[];
}

interface BankOption {
  code: string;
  name: string;
}

const MOMO_NETWORK_OPTIONS: SelectOption[] = [
  { value: "MTN", label: "MTN MoMo", description: "024 / 025 / 053 / 054 / 055 / 059" },
  { value: "VOD", label: "Telecel Cash", description: "020 / 050" },
  { value: "ATL", label: "AT Money", description: "026 / 027 / 056 / 057" },
];

interface MyClaimItem {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  ghanaCardNumber: string | null;
  officePhone: string | null;
  momoMerchantName: string | null;
  createdAt: string;
  hostel: {
    id: string;
    name: string;
    campusVicinity: string;
    addressDescription: string;
  };
}

interface HostelSearchMatch {
  id: string;
  name: string;
  campusVicinity: string;
  addressDescription: string;
  alreadyManaged: boolean;
}

interface LedgerEntry {
  id: string;
  hostelId: string;
  reference: string;
  hostelName: string;
  roomLabel: string;
  studentName: string;
  studentTag: string;
  channel: string;
  amount: number;
  status: "HELD_IN_ESCROW" | "CLEARED" | "SWEPT" | "REFUNDED" | "CANCELLED";
  porterPin: string;
  dateLabel: string;
  payoutStatus?: string | null;
  transferReference?: string | null;
}

interface ApiBookingItem {
  id: string;
  hostelId: string;
  reference: string;
  porterPin: string;
  studentName: string | null;
  studentPhone: string;
  term: string;
  rentAmount: number;
  paymentMethod: string;
  escrowStatus: "HELD_IN_ESCROW" | "CLEARED" | "SWEPT" | "REFUNDED" | "CANCELLED";
  payoutStatus?: string | null;
  transferReference?: string | null;
  createdAt: string;
  hostel: { id: string; name: string };
  room: { id: string; roomType: string };
}

const NAV_TABS: {
  id: ManagerTab;
  label: string;
  shortLabel: string;
  icon: string;
}[] = [
  { id: "matrix", label: "Rooms & Beds", shortLabel: "Rooms", icon: "bed" },
  { id: "checkins", label: "Check-Ins", shortLabel: "Check-Ins", icon: "vpn_key" },
  { id: "audits", label: "Inspections & Media", shortLabel: "Inspections", icon: "fact_check" },
  { id: "settlements", label: "Payouts", shortLabel: "Payouts", icon: "account_balance_wallet" },
];

function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return "Good morning";
  if (hr < 17) return "Good afternoon";
  return "Good evening";
}

export default function HostelManagerOperationsCenter() {
  const router = useRouter();

  // Auth & API state
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [manager, setManager] = useState<ManagerSession | null>(null);
  const [hostels, setHostels] = useState<ManagedHostel[]>([]);
  const [myClaims, setMyClaims] = useState<MyClaimItem[]>([]);
  const [selectedHostelId, setSelectedHostelId] = useState<string>("");

  // Navigation & Filters
  const [activeTab, setActiveTab] = useState<ManagerTab>("matrix");
  const [statusFilter, setStatusFilter] = useState<RoomStatusFilter>("ALL");
  const [roomSearch, setRoomSearch] = useState("");
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Porter Desk PIN Verifier
  const [pinQuery, setPinQuery] = useState("");
  const [pinLookupResult, setPinLookupResult] = useState<{
    valid: boolean;
    message: string;
    matchedEntry?: LedgerEntry;
  } | null>(null);

  // Interactive Escrow & Settlement Ledger (loaded from PostgreSQL bookings)
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [ledgerFilter, setLedgerFilter] = useState<"ALL" | "HELD_IN_ESCROW" | "CLEARED" | "SWEPT">("ALL");
  const [ledgerSearch, setLedgerSearch] = useState("");

  // Modals
  const [releaseModalEntry, setReleaseModalEntry] = useState<LedgerEntry | null>(null);
  const [releasePinInput, setReleasePinInput] = useState("");
  const [showAddRoomModal, setShowAddRoomModal] = useState(false);
  const [showClaimModal, setShowClaimModal] = useState(false);
  const [showSweepModal, setShowSweepModal] = useState(false);
  const [editingRoom, setEditingRoom] = useState<ManagerRoom | null>(null);
  const [editRoomType, setEditRoomType] = useState("2-in-a-room (Self-Contained)");
  const [editPriceInput, setEditPriceInput] = useState("");
  const [editPricePeriod, setEditPricePeriod] = useState<"YEAR" | "SEMESTER">("YEAR");
  const [editCapacity, setEditCapacity] = useState("2");
  const [editGenderInput, setEditGenderInput] = useState("any");
  const [editAmenitiesInput, setEditAmenitiesInput] = useState("");
  const [editPhotos, setEditPhotos] = useState<string[]>([]);
  const [editPhotoInput, setEditPhotoInput] = useState("");
  const [editVideos, setEditVideos] = useState<string[]>([]);
  const [editVideoInput, setEditVideoInput] = useState("");
  const [editInspectedEcgMeter, setEditInspectedEcgMeter] = useState(false);
  const [editInspectedWaterFlow, setEditInspectedWaterFlow] = useState(false);
  const [editInspectedSecurity, setEditInspectedSecurity] = useState(false);
  const [editInspectionNotes, setEditInspectionNotes] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Sweep & structured payout form
  const [banks, setBanks] = useState<BankOption[]>([]);
  const [sweepRail, setSweepRail] = useState<"MTN MoMo" | "GCB Bank Transfer" | "Telecel Cash">("MTN MoMo");
  const [sweepAmount, setSweepAmount] = useState("");
  const [momoTillLabel, setMomoTillLabel] = useState("Not configured");
  const [bankAcctLabel, setBankAcctLabel] = useState("Not configured");
  const [momoNumberInput, setMomoNumberInput] = useState("");
  const [momoNetworkInput, setMomoNetworkInput] = useState<"MTN" | "VOD" | "ATL">("MTN");
  const [momoAccountNameInput, setMomoAccountNameInput] = useState("");
  const [bankCodeInput, setBankCodeInput] = useState("");
  const [bankAccountNumberInput, setBankAccountNumberInput] = useState("");
  const [bankAccountNameInput, setBankAccountNameInput] = useState("");
  const [editingRails, setEditingRails] = useState(false);

  // Add Room form state
  const [submittingRoom, setSubmittingRoom] = useState(false);
  const [roomTypeInput, setRoomTypeInput] = useState("2-in-a-room (Self-Contained)");
  const [priceInput, setPriceInput] = useState("");
  const [periodInput, setPeriodInput] = useState<"YEAR" | "SEMESTER">("YEAR");
  const [capacityInput, setCapacityInput] = useState("2");
  const [genderInput, setGenderInput] = useState("any");
  const [amenitiesInput, setAmenitiesInput] = useState("Self-Contained, AC, Water Flow 24/7, Study Desk");
  const [uploadedPhotos, setUploadedPhotos] = useState<string[]>([]);
  const [photoInput, setPhotoInput] = useState("");
  const [uploadedVideos, setUploadedVideos] = useState<string[]>([]);
  const [videoInput, setVideoInput] = useState("");
  const [addInspectedEcgMeter, setAddInspectedEcgMeter] = useState(true);
  const [addInspectedWaterFlow, setAddInspectedWaterFlow] = useState(true);
  const [addInspectedSecurity, setAddInspectedSecurity] = useState(true);
  const [addInspectionNotes, setAddInspectionNotes] = useState("");

  // Option C Onboarding Modal state (Invite Code + Admin Verification Request)
  const [claimModalTab, setClaimModalTab] = useState<"invite" | "review">("invite");
  const [inviteCodeInput, setInviteCodeInput] = useState("");
  const [redeemingCode, setRedeemingCode] = useState(false);
  const [claimModalError, setClaimModalError] = useState<string | null>(null);

  const [hostelSearchQuery, setHostelSearchQuery] = useState("");
  const [searchingHostel, setSearchingHostel] = useState(false);
  const [searchMatches, setSearchMatches] = useState<HostelSearchMatch[] | null>(null);
  const [selectedReviewHostelId, setSelectedReviewHostelId] = useState("");
  const [ghanaCardInput, setGhanaCardInput] = useState("");
  const [officePhoneInput, setOfficePhoneInput] = useState("");
  const [momoNameInput, setMomoNameInput] = useState("");
  const [proofNotesInput, setProofNotesInput] = useState("");
  const [submittingClaim, setSubmittingClaim] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  // Load manager overview from PostgreSQL
  const loadManagerData = useCallback(async () => {
    try {
      const authRes = await fetch("/api/auth/me");
      const authData = await authRes.json();
      if (!authData.user) {
        router.push("/login");
        return;
      }

      const res = await fetch("/api/manager/overview");
      if (res.status === 401 || res.status === 403) {
        setAuthError(
          `You are currently signed in as ${authData.user.role}. Please sign in with a Hostel Manager account to open this portal.`
        );
        setLoading(false);
        return;
      }

      const data = await res.json();
      if (data.success) {
        setManager(data.manager);
        setHostels(data.hostels || []);
        setMyClaims(data.claims || []);
        setBanks(data.banks || []);
        if (data.hostels?.length > 0) {
          setSelectedHostelId((prev) => prev || data.hostels[0].id);
        }

        const apiBookings: ApiBookingItem[] = data.bookings || [];
        const dbLedger: LedgerEntry[] = apiBookings.map((b) => ({
          id: b.id,
          hostelId: b.hostelId,
          reference: b.reference,
          hostelName: b.hostel?.name || "Managed Hostel",
          roomLabel: b.room?.roomType || "Room Unit",
          studentName: b.studentName || "CampusNest Student",
          studentTag: `${b.studentPhone} • ${
            b.term === "semester" ? "1st Semester" : "Full Year"
          }`,
          channel: b.paymentMethod,
          amount: b.rentAmount,
          status: b.escrowStatus,
          porterPin: b.porterPin,
          payoutStatus: b.payoutStatus,
          transferReference: b.transferReference,
          dateLabel: new Date(b.createdAt).toLocaleDateString("en-GH", {
            day: "numeric",
            month: "short",
          }),
        }));
        setLedger(dbLedger);

        const initialHostel: ManagedHostel | undefined =
          data.hostels?.[0];
        if (initialHostel) {
          setMomoTillLabel(initialHostel.momoPayoutAccount || "Not configured");
          setBankAcctLabel(initialHostel.bankPayoutAccount || "Not configured");
          setMomoNumberInput(initialHostel.momoNumber || "");
          if (initialHostel.momoNetwork === "MTN" || initialHostel.momoNetwork === "VOD" || initialHostel.momoNetwork === "ATL") {
            setMomoNetworkInput(initialHostel.momoNetwork);
          }
          setMomoAccountNameInput(initialHostel.momoAccountName || "");
          setBankCodeInput(initialHostel.bankCode || "");
          setBankAccountNumberInput(initialHostel.bankAccountNumber || "");
          setBankAccountNameInput(initialHostel.bankAccountName || "");
        }
      }
    } catch (err) {
      console.error("Failed to load manager portal:", err);
      setAuthError("Could not connect to server. Please refresh.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!active) return;
      await loadManagerData();
    }
    void init();
    return () => {
      active = false;
    };
  }, [loadManagerData]);

  const selectedHostel = useMemo(() => {
    return hostels.find((h) => h.id === selectedHostelId) || hostels[0] || null;
  }, [hostels, selectedHostelId]);

  const hostelRooms = useMemo(() => {
    return selectedHostel?.rooms || [];
  }, [selectedHostel]);

  const filteredRooms = useMemo(() => {
    return hostelRooms.filter((room) => {
      const matchesStatus =
        statusFilter === "ALL" || room.availabilityStatus === statusFilter;
      const matchesSearch =
        !roomSearch.trim() ||
        room.roomType.toLowerCase().includes(roomSearch.toLowerCase()) ||
        room.amenities.some((a) => a.toLowerCase().includes(roomSearch.toLowerCase()));
      return matchesStatus && matchesSearch;
    });
  }, [hostelRooms, statusFilter, roomSearch]);

  const hostelLedger = useMemo(() => {
    if (!selectedHostel) return ledger;
    return ledger.filter((l) => l.hostelId === selectedHostel.id);
  }, [ledger, selectedHostel]);

  const clearedBalance = useMemo(() => {
    return hostelLedger
      .filter((l) => l.status === "CLEARED")
      .reduce((acc, l) => acc + l.amount, 0);
  }, [hostelLedger]);

  const totalSwept = useMemo(() => {
    return hostelLedger
      .filter((l) => l.status === "SWEPT")
      .reduce((acc, l) => acc + l.amount, 0);
  }, [hostelLedger]);

  const kpis = useMemo(() => {
    const totalBeds = hostelRooms.reduce((acc, r) => acc + (r.capacity || 1), 0);
    const occupiedOrReservedBeds = hostelRooms.reduce((acc, r) => {
      const cap = r.capacity || 1;
      const free = r.availableBeds ?? (r.availabilityStatus === "AVAILABLE" ? cap : 0);
      return acc + Math.max(0, cap - free);
    }, 0);
    const availableUnits = hostelRooms.filter((r) => r.availabilityStatus === "AVAILABLE").length;
    const totalInquiries = hostelRooms.reduce((acc, r) => acc + (r._count?.contactEvents || 0), 0);

    const propertyEscrowHeld = hostelLedger
      .filter((l) => l.status === "HELD_IN_ESCROW")
      .reduce((acc, l) => acc + l.amount, 0);
    const pendingCheckinsCount = hostelLedger.filter((l) => l.status === "HELD_IN_ESCROW").length;

    const occupancyPct =
      totalBeds > 0 ? Math.round((occupiedOrReservedBeds / totalBeds) * 100) : 0;

    return {
      totalBeds,
      occupiedOrReservedBeds,
      availableUnits,
      totalInquiries,
      propertyEscrowHeld,
      pendingCheckinsCount,
      occupancyPct,
    };
  }, [hostelRooms, hostelLedger]);

  const filteredLedger = useMemo(() => {
    return hostelLedger.filter((item) => {
      const matchesStatus = ledgerFilter === "ALL" || item.status === ledgerFilter;
      const matchesQuery =
        !ledgerSearch.trim() ||
        item.studentName.toLowerCase().includes(ledgerSearch.toLowerCase()) ||
        item.reference.toLowerCase().includes(ledgerSearch.toLowerCase()) ||
        item.porterPin.toLowerCase().includes(ledgerSearch.toLowerCase()) ||
        item.roomLabel.toLowerCase().includes(ledgerSearch.toLowerCase());
      return matchesStatus && matchesQuery;
    });
  }, [hostelLedger, ledgerFilter, ledgerSearch]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  };

  const handleUpdateRoomStatus = async (
    roomId: string,
    newStatus: "AVAILABLE" | "TAKEN" | "RESERVED"
  ) => {
    try {
      const res = await fetch(`/api/agent/listings/${roomId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ availabilityStatus: newStatus }),
      });
      const data = await res.json();
      if (data.success) {
        setHostels((prev) =>
          prev.map((h) => ({
            ...h,
            rooms: h.rooms.map((r) =>
              r.id === roomId
                ? { ...r, availabilityStatus: newStatus, lastUpdatedAt: new Date().toISOString() }
                : r
            ),
          }))
        );
        const label =
          newStatus === "AVAILABLE"
            ? "Room is now live on student search."
            : newStatus === "RESERVED"
            ? "Room marked as reserved."
            : "Room marked as taken and hidden from public listings.";
        showToast(label);
      }
    } catch {
      showToast("Couldn't update room status. Please try again.");
    }
  };

  const handleBumpRoom = async (roomId: string) => {
    try {
      const res = await fetch(`/api/agent/listings/${roomId}/bump`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.success) {
        setHostels((prev) =>
          prev.map((h) => ({
            ...h,
            rooms: h.rooms.map((r) =>
              r.id === roomId
                ? { ...r, availabilityStatus: "AVAILABLE", lastUpdatedAt: new Date().toISOString() }
                : r
            ),
          }))
        );
        showToast("Listing refreshed at the top of UPSA search.");
      }
    } catch {
      showToast("Couldn't refresh listing right now.");
    }
  };

  const parseManagerMediaAndAmenities = (
    amenitiesRaw: string,
    photosList: string[],
    photoFallback: string,
    videosList: string[],
    videoFallback: string
  ) => {
    const amenities = amenitiesRaw
      .split(",")
      .map((a) => a.trim())
      .filter(Boolean);
    const photos = [
      ...photosList,
      ...(photoFallback.trim() ? [photoFallback.trim()] : []),
    ];
    if (photos.length === 0) {
      photos.push(
        selectedHostel?.coverImage ||
          "/images/hostels/photo-1555854877-bab0e564b8d5.jpg"
      );
    }
    const videos = [
      ...videosList,
      ...(videoFallback.trim() ? [videoFallback.trim()] : []),
    ].slice(0, 4);
    return { amenities, photos, videos };
  };

  const openEditRoomModal = (room: ManagerRoom) => {
    setEditingRoom(room);
    setEditRoomType(room.roomType);
    setEditPriceInput(room.price.toString());
    setEditPricePeriod((room.pricePeriod as "YEAR" | "SEMESTER") || "YEAR");
    setEditCapacity(String(room.capacity || 1));
    setEditGenderInput(room.genderPreference || "any");
    setEditAmenitiesInput((room.amenities || []).join(", "));
    setEditPhotos(room.photos || []);
    setEditPhotoInput("");
    setEditVideos(room.videos || []);
    setEditVideoInput("");
    setEditInspectedEcgMeter(Boolean(room.inspectedEcgMeter));
    setEditInspectedWaterFlow(Boolean(room.inspectedWaterFlow));
    setEditInspectedSecurity(Boolean(room.inspectedSecurity));
    setEditInspectionNotes(room.inspectionNotes || "");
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
      showToast("Beds must be between 1 and 10.");
      return;
    }

    const { amenities, photos, videos } = parseManagerMediaAndAmenities(
      editAmenitiesInput,
      editPhotos,
      editPhotoInput,
      editVideos,
      editVideoInput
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
          genderPreference: editGenderInput,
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
        setHostels((prev) =>
          prev.map((h) => ({
            ...h,
            rooms: h.rooms.map((r) =>
              r.id === editingRoom.id
                ? {
                    ...r,
                    ...data.room,
                    agent: r.agent,
                    _count: r._count,
                  }
                : r
            ),
          }))
        );
        showToast("Room details & inspection checks saved.");
        setEditingRoom(null);
      } else {
        showToast(data.error || "Couldn't save room updates.");
      }
    } catch {
      showToast("Couldn't save room updates.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHostel) return;
    setSubmittingRoom(true);
    try {
      const { amenities, photos, videos } = parseManagerMediaAndAmenities(
        amenitiesInput,
        uploadedPhotos,
        photoInput,
        uploadedVideos,
        videoInput
      );

      const res = await fetch("/api/agent/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hostelId: selectedHostel.id,
          roomType: roomTypeInput,
          price: priceInput,
          pricePeriod: periodInput,
          capacity: capacityInput,
          genderPreference: genderInput,
          amenities,
          photos,
          videos,
          inspectedEcgMeter: addInspectedEcgMeter,
          inspectedWaterFlow: addInspectedWaterFlow,
          inspectedSecurity: addInspectedSecurity,
          inspectionNotes: addInspectionNotes.trim() || null,
        }),
      });
      const data = await res.json();
      if (data.success && data.room) {
        setHostels((prev) =>
          prev.map((h) =>
            h.id === selectedHostel.id
              ? { ...h, rooms: [...h.rooms, data.room] }
              : h
          )
        );
        setShowAddRoomModal(false);
        setPriceInput("");
        setUploadedPhotos([]);
        setPhotoInput("");
        setUploadedVideos([]);
        setVideoInput("");
        setAddInspectionNotes("");
        showToast("Room added to your hostel.");
      } else {
        showToast(data.error || "Could not add room.");
      }
    } catch {
      showToast("Network error while saving room.");
    } finally {
      setSubmittingRoom(false);
    }
  };

  const openOnboardingModal = (tab: "invite" | "review" = "invite") => {
    setClaimModalTab(tab);
    setClaimModalError(null);
    setShowClaimModal(true);
  };

  const handleRedeemInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCodeInput.trim()) return;
    setClaimModalError(null);
    setRedeemingCode(true);
    try {
      const res = await fetch("/api/manager/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "redeem_invite",
          inviteCode: inviteCodeInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setClaimModalError(data.error || "Could not verify code.");
        return;
      }
      await loadManagerData();
      if (data.hostel?.id) setSelectedHostelId(data.hostel.id);
      setInviteCodeInput("");
      setShowClaimModal(false);
      showToast(`${data.hostel?.name || "Hostel"} linked to your manager account!`);
    } catch {
      setClaimModalError("Network error while verifying onboarding code.");
    } finally {
      setRedeemingCode(false);
    }
  };

  const handleSearchHostelForClaim = async () => {
    if (hostelSearchQuery.trim().length < 3) {
      setClaimModalError("Type at least 3 letters of your hostel name to search.");
      return;
    }
    setClaimModalError(null);
    setSearchingHostel(true);
    try {
      const res = await fetch("/api/manager/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "search_hostel",
          query: hostelSearchQuery.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setClaimModalError(data.error || "Search failed.");
        return;
      }
      setSearchMatches(data.matches || []);
      const firstOpen = (data.matches || []).find(
        (m: HostelSearchMatch) => !m.alreadyManaged
      );
      setSelectedReviewHostelId(firstOpen ? firstOpen.id : "");
    } catch {
      setClaimModalError("Network error while searching hostels.");
    } finally {
      setSearchingHostel(false);
    }
  };

  const handleSubmitClaimReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReviewHostelId) {
      setClaimModalError("Please search and select your unclaimed hostel first.");
      return;
    }
    setClaimModalError(null);
    setSubmittingClaim(true);
    try {
      const res = await fetch("/api/manager/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "request_claim",
          hostelId: selectedReviewHostelId,
          ghanaCardNumber: ghanaCardInput,
          officePhone: officePhoneInput,
          momoMerchantName: momoNameInput,
          proofNotes: proofNotesInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setClaimModalError(data.error || "Could not submit claim.");
        return;
      }
      await loadManagerData();
      setShowClaimModal(false);
      setHostelSearchQuery("");
      setSearchMatches(null);
      setSelectedReviewHostelId("");
      setGhanaCardInput("");
      setOfficePhoneInput("");
      setMomoNameInput("");
      setProofNotesInput("");
      showToast("Ownership review submitted! CampusNest Admin will verify and approve.");
    } catch {
      setClaimModalError("Network error while submitting ownership claim.");
    } finally {
      setSubmittingClaim(false);
    }
  };

  const handleVerifyPorterPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pinQuery.trim().toUpperCase();
    if (!cleaned) return;

    try {
      const res = await fetch("/api/manager/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify_pin", query: cleaned }),
      });
      const data = await res.json();

      if (!res.ok) {
        setPinLookupResult({
          valid: false,
          message: data.error || "Failed to look up booking reference.",
        });
        return;
      }

      if (data.found && data.booking) {
        const b: ApiBookingItem = data.booking;
        const matched: LedgerEntry = {
          id: b.id,
          hostelId: b.hostelId,
          reference: b.reference,
          hostelName: b.hostel?.name || "Managed Hostel",
          roomLabel: b.room?.roomType || "Room Unit",
          studentName: b.studentName || "CampusNest Student",
          studentTag: `${b.studentPhone} • ${
            b.term === "semester" ? "1st Semester" : "Full Year"
          }`,
          channel: b.paymentMethod,
          amount: b.rentAmount,
          status: b.escrowStatus,
          porterPin: b.porterPin,
          dateLabel: new Date(b.createdAt).toLocaleDateString("en-GH", {
            day: "numeric",
            month: "short",
          }),
        };
        setPinLookupResult({
          valid: true,
          message: `${matched.studentName} paid ${formatGHS(matched.amount)} via ${matched.channel} for ${matched.roomLabel}.`,
          matchedEntry: matched,
        });
      } else {
        setPinLookupResult({
          valid: false,
          message:
            data.message ||
            "No pass matched that booking reference. Ask the student for their CN-UPSA reference code.",
        });
      }
    } catch {
      setPinLookupResult({
        valid: false,
        message: "Network error while checking booking reference.",
      });
    }
  };

  const handleAuthorizeRelease = async (entry: LedgerEntry) => {
    if (!releasePinInput.trim()) {
      showToast("Enter the student's Porter PIN before releasing escrow.");
      return;
    }
    try {
      const res = await fetch("/api/manager/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "release_escrow",
          bookingId: entry.id,
          porterPin: releasePinInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not release escrow funds.");
        return;
      }
      await loadManagerData();
      setReleaseModalEntry(null);
      setReleasePinInput("");
      setPinLookupResult(null);
      showToast(
        `Key handoff confirmed — ${formatGHS(entry.amount)} is now ready for payout.`
      );
    } catch {
      showToast("Network error while confirming key handoff.");
    }
  };

  const handleExecuteSweep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHostel) return;
    const amt = Number(sweepAmount) || clearedBalance;
    if (amt <= 0 || amt > clearedBalance) {
      showToast("Enter an amount within your available balance.");
      return;
    }

    try {
      const res = await fetch("/api/manager/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sweep_payout",
          hostelId: selectedHostel.id,
          rail: sweepRail,
          amount: amt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not process payout.");
        return;
      }
      await loadManagerData();
      setShowSweepModal(false);
      setSweepAmount("");
      showToast(
        `${formatGHS(data.sweptAmount || amt)} sent to ${sweepRail}.`
      );
    } catch {
      showToast("Network error while withdrawing funds.");
    }
  };

  const handleToggleEditRails = async () => {
    if (!editingRails) {
      setEditingRails(true);
      return;
    }
    if (!selectedHostel) {
      setEditingRails(false);
      return;
    }
    try {
      const res = await fetch("/api/manager/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_payout_accounts",
          hostelId: selectedHostel.id,
          momoNumber: momoNumberInput.trim(),
          momoNetwork: momoNetworkInput,
          momoAccountName: momoAccountNameInput.trim(),
          bankCode: bankCodeInput,
          bankAccountNumber: bankAccountNumberInput.trim(),
          bankAccountName: bankAccountNameInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not save payout accounts.");
        return;
      }
      if (data.hostel?.momoPayoutAccount) {
        setMomoTillLabel(data.hostel.momoPayoutAccount);
      }
      if (data.hostel?.bankPayoutAccount) {
        setBankAcctLabel(data.hostel.bankPayoutAccount);
      }
      setEditingRails(false);
      showToast("Structured payout accounts saved to your hostel profile.");
    } catch {
      showToast("Network error while saving payout accounts.");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <div className="text-center space-y-3">
          <AppIcon name="progress_activity" className="text-3xl text-secondary animate-spin" />
          <p className="text-xs font-medium text-on-surface-variant">
            Opening your hostel dashboard…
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
            Hostel Manager sign-in required
          </h1>
          <p className="text-sm text-on-surface-variant leading-relaxed">{authError}</p>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              href="/login"
              className="flex-1 py-2.5 px-4 rounded-xl bg-secondary text-on-secondary text-xs font-semibold hover:bg-on-secondary-container transition text-center"
            >
              Sign in as Manager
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

  return (
    <div className="bg-surface font-body-md text-on-surface antialiased min-h-screen flex selection:bg-secondary-container">
      {/* ================================================================= */}
      {/* CALM SIDEBAR NAVIGATION                                           */}
      {/* ================================================================= */}
      <aside className="fixed left-0 top-0 h-full w-64 bg-surface-container-lowest z-40 hidden lg:flex flex-col border-r border-surface-container">
        {/* Aligned 64px Top Brand Area (matches main top header height & border) */}
        <div className="h-16 px-5 border-b border-surface-container flex items-center shrink-0">
          <Link href="/" className="flex items-center gap-2.5">
            <CampusNestIcon className="w-8 h-8 shrink-0" />
            <div className="flex flex-col">
              <span className="font-headline-sm text-[15px] text-on-surface font-extrabold tracking-tight leading-none">
                Campus<span className="text-secondary">Nest</span>
              </span>
              <span className="font-label-mono text-[10px] uppercase tracking-wider text-on-surface-variant font-semibold mt-1 leading-none">
                Hostel Manager
              </span>
            </div>
          </Link>
        </div>

        {/* Navigation Bars (equal 16px side margins & consistent 6px vertical rhythm) */}
                <nav className="cn-manager-nav flex-1 px-4 py-5 flex flex-col gap-1.5 overflow-y-auto">
          {NAV_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13.5px] border transition-all duration-200 text-left cursor-pointer ${
                  active
                    ? "bg-secondary-container/35 text-on-surface font-semibold border-secondary/25 shadow-xs"
                    : "border-transparent text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface font-medium"
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-secondary" />
                )}
                <div className="flex items-center gap-3 min-w-0">
                  <AppIcon name={tab.icon} className={`text-[19px] shrink-0 transition-transform duration-200 ${ active ? "text-secondary scale-105" : "text-outline" }`} />
                  <span className="truncate">{tab.label}</span>
                </div>
                {tab.id === "checkins" && kpis.pendingCheckinsCount > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                      active
                        ? "bg-secondary text-on-secondary"
                        : "bg-tertiary-fixed text-on-tertiary-fixed"
                    }`}
                  >
                    {kpis.pendingCheckinsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Docked Support & Sign Out */}
        <div className="px-4 pt-4 pb-5 border-t border-surface-container space-y-2.5 shrink-0">
          <div className="px-3.5 py-3 rounded-xl bg-surface-container-low border border-surface-container space-y-1">
            <p className="text-[11px] font-semibold text-on-surface">
              Porter support desk
            </p>
            <p className="font-label-mono text-xs font-semibold text-secondary">
              +233 (0)30 221 3820
            </p>
            <p className="text-[11px] text-on-surface-variant leading-snug">
              Call anytime if a student needs help at check-in.
            </p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13.5px] font-medium text-on-surface-variant hover:bg-error-container/50 hover:text-on-error-container transition-colors text-left cursor-pointer"
          >
            <AppIcon name="logout" className="text-[19px] text-outline" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* ================================================================= */}
      {/* MAIN CONTENT SHELL                                                */}
      {/* ================================================================= */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
      <header className="cn-workspace-header bg-surface-container-lowest/90 backdrop-blur-md border-b border-surface-container sticky top-0 z-30">
          <div className="px-5 sm:px-8 lg:px-10 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Link href="/" className="lg:hidden shrink-0">
                <CampusNestIcon className="w-7 h-7" />
              </Link>

              {/* Property Selector */}
              <div className="flex items-center gap-2 min-w-0">
                {hostels.length > 0 ? (
                  <CustomSelect
                    ariaLabel="Select Property"
                    variant="toolbar-light"
                    leadingIcon="apartment"
                    align="left"
                    menuMinWidth={290}
                    value={selectedHostel?.id || ""}
                    onChange={(nextId) => {
                      setSelectedHostelId(nextId);
                      const nextH = hostels.find((h) => h.id === nextId);
                      if (nextH) {
                        setMomoTillLabel(nextH.momoPayoutAccount || "Not configured");
                        setBankAcctLabel(nextH.bankPayoutAccount || "Not configured");
                        setMomoNumberInput(nextH.momoNumber || "");
                        setMomoNetworkInput(
                          nextH.momoNetwork === "VOD" || nextH.momoNetwork === "ATL"
                            ? nextH.momoNetwork
                            : "MTN"
                        );
                        setMomoAccountNameInput(nextH.momoAccountName || "");
                        setBankCodeInput(nextH.bankCode || "");
                        setBankAccountNumberInput(nextH.bankAccountNumber || "");
                        setBankAccountNameInput(nextH.bankAccountName || "");
                      }
                    }}
                    options={hostels.map((h) => ({
                      value: h.id,
                      label: h.name,
                      description: h.campusVicinity,
                      badge: h.verificationStatus === "VERIFIED" ? "Verified" : undefined,
                      icon: "apartment",
                    }))}
                    buttonClassName="max-w-[220px] sm:max-w-[300px]"
                  />
                ) : (
                  <div className="flex items-center gap-2 bg-surface-container-low px-3 py-1.5 rounded-xl border border-surface-container min-w-0">
                    <AppIcon name="apartment" className="text-[17px] text-secondary shrink-0" />
                    <span className="text-xs font-medium text-on-surface-variant">
                      No property linked
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => openOnboardingModal("invite")}
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer shrink-0"
                >
                  <AppIcon name="add" className="text-[15px]" />
                  <span>Link hostel</span>
                </button>
              </div>
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-3 shrink-0">
              <Link
                href="/"
                className="text-xs font-medium text-on-surface-variant hover:text-secondary transition-colors px-2 py-1"
              >
                View public site
              </Link>

              <div className="hidden md:flex items-center gap-2.5 pl-3 border-l border-surface-container">
                <div className="w-8 h-8 rounded-full bg-primary-container text-secondary-fixed flex items-center justify-center text-xs font-semibold">
                  {getInitials(manager?.fullName || "HM")}
                </div>
                <div className="leading-tight">
                  <p className="text-xs font-semibold text-on-surface">
                    {manager?.fullName || "Hostel Manager"}
                  </p>
                  <p className="font-label-mono text-[11px] text-on-surface-variant">{manager?.phone}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="lg:hidden px-3 py-1.5 rounded-xl border border-surface-container text-xs font-medium text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
              >
                Sign out
              </button>
            </div>
          </div>

          {/* Mobile Tab Bar */}
          <div className="cn-manager-mobile-nav lg:hidden px-5 pb-3 overflow-x-auto">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-surface-container-low border border-surface-container">
              {NAV_TABS.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs whitespace-nowrap transition-all duration-200 cursor-pointer ${
                      active
                        ? "bg-surface-container-lowest text-on-surface font-semibold shadow-xs border border-surface-container"
                        : "text-on-surface-variant hover:text-on-surface font-medium border border-transparent"
                    }`}
                  >
                    <AppIcon
                      name={tab.icon}
                      className={`text-[15px] ${active ? "text-secondary" : "text-outline"}`}
                    />
                    <span>{tab.shortLabel}</span>
                    {active && (
                      <span className="h-1.5 w-1.5 rounded-full bg-secondary" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        {/* Main Workspace Canvas */}
      <main className="cn-workspace cn-manager-workspace px-5 py-7 sm:px-8 sm:py-8 lg:px-10 space-y-7 max-w-[1360px] w-full mx-auto">
          {/* Natural Page Header (Sits directly on canvas without heavy enclosing box) */}
          <div className="cn-workspace-intro flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="font-headline-md text-2xl sm:text-[26px] font-bold text-on-surface tracking-tight">
                  {getGreeting()}, {manager?.fullName?.split(" ")[0] || "Manager"}
                </h1>
                {selectedHostel?.verificationStatus === "VERIFIED" && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-secondary-container/40 text-on-secondary-container border border-secondary/20 text-[11px] font-semibold">
                    <AppIcon name="verified" className="text-[13px]" />
                    Verified hostel
                  </span>
                )}
              </div>
              <p className="text-sm text-on-surface-variant">
                {selectedHostel
                  ? `${selectedHostel.name} · ${selectedHostel.addressDescription}`
                  : "Link your hostel below to manage beds, check-ins, and MoMo payouts."}
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab("checkins")}
                className="px-4 py-2.5 rounded-xl bg-surface-container-lowest hover:bg-surface-container-low border border-surface-container text-xs font-semibold text-on-surface flex items-center gap-2 transition-colors cursor-pointer shadow-[0_1px_2px_rgba(11,28,48,0.04)]"
              >
                <AppIcon name="vpn_key" className="text-[16px] text-secondary" />
                <span>Check Porter PIN</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddRoomModal(true)}
                disabled={!selectedHostel}
                className="px-4 py-2.5 rounded-xl bg-secondary hover:bg-on-secondary-container text-on-secondary text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                <AppIcon name="add" className="text-[16px]" />
                <span>Add room</span>
              </button>
            </div>
          </div>

          {/* Clean 4-Metric Row (Airy padding, soft 1px border, zero loud micro-badges) */}
          <section className="cn-manager-stats grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container shadow-[0_1px_2px_rgba(11,28,48,0.04)] flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between text-on-surface-variant">
                <span className="text-xs font-medium">Bed occupancy</span>
                <AppIcon name="hotel" className="text-[18px] text-outline" />
              </div>
              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-headline-md text-2xl font-bold text-on-surface tabular-nums">
                    {kpis.occupiedOrReservedBeds}
                  </span>
                  <span className="text-xs text-on-surface-variant">
                    of {kpis.totalBeds} beds ({kpis.occupancyPct}%)
                  </span>
                </div>
                <div className="w-full bg-surface-container h-1.5 rounded-full mt-3 overflow-hidden">
                  <div
                    className="bg-secondary h-full rounded-full transition-all"
                    style={{ width: `${kpis.occupancyPct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container shadow-[0_1px_2px_rgba(11,28,48,0.04)] flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between text-on-surface-variant">
                <span className="text-xs font-medium">Held in escrow</span>
                <AppIcon name="lock_clock" className="text-[18px] text-on-tertiary-container" />
              </div>
              <div>
                <div className="font-headline-md text-2xl font-bold text-on-surface tabular-nums">
                  {formatGHS(kpis.propertyEscrowHeld)}
                </div>
                <p className="text-xs text-on-surface-variant mt-1">
                  {kpis.pendingCheckinsCount} awaiting key handoff
                </p>
              </div>
            </div>

            <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container shadow-[0_1px_2px_rgba(11,28,48,0.04)] flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between text-on-surface-variant">
                <span className="text-xs font-medium">Ready to withdraw</span>
                <AppIcon name="payments" className="text-[18px] text-secondary" />
              </div>
              <div>
                <div className="font-headline-md text-2xl font-bold text-secondary tabular-nums">
                  {formatGHS(clearedBalance)}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSweepAmount(clearedBalance.toString());
                    setShowSweepModal(true);
                  }}
                  className="text-xs font-medium text-secondary hover:underline mt-1 cursor-pointer"
                >
                  Withdraw to MoMo or bank →
                </button>
              </div>
            </div>

            <div className="bg-surface-container-lowest rounded-2xl p-5 border border-surface-container shadow-[0_1px_2px_rgba(11,28,48,0.04)] flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between text-on-surface-variant">
                <span className="text-xs font-medium">Student inquiries</span>
                <AppIcon name="chat_bubble_outline" className="text-[18px] text-outline" />
              </div>
              <div>
                <div className="font-headline-md text-2xl font-bold text-on-surface tabular-nums">
                  {kpis.totalInquiries}
                </div>
                <p className="text-xs text-on-surface-variant mt-1">
                  {kpis.availableUnits} room{kpis.availableUnits === 1 ? "" : "s"} currently listed
                </p>
              </div>
            </div>
          </section>

          {/* Pending / Recent Ownership Claims Status */}
          {myClaims.some((c) => c.status !== "APPROVED") && (
            <section className="bg-surface-container-lowest rounded-2xl p-4 sm:p-5 border border-tertiary-fixed-dim/60 shadow-[0_1px_2px_rgba(11,28,48,0.04)] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                  <AppIcon name="hourglass_top" className="text-[17px] text-on-tertiary-container" />
                  Ownership verification status
                </span>
              </div>
              <div className="space-y-2">
                {myClaims
                  .filter((c) => c.status !== "APPROVED")
                  .map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-surface-container-low text-xs"
                    >
                      <div>
                        <span className="font-semibold text-on-surface">
                          {c.hostel.name}
                        </span>
                        <span className="text-on-surface-variant ml-2">
                          ({c.hostel.campusVicinity})
                        </span>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium self-start sm:self-auto ${
                          c.status === "PENDING"
                            ? "bg-tertiary-fixed/70 text-on-tertiary-fixed-variant border border-tertiary-fixed-dim/60"
                            : "bg-error-container/60 text-on-error-container"
                        }`}
                      >
                        {c.status === "PENDING"
                          ? "Awaiting Admin verification"
                          : "Not approved"}
                      </span>
                    </div>
                  ))}
              </div>
            </section>
          )}

          {hostels.length === 0 ? (
            <section className="bg-surface-container-lowest rounded-2xl p-10 text-center border border-surface-container shadow-[0_1px_2px_rgba(11,28,48,0.04)] space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-secondary-container/40 text-secondary flex items-center justify-center mx-auto">
                <AppIcon name="vpn_key" className="text-2xl" />
              </div>
              <h2 className="font-headline-sm text-lg font-bold text-on-surface">
                Link your hostel property
              </h2>
              <p className="text-sm text-on-surface-variant max-w-md mx-auto">
                For hostel security, only one verified manager can control each property. Enter your onboarding code or request ownership verification.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => openOnboardingModal("invite")}
                  className="px-5 py-2.5 rounded-xl bg-secondary text-on-secondary text-xs font-semibold hover:bg-on-secondary-container transition cursor-pointer"
                >
                  Enter onboarding code
                </button>
                <button
                  type="button"
                  onClick={() => openOnboardingModal("review")}
                  className="px-5 py-2.5 rounded-xl bg-surface-container text-on-surface text-xs font-semibold hover:bg-surface-container-high transition cursor-pointer"
                >
                  Request ownership review
                </button>
              </div>
            </section>
          ) : (
            <>
              {/* ================================================================= */}
              {/* TAB 1: ROOMS & BED MATRIX                                         */}
              {/* ================================================================= */}
              {activeTab === "matrix" && (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                  {/* Left 8 Cols: Clean Room List / Grid */}
                  <div className="xl:col-span-8 bg-surface-container-lowest rounded-2xl border border-surface-container shadow-[0_1px_2px_rgba(11,28,48,0.04)] p-5 sm:p-6 space-y-5">
                    {/* Header & Search */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h2 className="font-headline-sm text-base font-bold text-on-surface">
                          Room inventory
                        </h2>
                        <p className="text-xs text-on-surface-variant mt-0.5">
                          Rooms marked as taken are automatically hidden from student search.
                        </p>
                      </div>

                      <div className="relative w-full sm:w-56">
                        <AppIcon name="search" className="text-[17px] text-outline absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={roomSearch}
                          onChange={(e) => setRoomSearch(e.target.value)}
                          placeholder="Filter rooms…"
                          className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-container-low border border-surface-container text-xs text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container-lowest focus:border-secondary transition-colors"
                        />
                      </div>
                    </div>

                    {/* Calm Filter Tabs */}
                    <div className="flex items-center gap-1 border-b border-surface-container pb-3 overflow-x-auto">
                      {(
                        [
                          { id: "ALL", label: `All (${hostelRooms.length})` },
                          {
                            id: "AVAILABLE",
                            label: `Available (${
                              hostelRooms.filter((r) => r.availabilityStatus === "AVAILABLE").length
                            })`,
                          },
                          {
                            id: "RESERVED",
                            label: `Reserved (${
                              hostelRooms.filter((r) => r.availabilityStatus === "RESERVED").length
                            })`,
                          },
                          {
                            id: "TAKEN",
                            label: `Taken (${
                              hostelRooms.filter((r) => r.availabilityStatus === "TAKEN").length
                            })`,
                          },
                        ] as { id: RoomStatusFilter; label: string }[]
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setStatusFilter(f.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            statusFilter === f.id
                              ? "bg-surface-container text-on-surface font-semibold"
                              : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    {/* Room Cards */}
                    {filteredRooms.length === 0 ? (
                      <div className="py-12 text-center space-y-2.5 bg-surface-container-low/70 rounded-xl border border-dashed border-outline-variant/60">
                        <AppIcon name="bed" className="text-3xl text-outline" />
                        <p className="text-sm font-semibold text-on-surface">
                          No rooms in this view
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowAddRoomModal(true)}
                          className="mt-1 px-4 py-2 rounded-xl bg-secondary text-on-secondary text-xs font-semibold cursor-pointer"
                        >
                          Add a room
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {filteredRooms.map((room) => {
                          const isAvail = room.availabilityStatus === "AVAILABLE";
                          const isTaken = room.availabilityStatus === "TAKEN";
                          const bedCount = Math.min(room.capacity || 1, 6);

                          return (
                            <div
                              key={room.id}
                              className={`rounded-2xl border p-5 flex flex-col justify-between transition-colors ${
                                isAvail
                                  ? "bg-surface-container-lowest border-surface-container hover:border-outline-variant/60"
                                  : isTaken
                                  ? "bg-surface-container-low/70 border-surface-container"
                                  : "bg-tertiary-fixed/25 border-tertiary-fixed-dim/60"
                              }`}
                            >
                              <div className="space-y-4">
                                {/* Top Info */}
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-center gap-3.5 min-w-0">
                                    <img
                                      src={
                                        room.photos?.[0] ||
                                        selectedHostel?.coverImage ||
                                        "/images/hostels/photo-1555854877-bab0e564b8d5.jpg"
                                      }
                                      alt={room.roomType}
                                      className="w-14 h-14 rounded-xl object-cover shrink-0 bg-surface-container"
                                    />
                                    <div className="min-w-0">
                                      <h3 className="text-sm font-bold text-on-surface truncate">
                                        {room.roomType}
                                      </h3>
                                      <div className="flex items-center gap-1.5 mt-1">
                                        <span className="text-sm font-semibold text-on-surface tabular-nums">
                                          {formatGHS(room.price)}
                                        </span>
                                        <span className="text-xs text-on-surface-variant">
                                          / {room.pricePeriod.toLowerCase()}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => openEditRoomModal(room)}
                                          className="text-xs text-outline hover:text-secondary ml-1 cursor-pointer"
                                          title="Edit room details"
                                        >
                                          <AppIcon name="edit" className="text-[14px] align-middle" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>

                                  <span
                                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${
                                      isAvail
                                        ? "bg-secondary-container/40 text-on-secondary-container"
                                        : isTaken
                                        ? "bg-surface-container text-on-surface-variant"
                                        : "bg-tertiary-fixed text-on-tertiary-fixed-variant"
                                    }`}
                                  >
                                    {isAvail ? "Available" : isTaken ? "Taken" : "Reserved"}
                                  </span>
                                </div>

                                {/* Clean Bed Occupancy Summary (subtle dots instead of boxy tiles) */}
                                <div className="flex items-center justify-between py-2.5 px-3 rounded-xl bg-surface-container-low text-xs text-on-surface-variant">
                                  <div className="flex items-center gap-2">
                                    <div className="flex items-center gap-1">
                                      {Array.from({ length: bedCount }).map((_, i) => (
                                        <span
                                          key={i}
                                          className={`w-2 h-2 rounded-full ${
                                            isAvail
                                              ? "bg-secondary"
                                              : isTaken
                                              ? "bg-outline"
                                              : "bg-on-tertiary-container"
                                          }`}
                                        />
                                      ))}
                                    </div>
                                    <span className="font-medium text-on-surface">
                                      {room.availableBeds ?? (isAvail ? room.capacity : 0)}/{room.capacity} beds free
                                    </span>
                                    <span className="text-outline-variant">·</span>
                                    <span className="capitalize">{room.genderPreference}</span>
                                  </div>
                                  <span className="text-on-surface-variant">
                                    {room._count?.contactEvents || 0} inquiries
                                  </span>
                                </div>
                              </div>

                              {/* Clean Actions */}
                              <div className="mt-4 pt-3.5 border-t border-surface-container flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  {isAvail ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleBumpRoom(room.id)}
                                        className="px-2.5 py-1.5 rounded-lg bg-secondary-container/35 hover:bg-secondary-container/55 text-on-secondary-container text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer"
                                      >
                                        <AppIcon name="refresh" className="text-[14px]" />
                                        <span>Refresh</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleUpdateRoomStatus(room.id, "TAKEN")}
                                        className="px-2.5 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-medium transition-colors cursor-pointer"
                                      >
                                        Mark taken
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateRoomStatus(room.id, "AVAILABLE")}
                                      className="px-3 py-1.5 rounded-lg bg-secondary hover:bg-on-secondary-container text-on-secondary text-xs font-medium transition-colors cursor-pointer"
                                    >
                                      Re-open room
                                    </button>
                                  )}
                                </div>

                                {isAvail ? (
                                  <Link
                                    href={`/rooms/${room.id}`}
                                    className="text-xs font-medium text-on-surface-variant hover:text-secondary flex items-center gap-0.5 transition-colors"
                                  >
                                    <span>Preview</span>
                                    <AppIcon name="arrow_outward" className="text-[14px]" />
                                  </Link>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab("checkins")}
                                    className="text-xs font-medium text-on-tertiary-container hover:underline cursor-pointer"
                                  >
                                    View check-in →
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Right 4 Cols: Porter Desk & Payouts */}
                  <div className="xl:col-span-4 space-y-5">
                    {/* Porter PIN Quick Lookup */}
                    <div className="bg-surface-container-lowest rounded-2xl border border-surface-container shadow-[0_1px_2px_rgba(11,28,48,0.04)] p-5 sm:p-6 space-y-4">
                      <div>
                        <h3 className="font-headline-sm text-sm font-bold text-on-surface">
                          Student arriving at the gate?
                        </h3>
                        <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                          Look up their booking reference from the move-in pass, then confirm their secret Porter PIN before handing over the key.
                        </p>
                      </div>

                      <form onSubmit={handleVerifyPorterPin} className="flex gap-2">
                        <input
                          type="text"
                          value={pinQuery}
                          onChange={(e) => setPinQuery(e.target.value)}
                          placeholder="e.g. CN-UPSA-A1B2C3D4"
                          className="flex-1 px-3.5 py-2.5 rounded-xl bg-surface-container-low border border-surface-container font-label-mono text-xs font-semibold text-on-surface focus:outline-none focus:bg-surface-container-lowest focus:border-secondary transition-colors"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2.5 rounded-xl bg-primary-container hover:bg-on-surface text-on-primary text-xs font-semibold transition-colors cursor-pointer shrink-0"
                        >
                          Look Up
                        </button>
                      </form>

                      {pinLookupResult && (
                        <div
                          className={`p-3.5 rounded-xl text-xs space-y-2.5 border ${
                            pinLookupResult.valid
                              ? "bg-secondary-container/30 border-secondary/25 text-on-surface"
                              : "bg-error-container/50 border-error/25 text-on-error-container"
                          }`}
                        >
                          <p className="font-medium leading-relaxed">
                            {pinLookupResult.message}
                          </p>
                          {pinLookupResult.matchedEntry &&
                            pinLookupResult.matchedEntry.status === "HELD_IN_ESCROW" && (
                              <button
                                type="button"
                                onClick={() => {
                                  const cleaned = pinQuery.trim().toUpperCase();
                                  setReleasePinInput(cleaned.startsWith("CN-") ? "" : cleaned);
                                  setReleaseModalEntry(pinLookupResult.matchedEntry!);
                                }}
                                className="w-full py-2 rounded-lg bg-secondary text-on-secondary font-semibold text-xs cursor-pointer hover:bg-on-secondary-container transition-colors"
                              >
                                Hand over key &amp; unlock funds
                              </button>
                            )}
                        </div>
                      )}
                    </div>

                    {/* Payout Summary */}
                    <div className="bg-surface-container-lowest rounded-2xl border border-surface-container shadow-[0_1px_2px_rgba(11,28,48,0.04)] p-5 sm:p-6 space-y-4">
                      <div>
                        <span className="text-xs font-medium text-on-surface-variant">
                          Available for payout
                        </span>
                        <div className="font-headline-lg text-2xl font-bold text-on-surface tabular-nums mt-1">
                          {formatGHS(clearedBalance)}
                        </div>
                        <p className="text-xs text-on-surface-variant mt-1">
                          Deposits stay protected until key handoff. {selectedHostel?.momoNumber || selectedHostel?.bankAccountNumber ? "Settlements use the payout details saved for this property." : "Add a payout account in Payout Rails to receive settlements."}
                        </p>
                      </div>

                      <div className="flex gap-2.5 pt-1">
                        <button
                          type="button"
                          disabled={clearedBalance <= 0}
                          onClick={() => {
                            setSweepAmount(clearedBalance.toString());
                            setShowSweepModal(true);
                          }}
                          className="flex-1 py-2.5 px-3 rounded-xl bg-secondary hover:bg-on-secondary-container text-on-secondary text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Withdraw funds
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab("settlements")}
                          className="py-2.5 px-4 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Ledger
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ================================================================= */}
              {/* TAB 2: CHECK-INS & ESCROW RELEASE                                 */}
              {/* ================================================================= */}
              {activeTab === "checkins" && (
                <div className="bg-surface-container-lowest rounded-2xl p-6 sm:p-7 border border-surface-container shadow-[0_1px_2px_rgba(11,28,48,0.04)] space-y-6">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-surface-container">
                    <div>
                      <h2 className="font-headline-sm text-base sm:text-lg font-bold text-on-surface">
                        Student check-ins &amp; key handoff
                      </h2>
                      <p className="text-xs text-on-surface-variant mt-1">
                        Look up a student&apos;s booking reference when they arrive, then confirm their secret Porter PIN at key handoff to release rent.
                      </p>
                    </div>

                    <form onSubmit={handleVerifyPorterPin} className="flex gap-2 w-full md:w-auto">
                      <input
                        type="text"
                        value={pinQuery}
                        onChange={(e) => setPinQuery(e.target.value)}
                        placeholder="Ref (e.g. CN-UPSA-A1B2C3D4)"
                        className="flex-1 md:w-56 px-3.5 py-2.5 rounded-xl bg-surface-container-low border border-surface-container font-label-mono text-xs font-semibold text-on-surface focus:outline-none focus:bg-surface-container-lowest focus:border-secondary"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2.5 rounded-xl bg-primary-container text-on-primary text-xs font-semibold hover:bg-on-surface transition-colors cursor-pointer"
                      >
                        Look Up
                      </button>
                    </form>
                  </div>

                  {pinLookupResult && (
                    <div
                      className={`p-4 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        pinLookupResult.valid
                          ? "bg-secondary-container/30 border-secondary/25 text-on-surface"
                          : "bg-error-container/50 border-error/25 text-on-error-container"
                      }`}
                    >
                      <div className="flex items-center gap-2 font-medium">
                        <AppIcon name={pinLookupResult.valid ? "verified" : "error"} className="text-[18px]" />
                        <span>{pinLookupResult.message}</span>
                      </div>
                      {pinLookupResult.matchedEntry?.status === "HELD_IN_ESCROW" && (
                        <button
                          type="button"
                          onClick={() => {
                            const cleaned = pinQuery.trim().toUpperCase();
                            setReleasePinInput(cleaned.startsWith("CN-") ? "" : cleaned);
                            setReleaseModalEntry(pinLookupResult.matchedEntry!);
                          }}
                          className="px-4 py-2 rounded-xl bg-secondary text-on-secondary font-semibold text-xs cursor-pointer shrink-0"
                        >
                          Hand over key
                        </button>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {hostelLedger.length === 0 ? (
                      <div className="col-span-full py-10 text-center bg-surface-container-low/70 rounded-xl border border-dashed border-outline-variant/60 text-xs text-on-surface-variant">
                        No escrow bookings or check-ins recorded for {selectedHostel?.name || "this hostel"} yet.
                      </div>
                    ) : hostelLedger.map((item) => {
                      const isHeld = item.status === "HELD_IN_ESCROW";
                      return (
                        <div
                          key={item.id}
                          className={`rounded-2xl p-5 border flex flex-col justify-between gap-4 transition-colors ${
                            isHeld
                              ? "bg-surface-container-lowest border-surface-container"
                              : "bg-surface-container-low/70 border-surface-container"
                          }`}
                        >
                          <div className="space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="font-label-mono text-xs text-on-surface-variant">
                                {item.reference}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                                  isHeld
                                    ? "bg-tertiary-fixed/70 text-on-tertiary-fixed-variant border border-tertiary-fixed-dim/60"
                                    : "bg-secondary-container/40 text-on-secondary-container"
                                }`}
                              >
                                {isHeld
                                  ? "Awaiting key handoff"
                                  : item.status === "SWEPT"
                                  ? "Paid out"
                                  : "Ready for payout"}
                              </span>
                            </div>

                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-10 h-10 rounded-full bg-primary-container text-secondary-fixed flex items-center justify-center font-semibold text-xs shrink-0">
                                  {getInitials(item.studentName)}
                                </div>
                                <div className="min-w-0">
                                  <h3 className="font-semibold text-sm text-on-surface truncate">
                                    {item.studentName}
                                  </h3>
                                  <p className="text-xs text-on-surface-variant truncate">
                                    {item.studentTag}
                                  </p>
                                  <p className="text-xs text-on-surface mt-1">
                                    {item.hostelName} · {item.roomLabel}
                                  </p>
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <span className="text-sm font-bold text-on-surface tabular-nums block">
                                  {formatGHS(item.amount)}
                                </span>
                                <span className="text-[11px] text-on-surface-variant">
                                  {item.channel}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="pt-3.5 border-t border-surface-container flex items-center justify-between gap-2">
                            <span className="text-xs text-on-surface-variant">
                              Porter PIN:{" "}
                              <strong className="font-label-mono text-on-surface">
                                {item.porterPin}
                              </strong>
                            </span>

                            {isHeld ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setReleasePinInput("");
                                  setReleaseModalEntry(item);
                                }}
                                className="px-3.5 py-2 rounded-xl bg-secondary hover:bg-on-secondary-container text-on-secondary text-xs font-semibold transition-colors cursor-pointer"
                              >
                                Hand over key &amp; release
                              </button>
                            ) : (
                              <span className="text-xs font-medium text-on-secondary-container flex items-center gap-1">
                                <AppIcon name="check_circle" className="text-[15px]" />
                                Checked in
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ================================================================= */}
              {/* TAB 3: INSPECTIONS & MEDIA                                        */}
              {/* ================================================================= */}
              {activeTab === "audits" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 bg-surface-container-lowest rounded-2xl p-6 border border-surface-container shadow-[0_1px_2px_rgba(11,28,48,0.04)] space-y-5">
                    <div className="flex items-center justify-between pb-4 border-b border-surface-container">
                      <div>
                        <h2 className="font-headline-sm text-base font-bold text-on-surface">
                          Property inspection summary
                        </h2>
                        <p className="text-xs text-on-surface-variant mt-0.5">
                          On-site verification for {selectedHostel?.name}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-secondary-container/40 text-on-secondary-container text-[11px] font-medium">
                        {selectedHostel?.verificationStatus === "VERIFIED"
                          ? "Verified"
                          : selectedHostel?.verificationStatus}
                      </span>
                    </div>

                    <div className="divide-y divide-surface-container">
                      {(() => {
                        const hostelRoomsList = selectedHostel?.rooms ?? [];
                        const total = hostelRoomsList.length;
                        const waterPassed = hostelRoomsList.filter(
                          (r) => r.inspectedWaterFlow
                        ).length;
                        const ecgPassed = hostelRoomsList.filter(
                          (r) => r.inspectedEcgMeter
                        ).length;
                        const securityPassed = hostelRoomsList.filter(
                          (r) => r.inspectedSecurity
                        ).length;
                        const photoPassed = hostelRoomsList.filter(
                          (r) => (r.photos?.length || 0) > 0
                        ).length;
                        const latestNote = hostelRoomsList.find(
                          (r) => r.inspectionNotes
                        )?.inspectionNotes;

                        const checks = [
                          {
                            icon: "water_drop",
                            title: "Water supply & overhead tank",
                            note: "Tap pressure and backup poly-tank tested on site.",
                            passed: waterPassed,
                          },
                          {
                            icon: "bolt",
                            title: "ECG prepaid sub-meters",
                            note: "Individual meters verified so billing stays transparent.",
                            passed: ecgPassed,
                          },
                          {
                            icon: "lock",
                            title: "Locks & perimeter security",
                            note: "Gate porter desk, door deadbolts, and exterior lighting checked.",
                            passed: securityPassed,
                          },
                          {
                            icon: "bed",
                            title: "Room condition & verified photos",
                            note: latestNote
                              ? `Latest scout note: ${latestNote}`
                              : "Each listed room has uploaded photos matching what students see online.",
                            passed: photoPassed,
                          },
                        ];

                        return checks.map((check) => {
                          const allPassed = total > 0 && check.passed === total;
                          const somePassed = check.passed > 0 && check.passed < total;
                          const statusLabel =
                            total === 0
                              ? "No rooms yet"
                              : allPassed
                              ? `Passed (${check.passed}/${total})`
                              : somePassed
                              ? `${check.passed}/${total} rooms`
                              : "Pending";
                          const statusTone = allPassed
                            ? "text-on-secondary-container"
                            : somePassed
                            ? "text-on-tertiary-fixed-variant"
                            : "text-on-surface-variant";

                          return (
                            <div
                              key={check.title}
                              className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                            >
                              <div className="flex items-start gap-3">
                                <div className="w-8 h-8 rounded-lg bg-surface-container-low text-secondary flex items-center justify-center shrink-0 mt-0.5">
                                  <AppIcon name={check.icon} className="text-[18px]" />
                                </div>
                                <div>
                                  <h3 className="text-xs font-semibold text-on-surface">
                                    {check.title}
                                  </h3>
                                  <p className="text-xs text-on-surface-variant mt-0.5">
                                    {check.note}
                                  </p>
                                </div>
                              </div>
                              <span className={`text-xs font-medium shrink-0 ${statusTone}`}>
                                {statusLabel}
                              </span>
                            </div>
                          );
                        });
                      })()}
                    </div>

                    <div className="pt-4 border-t border-surface-container flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs text-on-surface-variant">
                        Updated a room or renovated? Invite an agent for fresh photos or video.
                      </span>
                      <a
                        href={`${SUPPORT_WHATSAPP_URL}?text=${encodeURIComponent(
                          `Hello CampusNest Agent Team, I'm the Hostel Manager for ${selectedHostel?.name}. I'd like to schedule an updated photo & video room walkthrough.`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2 rounded-xl bg-primary-container hover:bg-on-surface text-on-primary text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        <AppIcon name="chat" className="text-[16px]" />
                        <span>Message agent team</span>
                      </a>
                    </div>
                  </div>

                  {/* Media Showcase */}
                  <div className="lg:col-span-5 bg-surface-container-lowest rounded-2xl p-6 border border-surface-container shadow-[0_1px_2px_rgba(11,28,48,0.04)] space-y-4">
                    <h3 className="font-headline-sm text-base font-bold text-on-surface">
                      Photos &amp; video walkthroughs
                    </h3>
                    <div className="space-y-4">
                      {hostelRooms.map((room) => (
                        <div key={room.id} className="space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-on-surface">
                              {room.roomType}
                            </span>
                            <span className="text-on-surface-variant">
                              {room.photos.length} photo · {room.videos?.length || 0} video
                            </span>
                          </div>
                          {room.videos && room.videos.length > 0 ? (
                            <video
                              src={room.videos[0]}
                              controls
                              className="w-full h-36 rounded-xl object-cover bg-primary"
                            />
                          ) : (
                            <img
                              src={
                                room.photos?.[0] ||
                                selectedHostel?.coverImage ||
                                "/images/hostels/photo-1555854877-bab0e564b8d5.jpg"
                              }
                              alt={room.roomType}
                              className="w-full h-32 rounded-xl object-cover"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ================================================================= */}
              {/* TAB 4: MOMO & BANK PAYOUTS                                        */}
              {/* ================================================================= */}
              {activeTab === "settlements" && (
                <div className="space-y-6">
                  {/* Summary Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    <div className="bg-surface-container-lowest rounded-2xl p-6 border border-surface-container shadow-[0_1px_2px_rgba(11,28,48,0.04)] space-y-2">
                      <span className="text-xs font-medium text-on-surface-variant">
                        Available for withdrawal
                      </span>
                      <div className="font-headline-lg text-3xl font-bold text-secondary tabular-nums">
                        {formatGHS(clearedBalance)}
                      </div>
                      <div className="pt-2">
                        <button
                          type="button"
                          disabled={clearedBalance <= 0}
                          onClick={() => {
                            setSweepAmount(clearedBalance.toString());
                            setShowSweepModal(true);
                          }}
                          className="w-full py-2.5 rounded-xl bg-secondary hover:bg-on-secondary-container text-on-secondary text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Withdraw to MoMo or bank
                        </button>
                      </div>
                    </div>

                    <div className="bg-surface-container-lowest rounded-2xl p-6 border border-surface-container shadow-[0_1px_2px_rgba(11,28,48,0.04)] space-y-2">
                      <span className="text-xs font-medium text-on-surface-variant">
                        Held pending check-in
                      </span>
                      <div className="font-headline-lg text-3xl font-bold text-on-surface tabular-nums">
                        {formatGHS(kpis.propertyEscrowHeld)}
                      </div>
                      <p className="text-xs text-on-surface-variant pt-1">
                        Releases automatically when you verify a student&apos;s key handoff.
                      </p>
                    </div>

                    <div className="bg-surface-container-lowest rounded-2xl p-6 border border-surface-container shadow-[0_1px_2px_rgba(11,28,48,0.04)] space-y-2">
                      <span className="text-xs font-medium text-on-surface-variant">
                        Paid out this semester
                      </span>
                      <div className="font-headline-lg text-3xl font-bold text-on-surface tabular-nums">
                        {formatGHS(totalSwept)}
                      </div>
                      <p className="text-xs text-on-surface-variant pt-1">
                        Held safely until student collects their room keys.
                      </p>
                    </div>
                  </div>

                  {/* Payout Accounts */}
                  <div className="bg-surface-container-lowest rounded-2xl p-6 border border-surface-container shadow-[0_1px_2px_rgba(11,28,48,0.04)] space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-headline-sm text-sm font-bold text-on-surface">
                          Payout accounts
                        </h3>
                        <p className="text-xs text-on-surface-variant mt-0.5">
                          Where your cleared rent settles
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleEditRails}
                        className="px-3 py-1.5 rounded-lg border border-surface-container hover:bg-surface-container-low text-xs font-medium text-on-surface transition-colors cursor-pointer"
                      >
                        {editingRails ? "Save changes" : "Edit accounts"}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl bg-surface-container-low border border-surface-container">
                        <label className="text-xs font-medium text-on-surface-variant block mb-1.5">
                          Mobile Money merchant
                        </label>
                        {editingRails ? (
                          <div className="space-y-2">
                            <CustomSelect
                              ariaLabel="Mobile Money Network"
                              variant="light"
                              value={momoNetworkInput}
                              onChange={(v) => setMomoNetworkInput(v as "MTN" | "VOD" | "ATL")}
                              options={MOMO_NETWORK_OPTIONS}
                            />
                            <input
                              type="tel"
                              placeholder="MoMo number (e.g. 024 123 4567)"
                              value={momoNumberInput}
                              onChange={(e) => setMomoNumberInput(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant text-xs font-semibold text-on-surface"
                            />
                            <input
                              type="text"
                              placeholder="Registered MoMo account name"
                              value={momoAccountNameInput}
                              onChange={(e) => setMomoAccountNameInput(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant text-xs font-semibold text-on-surface"
                            />
                          </div>
                        ) : (
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-on-surface">
                              {momoTillLabel}
                            </span>
                            <AppIcon name="check_circle" className="text-secondary text-lg" />
                          </div>
                        )}
                      </div>

                      <div className="p-4 rounded-xl bg-surface-container-low border border-surface-container">
                        <label className="text-xs font-medium text-on-surface-variant block mb-1.5">
                          Bank account (Optional)
                        </label>
                        {editingRails ? (
                          <div className="space-y-2">
                            <CustomSelect
                              ariaLabel="Bank Name"
                              variant="light"
                              value={bankCodeInput}
                              onChange={setBankCodeInput}
                              options={(banks.length > 0
                                ? banks
                                : [{ code: "GH040100", name: "GCB Bank" }]
                              ).map((b) => ({
                                value: b.code,
                                label: b.name,
                              }))}
                            />
                            <input
                              type="text"
                              placeholder="Bank account number"
                              value={bankAccountNumberInput}
                              onChange={(e) => setBankAccountNumberInput(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant text-xs font-semibold text-on-surface"
                            />
                            <input
                              type="text"
                              placeholder="Bank account holder name"
                              value={bankAccountNameInput}
                              onChange={(e) => setBankAccountNameInput(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant text-xs font-semibold text-on-surface"
                            />
                          </div>
                        ) : (
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-on-surface">
                              {bankAcctLabel}
                            </span>
                            <AppIcon name="check_circle" className="text-secondary text-lg" />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Transaction Ledger */}
                  <div className="bg-surface-container-lowest rounded-2xl border border-surface-container shadow-[0_1px_2px_rgba(11,28,48,0.04)] overflow-hidden">
                    <div className="p-5 border-b border-surface-container flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {(
                          [
                            { id: "ALL", label: "All transactions" },
                            { id: "HELD_IN_ESCROW", label: "Held until check-in" },
                            { id: "CLEARED", label: "Ready for payout" },
                            { id: "SWEPT", label: "Paid out" },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setLedgerFilter(f.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                              ledgerFilter === f.id
                                ? "bg-primary-container text-on-primary"
                                : "text-on-surface-variant hover:bg-surface-container-low"
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>

                      <div className="relative w-full sm:w-64">
                        <AppIcon name="search" className="text-[16px] text-outline absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={ledgerSearch}
                          onChange={(e) => setLedgerSearch(e.target.value)}
                          placeholder="Search student or reference…"
                          className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-container-low border border-surface-container text-xs text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container-lowest focus:border-secondary"
                        />
                      </div>
                    </div>

                    <div className="cn-workspace-table overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-surface-container text-on-surface-variant font-medium">
                            <th className="py-3.5 px-5">Reference</th>
                            <th className="py-3.5 px-5">Student</th>
                            <th className="py-3.5 px-5">Room</th>
                            <th className="py-3.5 px-5">Method</th>
                            <th className="py-3.5 px-5">Status</th>
                            <th className="py-3.5 px-5 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-container">
                          {filteredLedger.map((row) => (
                            <tr key={row.id} className="hover:bg-surface-container-low/70">
                              <td className="py-4 px-5">
                                <div className="font-label-mono font-semibold text-on-surface">
                                  {row.reference}
                                </div>
                                <div className="text-[11px] text-outline mt-0.5">
                                  {row.dateLabel}
                                </div>
                              </td>
                              <td className="py-4 px-5">
                                <div className="font-semibold text-on-surface">
                                  {row.studentName}
                                </div>
                                <div className="text-[11px] text-on-surface-variant">
                                  {row.studentTag}
                                </div>
                              </td>
                              <td className="py-4 px-5 text-on-surface">{row.roomLabel}</td>
                              <td className="py-4 px-5 text-on-surface-variant">{row.channel}</td>
                              <td className="py-4 px-5">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                                    row.status === "HELD_IN_ESCROW"
                                      ? "bg-tertiary-fixed/70 text-on-tertiary-fixed-variant"
                                      : row.status === "CLEARED"
                                      ? "bg-secondary-container/40 text-on-secondary-container"
                                      : "bg-surface-container text-on-surface-variant"
                                  }`}
                                >
                                  {row.status === "HELD_IN_ESCROW"
                                    ? "Held in escrow"
                                    : row.status === "CLEARED"
                                    ? "Ready to withdraw"
                                    : "Paid out"}
                                </span>
                              </td>
                              <td className="py-4 px-5 text-right font-semibold text-on-surface tabular-nums">
                                {formatGHS(row.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* ================================================================= */}
      {/* MODAL: AUTHORIZE KEY HANDOFF & ESCROW RELEASE                     */}
      {/* ================================================================= */}
      {releaseModalEntry && (
        <div role="dialog" aria-modal="true" aria-label="Confirm key handoff" className="fixed inset-0 z-50 bg-primary-container/50 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain">
          <div className="bg-surface-container-lowest rounded-2xl max-w-md w-full p-6 sm:p-7 shadow-xl border border-surface-container space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-secondary flex items-center gap-1.5">
                <AppIcon name="verified_user" className="text-[18px]" />
                Confirm key handoff
              </span>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setReleaseModalEntry(null)}
                className="text-outline hover:text-on-surface font-semibold text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div>
              <h3 className="font-headline-sm text-lg font-bold text-on-surface">
                Hand over keys to {releaseModalEntry.studentName}?
              </h3>
              <p className="text-xs text-on-surface-variant mt-1.5 leading-relaxed">
                Confirming means the student has seen{" "}
                <strong className="text-on-surface">
                  {releaseModalEntry.roomLabel}
                </strong>{" "}
                and received their room key. Funds will be added to your available payout balance.
              </p>
            </div>

            <div className="p-4 bg-surface-container-low rounded-xl text-xs space-y-2 border border-surface-container">
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Reference</span>
                <span className="font-label-mono font-semibold text-on-surface">
                  {releaseModalEntry.reference}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-surface-container">
                <span className="text-on-surface-variant">Amount unlocked</span>
                <span className="font-bold text-secondary">
                  {formatGHS(releaseModalEntry.amount)}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1.5">
                Student&apos;s Porter PIN (Required)
              </label>
              <input
                type="text"
                required
                placeholder="Ask student for PIN (e.g. 4821-K)"
                value={releasePinInput}
                onChange={(e) => setReleasePinInput(e.target.value.toUpperCase())}
                className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-low border border-surface-container font-label-mono text-xs font-bold tracking-wider text-on-surface focus:outline-none focus:bg-surface-container-lowest focus:border-secondary uppercase"
              />
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={!releasePinInput.trim()}
                onClick={() => handleAuthorizeRelease(releaseModalEntry)}
                className="flex-1 py-2.5 bg-secondary text-on-secondary rounded-xl text-xs font-semibold hover:bg-on-secondary-container transition-colors cursor-pointer disabled:opacity-50"
              >
                Confirm &amp; release funds
              </button>
              <button
                type="button"
                onClick={() => {
                  setReleaseModalEntry(null);
                  setReleasePinInput("");
                }}
                className="px-4 py-2.5 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-xl text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: ADD NEW ROOM UNIT (PHOTOS + VIDEO)                         */}
      {/* ================================================================= */}
      {showAddRoomModal && selectedHostel && (
        <div role="dialog" aria-modal="true" aria-label={`Add room to ${selectedHostel.name}`} className="fixed inset-0 z-50 bg-primary-container/50 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain">
          <div className="bg-surface-container-lowest rounded-2xl max-w-lg w-full p-6 sm:p-7 shadow-xl max-h-[90vh] overflow-y-auto overscroll-contain border border-surface-container">
            <div className="flex justify-between items-center mb-5 pb-3 border-b border-surface-container">
              <div>
                <h3 className="text-base font-bold text-on-surface">
                  Add room to {selectedHostel.name}
                </h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Students will see this room right away.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowAddRoomModal(false)}
                className="text-outline hover:text-on-surface text-sm font-semibold cursor-pointer"
              >
                ✕
              </button>
            </div>

                <form onSubmit={handleCreateRoom} className="cn-workspace-form space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-on-surface mb-1.5">
                    Room type
                  </label>
                  <CustomSelect
                    ariaLabel="Room type"
                    variant="light"
                    align="left"
                    menuMinWidth={240}
                    value={roomTypeInput}
                    onChange={setRoomTypeInput}
                    options={MANAGER_ROOM_TYPE_OPTIONS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-on-surface mb-1.5">
                    Rent (GHS)
                  </label>
                  <input
                    type="number"
                    required
                    placeholder="e.g. 5200"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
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
                    ariaLabel="Billing period"
                    variant="light"
                    align="left"
                    menuMinWidth={190}
                    value={periodInput}
                    onChange={(val) => setPeriodInput(val as "YEAR" | "SEMESTER")}
                    options={MANAGER_PERIOD_OPTIONS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-on-surface mb-1.5">
                    Beds
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="6"
                    value={capacityInput}
                    onChange={(e) => setCapacityInput(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-surface-container text-xs text-on-surface bg-surface-container-low focus:bg-surface-container-lowest focus:outline-none focus:border-secondary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-on-surface mb-1.5">
                    Gender
                  </label>
                  <CustomSelect
                    ariaLabel="Gender preference"
                    variant="light"
                    align="right"
                    menuMinWidth={190}
                    value={genderInput}
                    onChange={setGenderInput}
                    options={MANAGER_GENDER_OPTIONS}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-on-surface mb-1.5">
                  Amenities (comma separated)
                </label>
                <input
                  type="text"
                  value={amenitiesInput}
                  onChange={(e) => setAmenitiesInput(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-surface-container text-xs text-on-surface bg-surface-container-low focus:bg-surface-container-lowest focus:outline-none focus:border-secondary"
                />
              </div>

              <PhotoUploadField
                photos={uploadedPhotos}
                onChange={setUploadedPhotos}
                fallbackUrlInput={photoInput}
                onFallbackUrlChange={setPhotoInput}
              />

              <VideoUploadField
                videos={uploadedVideos}
                onChange={setUploadedVideos}
                fallbackUrlInput={videoInput}
                onFallbackUrlChange={setVideoInput}
              />

              <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container space-y-2">
                <span className="font-label-mono text-[10px] uppercase tracking-wider text-secondary font-bold block">
                  Property inspection checks
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="flex items-center gap-2 text-xs text-on-surface cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addInspectedEcgMeter}
                      onChange={(e) => setAddInspectedEcgMeter(e.target.checked)}
                      className="accent-secondary"
                    />
                    <span>ECG prepaid meter</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-on-surface cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addInspectedWaterFlow}
                      onChange={(e) => setAddInspectedWaterFlow(e.target.checked)}
                      className="accent-secondary"
                    />
                    <span>Water flow &amp; tank</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-on-surface cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addInspectedSecurity}
                      onChange={(e) => setAddInspectedSecurity(e.target.checked)}
                      className="accent-secondary"
                    />
                    <span>Locks &amp; gate desk</span>
                  </label>
                </div>
                <input
                  type="text"
                  value={addInspectionNotes}
                  onChange={(e) => setAddInspectionNotes(e.target.value)}
                  placeholder="Inspection notes (optional)"
                  className="w-full p-2 rounded-lg border border-surface-container text-xs text-on-surface bg-surface-container-lowest focus:outline-none focus:border-secondary"
                />
              </div>

              <button
                type="submit"
                disabled={submittingRoom}
                className="w-full py-3 bg-secondary hover:bg-on-secondary-container text-on-secondary rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {submittingRoom ? "Saving room…" : "Publish room"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: EDIT ROOM DETAILS                                          */}
      {/* ================================================================= */}
      {editingRoom && (
        <div role="dialog" aria-modal="true" aria-label={`Edit room — ${editingRoom.roomType}`} className="fixed inset-0 z-50 bg-primary-container/50 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain">
          <div className="bg-surface-container-lowest rounded-2xl max-w-lg w-full p-6 sm:p-7 shadow-xl max-h-[90vh] overflow-y-auto overscroll-contain border border-surface-container">
            <div className="flex justify-between items-center mb-5 pb-3 border-b border-surface-container">
              <div>
                <h3 className="text-base font-bold text-on-surface">
                  Edit room — {editingRoom.roomType}
                </h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Update rent, capacity, media, or property inspection status.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setEditingRoom(null)}
                className="text-outline hover:text-on-surface text-sm font-semibold cursor-pointer"
              >
                ✕
              </button>
            </div>

                <form onSubmit={handleSaveRoomEdit} className="cn-workspace-form space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-on-surface mb-1.5">
                    Room type
                  </label>
                  <CustomSelect
                    ariaLabel="Edit room type"
                    variant="light"
                    align="left"
                    menuMinWidth={240}
                    value={editRoomType}
                    onChange={setEditRoomType}
                    options={MANAGER_ROOM_TYPE_OPTIONS}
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
                    ariaLabel="Edit billing period"
                    variant="light"
                    align="left"
                    menuMinWidth={190}
                    value={editPricePeriod}
                    onChange={(val) => setEditPricePeriod(val as "YEAR" | "SEMESTER")}
                    options={MANAGER_PERIOD_OPTIONS}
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
                    ariaLabel="Edit gender preference"
                    variant="light"
                    align="right"
                    menuMinWidth={190}
                    value={editGenderInput}
                    onChange={setEditGenderInput}
                    options={MANAGER_GENDER_OPTIONS}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-on-surface mb-1.5">
                  Amenities (comma separated)
                </label>
                <input
                  type="text"
                  value={editAmenitiesInput}
                  onChange={(e) => setEditAmenitiesInput(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-surface-container text-xs text-on-surface bg-surface-container-low focus:bg-surface-container-lowest focus:outline-none focus:border-secondary"
                />
              </div>

              <PhotoUploadField
                photos={editPhotos}
                onChange={setEditPhotos}
                fallbackUrlInput={editPhotoInput}
                onFallbackUrlChange={setEditPhotoInput}
              />

              <VideoUploadField
                videos={editVideos}
                onChange={setEditVideos}
                fallbackUrlInput={editVideoInput}
                onFallbackUrlChange={setEditVideoInput}
              />

              <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container space-y-2">
                <span className="font-label-mono text-[10px] uppercase tracking-wider text-secondary font-bold block">
                  Property inspection checks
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
      {/* MODAL: OPTION C HOSTEL ONBOARDING (INVITE CODE + ADMIN REVIEW)    */}
      {/* ================================================================= */}
      {showClaimModal && (
        <div role="dialog" aria-modal="true" aria-label="Link your hostel" className="fixed inset-0 z-50 bg-primary-container/50 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain">
          <div className="bg-surface-container-lowest rounded-2xl max-w-lg w-full p-6 sm:p-7 shadow-xl border border-surface-container max-h-[90vh] overflow-y-auto overscroll-contain space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-headline-sm text-base font-bold text-on-surface">
                  Link your hostel
                </h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Only one verified manager account is allowed per hostel.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowClaimModal(false)}
                className="text-sm font-semibold text-outline hover:text-on-surface cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* 2-Tab Switcher */}
            <div className="grid grid-cols-2 gap-1.5 bg-surface-container-low p-1 rounded-xl border border-surface-container">
              <button
                type="button"
                onClick={() => {
                  setClaimModalTab("invite");
                  setClaimModalError(null);
                }}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  claimModalTab === "invite"
                    ? "bg-surface-container-lowest text-on-surface shadow-xs"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                Use onboarding code
              </button>
              <button
                type="button"
                onClick={() => {
                  setClaimModalTab("review");
                  setClaimModalError(null);
                }}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  claimModalTab === "review"
                    ? "bg-surface-container-lowest text-on-surface shadow-xs"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                Request verification
              </button>
            </div>

            {claimModalError && (
              <div className="p-3 rounded-xl bg-error-container/50 border border-error/25 text-xs text-on-error-container font-medium">
                {claimModalError}
              </div>
            )}

            {claimModalTab === "invite" ? (
              <form onSubmit={handleRedeemInvite} className="space-y-4">
                <div className="p-3.5 rounded-xl bg-surface-container-low border border-surface-container text-xs text-on-surface-variant leading-relaxed">
                  Enter the single-use code handed to you by our campus team or Admin after your hostel inspection.
                </div>

                <div>
                  <label className="block text-xs font-medium text-on-surface mb-1.5">
                    One-time onboarding code
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. EVANDY-4829"
                    value={inviteCodeInput}
                    onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                    className="w-full p-3 rounded-xl border border-surface-container font-label-mono text-sm font-bold tracking-wider text-on-surface bg-surface-container-low focus:bg-surface-container-lowest focus:outline-none focus:border-secondary uppercase"
                  />
                </div>

                <button
                  type="submit"
                  disabled={redeemingCode || !inviteCodeInput.trim()}
                  className="w-full py-2.5 bg-secondary hover:bg-on-secondary-container text-on-secondary rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {redeemingCode ? "Verifying code…" : "Verify code & link hostel"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSubmitClaimReview} className="space-y-4">
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-on-surface">
                    Find your hostel by name
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Type at least 3 letters (e.g. Shalom)"
                      value={hostelSearchQuery}
                      onChange={(e) => setHostelSearchQuery(e.target.value)}
                      className="flex-1 p-2.5 rounded-xl border border-surface-container text-xs text-on-surface bg-surface-container-low focus:bg-surface-container-lowest focus:outline-none focus:border-secondary"
                    />
                    <button
                      type="button"
                      disabled={searchingHostel}
                      onClick={handleSearchHostelForClaim}
                      className="px-4 py-2 rounded-xl bg-primary-container text-on-primary text-xs font-semibold hover:bg-on-surface transition cursor-pointer disabled:opacity-50"
                    >
                      {searchingHostel ? "…" : "Search"}
                    </button>
                  </div>
                </div>

                {searchMatches !== null && (
                  <div className="space-y-1.5">
                    {searchMatches.length === 0 ? (
                      <p className="text-xs text-on-surface-variant p-2">
                        No matching hostel found. Try a shorter name or contact CampusNest support.
                      </p>
                    ) : (
                      searchMatches.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          disabled={m.alreadyManaged}
                          onClick={() => setSelectedReviewHostelId(m.id)}
                          className={`w-full p-3 rounded-xl border text-left flex items-center justify-between gap-2 text-xs transition ${
                            m.alreadyManaged
                              ? "bg-surface-container-low border-surface-container text-outline cursor-not-allowed"
                              : selectedReviewHostelId === m.id
                              ? "bg-secondary-container/30 border-secondary text-on-surface font-semibold"
                              : "bg-surface-container-lowest border-surface-container hover:bg-surface-container-low cursor-pointer"
                          }`}
                        >
                          <div>
                            <div className="font-semibold">{m.name}</div>
                            <div className="text-[11px] text-on-surface-variant">
                              {m.addressDescription}
                            </div>
                          </div>
                          {m.alreadyManaged ? (
                            <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant text-[10px] font-semibold shrink-0">
                              Already managed
                            </span>
                          ) : selectedReviewHostelId === m.id ? (
                            <span className="text-secondary font-bold text-[11px] shrink-0">
                              Selected
                            </span>
                          ) : null}
                        </button>
                      ))
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-on-surface mb-1">
                      Ghana Card ID
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="GHA-123456789-0"
                      value={ghanaCardInput}
                      onChange={(e) => setGhanaCardInput(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-surface-container text-xs text-on-surface bg-surface-container-low focus:bg-surface-container-lowest focus:outline-none focus:border-secondary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-on-surface mb-1">
                      Hostel office phone
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="030 221 0000"
                      value={officePhoneInput}
                      onChange={(e) => setOfficePhoneInput(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-surface-container text-xs text-on-surface bg-surface-container-low focus:bg-surface-container-lowest focus:outline-none focus:border-secondary"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-on-surface mb-1">
                    Registered MoMo merchant or account name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Shalom Student Hostels Ltd"
                    value={momoNameInput}
                    onChange={(e) => setMomoNameInput(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-surface-container text-xs text-on-surface bg-surface-container-low focus:bg-surface-container-lowest focus:outline-none focus:border-secondary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-on-surface mb-1">
                    Additional notes (optional)
                  </label>
                  <input
                    type="text"
                    placeholder="Role at hostel, porter desk contact, etc."
                    value={proofNotesInput}
                    onChange={(e) => setProofNotesInput(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-surface-container text-xs text-on-surface bg-surface-container-low focus:bg-surface-container-lowest focus:outline-none focus:border-secondary"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingClaim || !selectedReviewHostelId}
                  className="w-full py-2.5 bg-secondary hover:bg-on-secondary-container text-on-secondary rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {submittingClaim ? "Submitting…" : "Submit for Admin verification"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: INSTANT MOMO / BANK SWEEP                                  */}
      {/* ================================================================= */}
      {showSweepModal && (
        <div role="dialog" aria-modal="true" aria-label="Withdraw funds" className="fixed inset-0 z-50 bg-primary-container/50 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain">
          <form
            onSubmit={handleExecuteSweep}
            className="bg-surface-container-lowest rounded-2xl max-w-md w-full p-6 shadow-xl border border-surface-container space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-headline-sm text-base font-bold text-on-surface">
                Withdraw funds
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowSweepModal(false)}
                className="text-sm font-semibold text-outline hover:text-on-surface cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-surface-container-low border border-surface-container flex items-center justify-between">
              <span className="text-xs text-on-surface-variant">Available balance</span>
              <span className="text-sm font-bold text-secondary tabular-nums">
                {formatGHS(clearedBalance)}
              </span>
            </div>

            <div>
              <label className="block text-xs font-medium text-on-surface mb-1.5">
                Send to
              </label>
              <CustomSelect
                ariaLabel="Payout destination"
                variant="light"
                leadingIcon="account_balance_wallet"
                value={sweepRail}
                onChange={(val) =>
                  setSweepRail(
                    val as "MTN MoMo" | "GCB Bank Transfer" | "Telecel Cash"
                  )
                }
                options={[
                  {
                    value: "MTN MoMo",
                    label: "MTN MoMo",
                    description: momoTillLabel,
                    badge: "Instant",
                    icon: "account_balance_wallet",
                  },
                  {
                    value: "GCB Bank Transfer",
                    label: "GCB Bank Transfer",
                    description: bankAcctLabel,
                    badge: "Settlement",
                    icon: "account_balance",
                  },
                  {
                    value: "Telecel Cash",
                    label: "Telecel Cash Merchant",
                    description: "Instant MoMo settlement",
                    icon: "account_balance_wallet",
                  },
                ]}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-on-surface mb-1.5">
                Withdrawal Amount (Available Balance, GHS)
              </label>
              <input
                type="number"
                readOnly
                value={clearedBalance}
                className="w-full p-2.5 rounded-xl border border-surface-container text-sm font-semibold bg-surface-container text-on-surface-variant focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={clearedBalance <= 0}
              className="w-full py-3 bg-secondary hover:bg-on-secondary-container text-on-secondary rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              Send {formatGHS(clearedBalance)}
            </button>
          </form>
        </div>
      )}

      {/* 🔔 TOAST NOTIFICATION */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-primary-container text-on-primary px-4 py-3 rounded-xl shadow-lg flex items-center gap-2 text-xs font-medium">
          <AppIcon name="check_circle" className="text-secondary-fixed text-lg" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
