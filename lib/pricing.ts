export interface BookingPricing {
  fullYearPrice: number;
  semesterPrice: number;
  selectedPrice: number;
  scoutFee: number;
  totalAmount: number;
}

export const SCOUT_BOOKING_FEE_GHS = 60;
const SEMESTER_RATIO = 0.535;

/**
 * Computes consistent academic year & semester rent totals regardless of whether
 * the room's base listing price is quoted per YEAR or per SEMESTER.
 */
export function calculateBookingPricing(
  basePrice: number,
  pricePeriod: string,
  term: "full" | "semester"
): BookingPricing {
  const normalizedPeriod = pricePeriod.toUpperCase();
  const fullYearPrice =
    normalizedPeriod === "SEMESTER"
      ? Math.round(basePrice / SEMESTER_RATIO)
      : Math.round(basePrice);
  const semesterPrice =
    normalizedPeriod === "SEMESTER"
      ? Math.round(basePrice)
      : Math.round(basePrice * SEMESTER_RATIO);

  const selectedPrice = term === "semester" ? semesterPrice : fullYearPrice;
  const scoutFee = SCOUT_BOOKING_FEE_GHS;

  return {
    fullYearPrice,
    semesterPrice,
    selectedPrice,
    scoutFee,
    totalAmount: selectedPrice + scoutFee,
  };
}
