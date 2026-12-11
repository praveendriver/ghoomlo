"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { approveAlert, runFareCheck } from "@/lib/data/fare-checks";
import {
  createAlert,
  deleteAlert,
  removeSignup,
  saveSignup,
} from "@/lib/data/fare-watch";
import { todayIso } from "@/lib/dates";
import {
  alertSchema,
  customWindowsSchema,
  signupSchema,
} from "@/lib/fare-watch";
import { windowsFor } from "@/lib/windows";
import type { TravelWindow } from "@/lib/windows";
import { fieldErrors } from "@/lib/validation";
import { textValues } from "./state";
import type { FormState } from "./state";

export async function fareWatchSignupAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const values = textValues(form);
  // A field real people never see or fill in; automated form-fillers usually do.
  if (String(form.get("website") ?? "") !== "") redirect("/fare-watch/thanks");

  const listed = String(form.get("school") ?? "");
  const parsed = signupSchema.safeParse({
    email: form.get("email"),
    homeCity: form.get("homeCity") ?? "",
    school: listed === "other" ? String(form.get("schoolOther") ?? "") : listed,
    wishlist: form.getAll("wishlist"),
    windowIds: form.getAll("window"),
  });
  if (!parsed.success)
    return { fieldErrors: fieldErrors(parsed.error), values };

  // Offered windows are rebuilt on the server from the city and school, never taken from the form as-is.
  const today = todayIso();
  const offered = windowsFor(parsed.data.homeCity, parsed.data.school, today);
  const chosen: TravelWindow[] = offered.filter((w) =>
    parsed.data.windowIds.includes(w.id),
  );
  let rawCustom: unknown = [];
  try {
    rawCustom = JSON.parse(String(form.get("custom") ?? "[]"));
  } catch {
    rawCustom = null;
  }
  const custom = customWindowsSchema(today).safeParse(rawCustom);
  if (!custom.success)
    return {
      fieldErrors: { windowIds: custom.error.issues[0].message },
      values,
    };
  for (const c of custom.data) {
    chosen.push({
      id: `custom-${c.start}-${c.end}`,
      label: "Your dates",
      start: c.start,
      end: c.end,
      kind: "custom",
      basis: "Added by you.",
    });
  }
  if (!chosen.length)
    return {
      fieldErrors: { windowIds: "Pick at least one time you could travel" },
      values,
    };
  const token = await saveSignup(parsed.data, chosen);
  redirect(`/fare-watch/thanks?t=${encodeURIComponent(token)}`);
}

export async function unsubscribeAction(form: FormData): Promise<void> {
  await removeSignup(String(form.get("token") ?? ""));
  redirect("/fare-watch/unsubscribe?done=1");
}

export async function createAlertAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  await requireAdmin();
  const values = textValues(form);
  const parsed = alertSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return { fieldErrors: fieldErrors(parsed.error), values };
  await createAlert(parsed.data);
  revalidatePath("/admin/fare-watch");
  return { saved: true };
}

export async function deleteAlertAction(form: FormData): Promise<void> {
  await requireAdmin();
  await deleteAlert(String(form.get("code") ?? ""));
  revalidatePath("/admin/fare-watch");
}

export async function approveAlertAction(form: FormData): Promise<void> {
  await requireAdmin();
  await approveAlert(String(form.get("code") ?? ""));
  revalidatePath("/admin/fare-watch");
}

export async function runFareCheckAction(_prev: FormState): Promise<FormState> {
  void _prev;
  await requireAdmin();
  const r = await runFareCheck(todayIso());
  revalidatePath("/admin/fare-watch");
  if (r.skippedReason) return { error: r.skippedReason };
  if (r.planned === 0)
    return {
      message:
        "Nothing to check: no Bengaluru sign-ups with upcoming dates, or every route was checked in the last few days.",
    };
  return {
    message: `Searched ${r.searched} of ${r.planned} routes waiting (today's allowance: ${r.allowed}). ${r.drafts} good ${r.drafts === 1 ? "fare" : "fares"} drafted${r.failed ? `, ${r.failed} searches failed` : ""}.`,
  };
}
