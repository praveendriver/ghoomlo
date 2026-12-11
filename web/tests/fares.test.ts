import { readFileSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { runFareCheck, searchesThisMonth } from "@/lib/data/fare-checks";
import { listAlerts, saveSignup } from "@/lib/data/fare-watch";
import { db } from "@/lib/db";
import { signupSchema } from "@/lib/fare-watch";
import { CITY_AIRPORTS, PLACE_AIRPORTS } from "@/lib/fares/airports";
import { judgeFare } from "@/lib/fares/judge";
import { checkKey, planChecks, searchesForToday, tripFor } from "@/lib/fares/plan";
import { parseFlights } from "@/lib/fares/serpapi";
import type { FareResult } from "@/lib/fares/serpapi";
import { DESTINATIONS } from "@/lib/fare-watch";
import { CITIES } from "@/lib/schools";

const today = "2026-12-11";
const republic = { label: "Republic Day long weekend", start: "2027-01-23", end: "2027-01-26" };
const summer = { label: "Summer holidays", start: "2027-04-11", end: null };

describe("airport codes", () => {
  it("cover every home city and every wishlist place", () => {
    for (const c of CITIES) expect(CITY_AIRPORTS[c]).toMatch(/^[A-Z]{3}$/);
    for (const d of DESTINATIONS) expect(PLACE_AIRPORTS[d]).toMatch(/^[A-Z]{3}(,[A-Z]{3})*$/);
  });
});

describe("which trip we search for a window", () => {
  it("uses the whole of a short window", () => {
    expect(tripFor(republic, today)).toEqual({ depart: "2027-01-23", ret: "2027-01-26" });
  });
  it("uses a week at the start of a long or open-ended window", () => {
    expect(tripFor(summer, today)).toEqual({ depart: "2027-04-11", ret: "2027-04-17" });
    expect(tripFor({ start: "2027-05-01", end: "2027-06-30" }, "2027-04-01")).toEqual({ depart: "2027-05-01", ret: "2027-05-07" });
  });
  it("starts a window already under way a few days out, and skips one that is over or too far ahead", () => {
    expect(tripFor({ start: "2026-12-10", end: "2026-12-31" }, today)).toEqual({ depart: "2026-12-14", ret: "2026-12-20" });
    expect(tripFor({ start: "2026-12-01", end: "2026-12-13" }, today)).toBeNull();
    expect(tripFor({ start: "2027-09-01", end: null }, today)).toBeNull();
  });
});

describe("planning the day's searches", () => {
  type W = { label: string; start: string; end: string | null };
  const blr = (wishlist: string[], windows: W[] = [republic]) => ({ homeCity: "Bengaluru", wishlist, windows });
  it("checks only pilot cities, most wanted first, then soonest", () => {
    const plan = planChecks([blr(["Goa", "Kerala"]), blr(["Goa"], [republic, summer]), { ...blr(["Goa"]), homeCity: "Mumbai" }], today, new Map());
    expect(plan.map((p) => `${p.destination} ${p.depart} x${p.demand}`)).toEqual(["Goa 2027-01-23 x2", "Kerala 2027-01-23 x1", "Goa 2027-04-11 x1"]);
    expect(plan[0]).toMatchObject({ from: "BLR", to: "GOI,GOX", ret: "2027-01-26" });
  });
  it("leaves out trips checked in the last few days", () => {
    const k = checkKey({ origin: "Bengaluru", destination: "Goa", depart: "2027-01-23", ret: "2027-01-26" });
    expect(planChecks([blr(["Goa"])], today, new Map([[k, "2026-12-09"]]))).toHaveLength(0);
    expect(planChecks([blr(["Goa"])], today, new Map([[k, "2026-12-07"]]))).toHaveLength(1);
  });
  it("spreads the month's allowance over the days left", () => {
    expect(searchesForToday(0, 200, "2026-12-01", 10)).toBe(6);
    expect(searchesForToday(190, 200, "2026-12-30", 10)).toBe(5);
    expect(searchesForToday(0, 200, "2026-12-31", 10)).toBe(10);
    expect(searchesForToday(200, 200, "2026-12-15", 10)).toBe(0);
    expect(searchesForToday(199, 200, "2026-12-02", 10)).toBe(1);
  });
});

describe("reading a Google Flights result", () => {
  const fixture = JSON.parse(readFileSync(path.resolve("tests/fixtures/serpapi-del-goa.json"), "utf8"));
  it("takes the cheapest flight, Google's rating and its price record", () => {
    const r = parseFlights(fixture);
    expect(r).toMatchObject({ priceInr: 18128, airline: "IndiGo", stops: 1, priceLevel: "high", typicalLow: 10500, typicalHigh: 17000 });
    expect(r.history).toHaveLength(3);
    expect(r.history[0][0]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(r.googleFlightsUrl).toMatch(/^https:\/\/www\.google\.com\/travel\/flights/);
  });
  it("treats 'no results' as an answer and other errors as failures", () => {
    expect(parseFlights({ error: "Google Flights hasn't returned any results for this query." }).priceInr).toBeNull();
    expect(() => parseFlights({ error: "Invalid API key." })).toThrow("Invalid API key.");
  });
  it("drops a booking link that is not Google Flights", () => {
    expect(parseFlights({ ...fixture, search_metadata: { google_flights_url: "https://evil.example" } }).googleFlightsUrl).toBeNull();
  });
});

describe("deciding a fare is worth sending", () => {
  const base = { priceInr: 9000, priceLevel: "typical", typicalLow: 8000, typicalHigh: 12000 };
  it("sends fares Google rates low or that are under the usual range", () => {
    expect(judgeFare({ ...base, priceLevel: "low" }, null).good).toBe(true);
    expect(judgeFare({ ...base, priceInr: 7500 }, null)).toMatchObject({ good: true, reason: expect.stringContaining("₹8,000–₹12,000") });
  });
  it("sends a drop of a tenth or more since our last check", () => {
    expect(judgeFare(base, { priceInr: 10000, checkedOn: "2026-12-07" })).toMatchObject({ good: true, reason: expect.stringContaining("Down 10%") });
    expect(judgeFare(base, { priceInr: 9500, checkedOn: "2026-12-07" }).good).toBe(false);
  });
  it("does not send typical or high fares, or missing ones", () => {
    expect(judgeFare(base, null).good).toBe(false);
    expect(judgeFare({ ...base, priceLevel: "high", priceInr: 15000 }, null).good).toBe(false);
    expect(judgeFare({ ...base, priceInr: null }, null).good).toBe(false);
  });
});

describe("the daily fare check", () => {
  beforeAll(async () => {
    await migrate(db, { migrationsFolder: path.resolve("drizzle") });
  });
  beforeEach(async () => {
    await db.execute(sql`TRUNCATE fare_watch_signups, fare_alerts, fare_checks CASCADE`);
    delete process.env.FARE_MONTHLY_SEARCH_CAP;
    delete process.env.FARE_RUN_SEARCH_CAP;
  });
  afterAll(async () => {
    await db.$client.end();
  });

  const fare = (over: Partial<FareResult> = {}): FareResult => ({
    priceInr: 7000,
    airline: "IndiGo",
    stops: 0,
    priceLevel: "low",
    typicalLow: 8000,
    typicalHigh: 11000,
    history: [["2026-12-01", 8200]],
    googleFlightsUrl: "https://www.google.com/travel/flights?x=1",
    ...over,
  });
  const signUp = (email: string, wishlist: string[], homeCity = "Bengaluru") =>
    saveSignup(signupSchema.parse({ email, homeCity, wishlist, windowIds: [] }), [{ id: "lw", ...republic, kind: "long-weekend", basis: "" }]);

  it("searches wanted routes, stores every result, and drafts alerts only for good fares", async () => {
    await signUp("a@example.com", ["Goa", "Kerala"]);
    await signUp("b@example.com", ["Goa"], "Mumbai");
    const searched: string[] = [];
    const r = await runFareCheck(today, async (q) => {
      searched.push(q.destination);
      return q.destination === "Goa" ? fare() : fare({ priceLevel: "high", priceInr: 15000 });
    });
    expect(searched.sort()).toEqual(["Goa", "Kerala"]);
    expect(r).toMatchObject({ searched: 2, drafts: 1, failed: 0 });
    expect(await searchesThisMonth(today)).toBe(2);
    const alerts = await listAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].alert).toMatchObject({ status: "draft", destination: "Goa", priceInr: 7000, travelStart: "2027-01-23", travelEnd: "2027-01-26" });
    expect(alerts[0].alert.note).toContain("rates this fare as low");
  });

  it("keeps within the allowance and records failed searches", async () => {
    process.env.FARE_RUN_SEARCH_CAP = "1";
    await signUp("a@example.com", ["Goa", "Kerala"]);
    const r = await runFareCheck(today, async () => {
      throw new Error("Invalid API key.");
    });
    expect(r).toMatchObject({ allowed: 1, planned: 2, searched: 1, failed: 1, drafts: 0 });
    process.env.FARE_MONTHLY_SEARCH_CAP = "1";
    expect((await runFareCheck(today, async () => fare())).skippedReason).toMatch(/used up/);
  });

  it("does not check the same trip again within a few days", async () => {
    await signUp("a@example.com", ["Goa"]);
    await runFareCheck(today, async () => fare());
    const again = await runFareCheck(today, async () => fare({ priceInr: 6000 }));
    expect(again).toMatchObject({ planned: 0, searched: 0 });
    expect(await listAlerts()).toHaveLength(1);
  });

  it("does nothing without a SerpApi key", async () => {
    delete process.env.SERPAPI_KEY;
    expect((await runFareCheck(today)).skippedReason).toMatch(/SERPAPI_KEY/);
  });
});
