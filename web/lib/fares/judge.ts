const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/** A drop this large since our last check counts as news even when Google calls the price typical. */
export const DROP_SHARE = 0.1;

export type Verdict = { good: boolean; reason: string };

/**
 * Whether a fare is worth telling families about, and why in plain words.
 * Good means Google Flights rates it low, it is under the usual range, or it
 * fell by a tenth or more since we last looked.
 */
export function judgeFare(
  now: {
    priceInr: number | null;
    priceLevel: string | null;
    typicalLow: number | null;
    typicalHigh: number | null;
  },
  previous: { priceInr: number; checkedOn: string } | null,
): Verdict {
  if (now.priceInr == null) return { good: false, reason: "No flights found." };
  const range =
    now.typicalLow && now.typicalHigh
      ? ` Usually ${inr.format(now.typicalLow)}–${inr.format(now.typicalHigh)}.`
      : "";
  if (
    now.priceLevel === "low" ||
    (now.typicalLow != null && now.priceInr < now.typicalLow)
  ) {
    return {
      good: true,
      reason: `Google Flights rates this fare as low.${range}`,
    };
  }
  if (previous && now.priceInr <= previous.priceInr * (1 - DROP_SHARE)) {
    const pct = Math.round((1 - now.priceInr / previous.priceInr) * 100);
    return {
      good: true,
      reason: `Down ${pct}% since we checked on ${previous.checkedOn} (${inr.format(previous.priceInr)}).${range}`,
    };
  }
  const level = now.priceLevel
    ? `Google Flights rates this fare as ${now.priceLevel}.`
    : "No rating from Google Flights.";
  return { good: false, reason: `${level}${range}` };
}
