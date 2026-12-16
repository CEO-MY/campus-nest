import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Format Ghanaian Cedi currency (e.g., GHS 4,500)
export function formatGHS(amount: number) {
  return new Intl.NumberFormat("en-GH", {
    style: "currency",
    currency: "GHS",
    maximumFractionDigits: 0,
  }).format(amount);
}

// Normalize Ghana phone number to international E.164 (+233XXXXXXXXX)
export function formatGhanaPhone(phone: string): string {
  let cleaned = phone.replace(/\D/g, "");
  if (cleaned.startsWith("0")) {
    cleaned = "233" + cleaned.substring(1);
  } else if (!cleaned.startsWith("233")) {
    cleaned = "233" + cleaned;
  }
  return "+" + cleaned;
}

export function normalizeGhanaPhone(phone: string): string {
  return formatGhanaPhone(phone);
}

// Campus hub coordinates for proximity calculations
export const UPSA_CAMPUS_COORDS = {
  latitude: 5.6517,
  longitude: -0.1683,
};

export const CAMPUS_HUBS: Record<
  string,
  { latitude: number; longitude: number; label: string; badgeCode: string }
> = {
  UPSA: {
    latitude: 5.6517,
    longitude: -0.1683,
    label: "UPSA Main Gate",
    badgeCode: "GH-UPSA",
  },
  "UG-LEGON": {
    latitude: 5.6506,
    longitude: -0.1869,
    label: "UG Legon Main Gate",
    badgeCode: "GH-UG",
  },
  PENTAGON: {
    latitude: 5.6562,
    longitude: -0.1835,
    label: "Pentagon / Okponglo",
    badgeCode: "GH-PENT",
  },
};

export function getCampusHub(vicinity?: string | null) {
  const key = (vicinity || "UPSA").trim().toUpperCase();
  if (key.includes("LEGON") || key === "UG") return CAMPUS_HUBS["UG-LEGON"];
  if (key.includes("PENT")) return CAMPUS_HUBS.PENTAGON;
  return CAMPUS_HUBS.UPSA;
}

// Haversine distance in meters between two lat/lng points
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

// Format walking distance / shuttle time from the relevant campus hub
export function formatCampusProximity(
  latitude: number,
  longitude: number,
  campusVicinity?: string | null
): {
  distanceMeters: number;
  walkMinutes: number;
  label: string;
  detailLabel: string;
  badgeCode: string;
} {
  const hub = getCampusHub(campusVicinity);
  const distanceMeters = Math.max(
    50,
    calculateDistanceMeters(
      hub.latitude,
      hub.longitude,
      latitude,
      longitude
    )
  );
  // Average walking speed ~75m/min
  const walkMinutes = Math.max(1, Math.round(distanceMeters / 75));

  if (distanceMeters <= 1200) {
    const distStr =
      distanceMeters >= 1000
        ? `${(distanceMeters / 1000).toFixed(1)}km`
        : `${Math.round(distanceMeters / 10) * 10}m`;
    return {
      distanceMeters,
      walkMinutes,
      label: `${distStr} · ${walkMinutes}-min walk`,
      detailLabel: `${walkMinutes}-min walk (${distStr}) to ${hub.label}`,
      badgeCode: hub.badgeCode,
    };
  }

  const shuttleMins = Math.max(3, Math.round(distanceMeters / 350));
  const kmStr = `${(distanceMeters / 1000).toFixed(1)}km`;
  return {
    distanceMeters,
    walkMinutes,
    label: `${kmStr} · ${shuttleMins}-min trotro`,
    detailLabel: `${shuttleMins}-min trotro/shuttle (${kmStr}) from ${hub.label}`,
    badgeCode: hub.badgeCode,
  };
}

export function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (isNaN(diffMs) || diffMs < 0) return "Just now";
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return "1d ago";
  return `${days}d ago`;
}