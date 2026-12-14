"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { parseWatchlistForm } from "@/lib/domain/auth-input";
import { safeReturnPath } from "@/lib/domain/return-path";
import { newBaseline, type WatchlistBaseline } from "@/lib/domain/watchlist-flags";
import { getCompanyIndex } from "@/lib/sources/company-index";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/sources/supabase-server";
import * as watchlist from "@/lib/sources/watchlist";
import { loadWatchlistCurrent } from "@/lib/sources/watchlist-current";

// F6-1 (#16): add and remove companies. Plain <form>s post here, so they work without
// JavaScript; every outcome is a redirect back to the page the form came from (303
// for a no-JS POST). The user is re-checked in each action (forms.md: never trust
// that the form was only shown to a signed-in user), and the hidden fields are
// validated, never trusted. F6-2 adds "Mark as seen" and "Mark all as seen", which set
// the baseline a row's change flags compare against, the same way.

type Change = "add" | "remove";

async function change(kind: Change, formData: FormData): Promise<void> {
  const raw = Object.fromEntries(formData);
  const form = parseWatchlistForm(raw);
  const returnTo = form.ok ? form.value.returnTo : safeReturnPath(raw.returnTo);
  if (!form.ok) redirect(returnTo); // tampered or malformed CIK: nothing changes

  const supabase = await createSupabaseServerClient();
  if (supabase === null) redirect(returnTo);
  const user = await getCurrentUser(supabase);
  if (user === null) redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);

  const { cik } = form.value;
  if (kind === "add" && !(await isKnownCik(cik))) redirect(returnTo);

  const result =
    kind === "add"
      ? await add(supabase, user.id, cik)
      : await watchlist.removeFromWatchlist(supabase, user.id, cik);
  // A full list is an expected outcome: the page shows it.
  if (!result.ok && result.reason !== "watchlist_full") {
    console.error(`Watchlist ${kind} failed`, { reason: result.reason });
  }
  redirect(returnTo);
}

/**
 * Add `cik` unless the list is full (WATCHLIST_LIMIT, F6-1): the company page then
 * shows "Your watchlist is full" instead of the button. A new row starts from the
 * company's current baseline (F6-2); if SEC can't be reached, from the database
 * defaults (seen_at now, no margins).
 */
async function add(
  supabase: SupabaseClient,
  userId: string,
  cik: string,
): Promise<watchlist.WatchlistResult<null>> {
  const list = await watchlist.listWatchlist(supabase, userId);
  if (!list.ok) return list;
  if (list.value.includes(cik)) return { ok: true, value: null };
  if (list.value.length >= watchlist.WATCHLIST_LIMIT) return { ok: false, reason: "watchlist_full" };
  return watchlist.addToWatchlist(supabase, userId, cik, (await baselineOf(cik)) ?? undefined);
}

/** The baseline "Mark as seen" stores for `cik` now, or null when SEC can't be reached. */
async function baselineOf(cik: string): Promise<WatchlistBaseline | null> {
  try {
    return newBaseline(await loadWatchlistCurrent(cik), new Date());
  } catch (error) {
    console.error(`Failed to load SEC data for the watchlist baseline of CIK ${cik}`, error);
    return null;
  }
}

/** Only companies in the SEC ticker index can be added (a tampered form can't insert junk). */
async function isKnownCik(cik: string): Promise<boolean> {
  try {
    return (await getCompanyIndex()).some((company) => company.cik === cik);
  } catch (error) {
    console.error("Failed to load SEC ticker file", error);
    return false;
  }
}

export async function addToWatchlist(formData: FormData): Promise<void> {
  await change("add", formData);
}

export async function removeFromWatchlist(formData: FormData): Promise<void> {
  await change("remove", formData);
}

/**
 * F6-2 "Mark as seen" for one row: its flags restart from the company's current filings
 * and margins. The CIK is validated (Zod) and the update runs as the user, so RLS limits
 * it to their own row. If SEC can't be reached, nothing changes.
 */
export async function markAsSeen(formData: FormData): Promise<void> {
  const raw = Object.fromEntries(formData);
  const form = parseWatchlistForm(raw);
  const returnTo = form.ok ? form.value.returnTo : safeReturnPath(raw.returnTo);
  if (!form.ok) redirect(returnTo);

  const supabase = await createSupabaseServerClient();
  if (supabase === null) redirect(returnTo);
  const user = await getCurrentUser(supabase);
  if (user === null) redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);

  const baseline = await baselineOf(form.value.cik);
  if (baseline !== null) {
    const result = await watchlist.markSeen(supabase, user.id, form.value.cik, baseline);
    if (!result.ok) console.error("Mark as seen failed", { reason: result.reason });
  }
  redirect(returnTo);
}

/**
 * F6-2 "Mark all as seen": every row of the user's own list (read from the database,
 * not the form). A row whose SEC data can't be loaded keeps its baseline.
 */
export async function markAllAsSeen(formData: FormData): Promise<void> {
  const returnTo = safeReturnPath(formData.get("returnTo"));
  const supabase = await createSupabaseServerClient();
  if (supabase === null) redirect(returnTo);
  const user = await getCurrentUser(supabase);
  if (user === null) redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);

  const rows = await watchlist.listWatchlist(supabase, user.id);
  if (!rows.ok) console.error("Watchlist read failed", { reason: rows.reason });
  const results = await Promise.all(
    (rows.ok ? rows.value : []).map(async (cik) => {
      const baseline = await baselineOf(cik);
      return baseline === null ? null : watchlist.markSeen(supabase, user.id, cik, baseline);
    }),
  );
  for (const result of results) {
    if (result !== null && !result.ok) console.error("Mark as seen failed", { reason: result.reason });
  }
  redirect(returnTo);
}
