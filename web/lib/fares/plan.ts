import { addDays } from "@/lib/dates";
import { CITY_AIRPORTS, PILOT_CITIES, PLACE_AIRPORTS } from "./airports";
import type { City } from "@/lib/schools";

/** How far ahead we look, and how soon a route can be checked again. */
export const LOOKAHEAD_DAYS = 180;
export const RECHECK_AFTER_DAYS = 4;
/** The earliest departure worth alerting on: families need a few days to book. */
export const MIN_LEAD_DAYS = 3;
/** Trip length used when a window is long (a summer break) or has no known end. */
export const DEFAULT_TRIP_NIGHTS = 6;
const LONG_WINDOW_DAYS = 10;

export type PlannedCheck = {
  origin: City;
  destination: string;
  from: string;
  to: string;
  depart: string;
  ret: string;
  windowLabel: string;
  /** How many sign-ups want this place in this window. */
  demand: number;
};

type SignupLike = {
  homeCity: string;
  wishlist: string[];
  windows: { label: string; start: string; end: string | null }[];
};

/**
 * The round trip we search for one travel window: leave on the first day (or as
 * soon as families could still book) and come back on the last day, or after a
 * week when the window is long or open-ended. Null when the window is too soon,
 * already over, or too far ahead.
 */
export function tripFor(
  window: { start: string; end: string | null },
  today: string,
): { depart: string; ret: string } | null {
  const earliest = addDays(today, MIN_LEAD_DAYS);
  if (window.start > addDays(today, LOOKAHEAD_DAYS)) return null;
  const depart = window.start >= earliest ? window.start : earliest;
  if (window.end && depart >= window.end) return null;
  const week = addDays(depart, DEFAULT_TRIP_NIGHTS);
  const shortWindow =
    window.end && addDays(window.start, LONG_WINDOW_DAYS) >= window.end;
  const ret =
    window.end && (shortWindow || window.end < week) ? window.end : week;
  return { depart, ret };
}

const key = (c: {
  origin: string;
  destination: string;
  depart: string;
  ret: string;
}) => `${c.origin}|${c.destination}|${c.depart}|${c.ret}`;

/**
 * Every route-and-dates combination people in the pilot cities asked for, most
 * wanted first, then soonest. Combinations checked in the last few days are left
 * out so the small search budget spreads across everything.
 */
export function planChecks(
  signups: SignupLike[],
  today: string,
  lastChecked: Map<string, string>,
): PlannedCheck[] {
  const wanted = new Map<string, PlannedCheck>();
  for (const s of signups) {
    if (!(PILOT_CITIES as readonly string[]).includes(s.homeCity)) continue;
    const origin = s.homeCity as City;
    for (const destination of s.wishlist) {
      const to = PLACE_AIRPORTS[destination];
      if (!to) continue;
      for (const w of s.windows) {
        const trip = tripFor(w, today);
        if (!trip) continue;
        const c = {
          origin,
          destination,
          from: CITY_AIRPORTS[origin],
          to,
          ...trip,
          windowLabel: w.label,
          demand: 0,
        };
        const k = key(c);
        const existing = wanted.get(k) ?? c;
        existing.demand++;
        wanted.set(k, existing);
      }
    }
  }
  const recentCutoff = addDays(today, -RECHECK_AFTER_DAYS);
  return [...wanted.values()]
    .filter((c) => {
      const last = lastChecked.get(key(c));
      return !last || last <= recentCutoff;
    })
    .sort(
      (a, b) =>
        b.demand - a.demand ||
        a.depart.localeCompare(b.depart) ||
        a.destination.localeCompare(b.destination),
    );
}

export { key as checkKey };

/**
 * How many searches this run may use: an even share of what is left of the
 * month's allowance over the days left, never more than the per-run limit.
 */
export function searchesForToday(
  usedThisMonth: number,
  monthlyCap: number,
  today: string,
  perRunCap: number,
): number {
  const [y, m, d] = today.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const daysLeft = daysInMonth - d + 1;
  const left = Math.max(0, monthlyCap - usedThisMonth);
  return Math.min(
    perRunCap,
    left,
    Math.max(left > 0 ? 1 : 0, Math.floor(left / daysLeft)),
  );
}
