import { calculateDistanceMeters, UPSA_CAMPUS_COORDS } from "@/lib/utils";

export const DISCOVERY_AREAS = [
  { value: "upsa", label: "UPSA campus vicinity", keywords: ["UPSA"] },
  { value: "madina", label: "Madina", keywords: ["Madina"] },
  { value: "east-legon", label: "East Legon", keywords: ["East Legon"] },
  { value: "legon-east", label: "Legon East", keywords: ["Legon East"] },
  { value: "agbogba", label: "Agbogba", keywords: ["Agbogba"] },
] as const;

export const DISCOVERY_ROOM_TYPES = [
  { value: "1-in-a-room", label: "1 in a room" },
  { value: "2-in-a-room", label: "2 in a room" },
  { value: "3-in-a-room", label: "3 in a room" },
  { value: "4-in-a-room", label: "4 in a room" },
] as const;

export const DISCOVERY_AMENITIES = [
  { value: "wifi", label: "WiFi", terms: ["wifi", "wi-fi", "wi fi"] },
  { value: "water", label: "Water supply", terms: ["water", "borehole", "polytank"] },
  { value: "security", label: "Security", terms: ["security", "cctv", "porter", "guard"] },
  { value: "power", label: "Backup power", terms: ["generator", "genset", "backup power", "solar"] },
  { value: "bathroom", label: "Self-contained", terms: ["self-contained", "self contained", "ensuite", "en-suite"] },
  { value: "ac", label: "Air conditioning", terms: ["air conditioning", "air conditioner", "a/c", " ac "] },
] as const;

export const WALK_LIMITS = [5, 10, 15, 20, 30] as const;
export const METERS_PER_WALK_MINUTE = 75;

export interface DiscoveryFilters {
  area: string;
  walkMinutes: string;
  minPrice: string;
  maxPrice: string;
  roomTypes: string[];
  amenities: string[];
}

export const EMPTY_DISCOVERY_FILTERS: DiscoveryFilters = {
  area: "", walkMinutes: "", minPrice: "", maxPrice: "", roomTypes: [], amenities: [],
};

// The old listing form used the gate itself when GPS was omitted. Treat that
// fallback as unknown so it does not appear to be a real zero-minute walk.
export function upsaDistanceMeters(latitude: number, longitude: number): number | null {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      (Math.abs(latitude - UPSA_CAMPUS_COORDS.latitude) < 0.00001 &&
       Math.abs(longitude - UPSA_CAMPUS_COORDS.longitude) < 0.00001)) return null;
  return calculateDistanceMeters(UPSA_CAMPUS_COORDS.latitude, UPSA_CAMPUS_COORDS.longitude, latitude, longitude);
}

export function matchesDiscoveryAmenities(amenities: string[], selected: string[]): boolean {
  const text = amenities.map((item) => ` ${item.toLowerCase()} `);
  return selected.every((value) => {
    const option = DISCOVERY_AMENITIES.find((item) => item.value === value);
    return option && option.terms.some((term) => text.some((item) => item.includes(term)));
  });
}
