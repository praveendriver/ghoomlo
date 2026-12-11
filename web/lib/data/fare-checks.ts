import "server-only";
import { randomBytes } from "node:crypto";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { addDays } from "@/lib/dates";
import { judgeFare } from "@/lib/fares/judge";
import { checkKey, planChecks, searchesForToday } from "@/lib/fares/plan";
import type { PlannedCheck } from "@/lib/fares/plan";
import { searchFlights } from "@/lib/fares/serpapi";
import type { FareResult } from "@/lib/fares/serpapi";

const {
  fareChecks: checks,
  fareAlerts: alerts,
  fareWatchSignups: signups,
} = schema;

export const FARE_SOURCE = "Google Flights (via SerpApi)";

function envInt(name: string, fallback: number): number {
  const n = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** The pilot uses SerpApi's free plan (250 searches a month); keep a margin for manual checks. */
export function limits() {
  return {
    monthly: envInt("FARE_MONTHLY_SEARCH_CAP", 200),
    perRun: envInt("FARE_RUN_SEARCH_CAP", 10),
  };
}

/** Searches made since the first of this month, India time. */
export async function searchesThisMonth(today: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(checks)
    .where(
      sql`(${checks.checkedAt} at time zone 'Asia/Kolkata')::date >= ${today.slice(0, 8) + "01"}::date`,
    );
  return row?.n ?? 0;
}

export async function listRecentChecks(limit = 40) {
  return db.select().from(checks).orderBy(desc(checks.checkedAt)).limit(limit);
}

export type RunSummary = {
  allowed: number;
  planned: number;
  searched: number;
  drafts: number;
  failed: number;
  skippedReason?: string;
};

type Searcher = (q: PlannedCheck) => Promise<FareResult>;

let running = false;

/**
 * Searches the most wanted routes within today's share of the search allowance,
 * stores every result, and drafts an alert for each fare worth sending. Alerts
 * stay as drafts until someone approves them on the admin page.
 */
export async function runFareCheck(
  today: string,
  search?: Searcher,
): Promise<RunSummary> {
  const apiKey = process.env.SERPAPI_KEY;
  const searcher: Searcher | null =
    search ?? (apiKey ? (q) => searchFlights(q, apiKey) : null);
  const empty = { allowed: 0, planned: 0, searched: 0, drafts: 0, failed: 0 };
  if (!searcher) return { ...empty, skippedReason: "SERPAPI_KEY is not set." };
  if (running)
    return { ...empty, skippedReason: "A fare check is already running." };
  running = true;
  try {
    const { monthly, perRun } = limits();
    const allowed = searchesForToday(
      await searchesThisMonth(today),
      monthly,
      today,
      perRun,
    );
    const people = await db
      .select({
        homeCity: signups.homeCity,
        wishlist: signups.wishlist,
        windows: signups.windows,
      })
      .from(signups);
    const recent = await db
      .select({
        origin: checks.origin,
        destination: checks.destination,
        depart: checks.departDate,
        ret: checks.returnDate,
        at: sql<string>`max(${checks.checkedAt})::date::text`,
      })
      .from(checks)
      .where(
        gte(checks.checkedAt, new Date(`${addDays(today, -30)}T00:00:00Z`)),
      )
      .groupBy(
        checks.origin,
        checks.destination,
        checks.departDate,
        checks.returnDate,
      );
    const lastChecked = new Map(recent.map((r) => [checkKey(r), r.at]));
    const plan = planChecks(people, today, lastChecked);
    const summary: RunSummary = {
      allowed,
      planned: plan.length,
      searched: 0,
      drafts: 0,
      failed: 0,
    };
    if (allowed === 0)
      return {
        ...summary,
        skippedReason: "This month's search allowance is used up.",
      };

    for (const q of plan.slice(0, allowed)) {
      const route = {
        origin: q.origin,
        destination: q.destination,
        departDate: q.depart,
        returnDate: q.ret,
        windowLabel: q.windowLabel,
        source: FARE_SOURCE,
      };
      let result: FareResult;
      try {
        result = await searcher(q);
      } catch (e) {
        summary.searched++;
        summary.failed++;
        await db
          .insert(checks)
          .values({
            ...route,
            status: "error",
            error: String(e instanceof Error ? e.message : e).slice(0, 300),
          });
        continue;
      }
      summary.searched++;
      const [previous] = await db
        .select({ priceInr: checks.priceInr, at: checks.checkedAt })
        .from(checks)
        .where(
          and(
            eq(checks.origin, q.origin),
            eq(checks.destination, q.destination),
            eq(checks.departDate, q.depart),
            eq(checks.returnDate, q.ret),
            eq(checks.status, "ok"),
          ),
        )
        .orderBy(desc(checks.checkedAt))
        .limit(1);
      await db
        .insert(checks)
        .values({
          ...route,
          status: result.priceInr == null ? "no-flights" : "ok",
          ...result,
        });

      const verdict = judgeFare(
        result,
        previous?.priceInr != null
          ? {
              priceInr: previous.priceInr,
              checkedOn: previous.at.toISOString().slice(0, 10),
            }
          : null,
      );
      if (!verdict.good || result.priceInr == null || !result.googleFlightsUrl)
        continue;
      // Skip if a fare at least as good for the same trip was drafted or sent this past week.
      const [same] = await db
        .select({ id: alerts.id })
        .from(alerts)
        .where(
          and(
            eq(alerts.origin, q.origin),
            eq(alerts.destination, q.destination),
            eq(alerts.travelStart, q.depart),
            eq(alerts.travelEnd, q.ret),
            sql`${alerts.priceInr} <= ${result.priceInr}`,
            gte(alerts.createdAt, new Date(`${addDays(today, -7)}T00:00:00Z`)),
          ),
        )
        .limit(1);
      if (same) continue;
      await db.insert(alerts).values({
        code: randomBytes(5).toString("base64url"),
        origin: q.origin,
        destination: q.destination,
        breakLabel: q.windowLabel,
        travelStart: q.depart,
        travelEnd: q.ret,
        priceInr: result.priceInr,
        seenOn: today,
        source: FARE_SOURCE,
        targetUrl: result.googleFlightsUrl,
        status: "draft",
        note: [
          verdict.reason,
          result.airline
            ? `${result.airline}, ${result.stops ? `${result.stops} stop${result.stops > 1 ? "s" : ""}` : "non-stop"}.`
            : "",
        ]
          .filter(Boolean)
          .join(" "),
      });
      summary.drafts++;
    }
    return summary;
  } finally {
    running = false;
  }
}

export async function approveAlert(code: string): Promise<void> {
  await db.update(alerts).set({ status: "ready" }).where(eq(alerts.code, code));
}
