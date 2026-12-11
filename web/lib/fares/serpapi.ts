import { z } from "zod";

/** What one Google Flights search tells us, trimmed to what we keep. */
export type FareResult = {
  priceInr: number | null;
  airline: string | null;
  stops: number | null;
  priceLevel: string | null;
  typicalLow: number | null;
  typicalHigh: number | null;
  /** Google's recent record of the lowest price for this search: [ISO date, ₹]. */
  history: [string, number][];
  googleFlightsUrl: string | null;
};

const flight = z.object({
  price: z.number().optional(),
  flights: z.array(z.object({ airline: z.string().optional() })).default([]),
});
const response = z.object({
  error: z.string().optional(),
  search_metadata: z
    .object({ google_flights_url: z.string().optional() })
    .optional(),
  best_flights: z.array(flight).default([]),
  other_flights: z.array(flight).default([]),
  price_insights: z
    .object({
      lowest_price: z.number().optional(),
      price_level: z.string().optional(),
      typical_price_range: z.array(z.number()).optional(),
      price_history: z.array(z.array(z.number())).default([]),
    })
    .optional(),
});

/** Turns a SerpApi Google Flights response into a FareResult. Throws on an API error. */
export function parseFlights(json: unknown): FareResult {
  const r = response.parse(json);
  if (r.error) {
    // "Google Flights hasn't returned any results" is an answer, not a failure.
    if (/hasn't returned any results|no results/i.test(r.error))
      return {
        ...empty,
        googleFlightsUrl: r.search_metadata?.google_flights_url ?? null,
      };
    throw new Error(r.error);
  }
  const all = [...r.best_flights, ...r.other_flights].filter(
    (f) => typeof f.price === "number",
  );
  const cheapest = all.sort((a, b) => a.price! - b.price!)[0];
  const pi = r.price_insights;
  const url = r.search_metadata?.google_flights_url;
  return {
    priceInr: cheapest?.price ?? pi?.lowest_price ?? null,
    airline: cheapest
      ? [
          ...new Set(cheapest.flights.map((f) => f.airline).filter(Boolean)),
        ].join(" + ") || null
      : null,
    stops: cheapest ? Math.max(0, cheapest.flights.length - 1) : null,
    priceLevel: pi?.price_level ?? null,
    typicalLow: pi?.typical_price_range?.[0] ?? null,
    typicalHigh: pi?.typical_price_range?.[1] ?? null,
    history: (pi?.price_history ?? [])
      .filter((p) => p.length >= 2)
      .map(
        ([t, price]) =>
          [new Date(t * 1000).toISOString().slice(0, 10), price] as [
            string,
            number,
          ],
      ),
    googleFlightsUrl:
      url && url.startsWith("https://www.google.com/travel/flights")
        ? url
        : null,
  };
}

const empty: FareResult = {
  priceInr: null,
  airline: null,
  stops: null,
  priceLevel: null,
  typicalLow: null,
  typicalHigh: null,
  history: [],
  googleFlightsUrl: null,
};

/** One round-trip economy search for one adult, priced in rupees for India. */
export async function searchFlights(
  q: { from: string; to: string; depart: string; ret: string },
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<FareResult> {
  const params = new URLSearchParams({
    engine: "google_flights",
    departure_id: q.from,
    arrival_id: q.to,
    outbound_date: q.depart,
    return_date: q.ret,
    type: "1",
    currency: "INR",
    hl: "en",
    gl: "in",
    adults: "1",
    api_key: apiKey,
  });
  const res = await fetchImpl(`https://serpapi.com/search.json?${params}`, {
    signal: AbortSignal.timeout(60_000),
  });
  const json = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  return parseFlights(json);
}
