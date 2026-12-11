import type { City } from "@/lib/schools";

/**
 * Airport codes searched for each home city and wishlist place. Google Flights
 * takes several codes separated by commas and returns the cheapest across them.
 * Places without an airport of their own use the nearest one with scheduled flights.
 */
export const CITY_AIRPORTS: Record<City, string> = {
  Bengaluru: "BLR",
  Mumbai: "BOM",
  "Delhi NCR": "DEL",
  Hyderabad: "HYD",
  Chennai: "MAA",
  Pune: "PNQ",
  Kolkata: "CCU",
};

export const PLACE_AIRPORTS: Record<string, string> = {
  Goa: "GOI,GOX",
  Kerala: "COK,TRV",
  Jaipur: "JAI",
  Udaipur: "UDR",
  Kashmir: "SXR",
  Ladakh: "IXL",
  // Kullu–Bhuntar, the airport nearest Manali; few flights, so often no result.
  Manali: "KUU",
  Andamans: "IXZ",
  Agra: "AGR",
  Varanasi: "VNS",
  Dubai: "DXB",
  Singapore: "SIN",
  Thailand: "BKK,HKT",
  Bali: "DPS",
  Maldives: "MLE",
  Vietnam: "SGN,HAN",
};

/** Cities where the fare check runs during the pilot. Sign-ups from other cities are kept for later. */
export const PILOT_CITIES: readonly City[] = ["Bengaluru"];
