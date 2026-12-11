import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { runFareCheck } from "@/lib/data/fare-checks";
import { todayIso } from "@/lib/dates";

// Searches can take a while; allow the whole run to finish.
export const maxDuration = 300;

function authorised(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = Buffer.from(
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "",
  );
  const want = Buffer.from(secret);
  return given.length === want.length && timingSafeEqual(given, want);
}

/**
 * Called once a day by an outside scheduler with `Authorization: Bearer <CRON_SECRET>`.
 * Answers at once and runs the check afterwards, because free schedulers give up
 * on slow requests. Results appear on the admin page.
 */
export async function POST(req: Request) {
  if (!authorised(req)) return new Response("Not found", { status: 404 });
  const today = todayIso();
  after(async () => {
    const summary = await runFareCheck(today);
    console.log("fare check", JSON.stringify(summary));
  });
  return Response.json({ started: true }, { status: 202 });
}
