"use server";

import { redirect } from "next/navigation";
import { parseWatchlistForm } from "@/lib/domain/auth-input";
import { safeReturnPath } from "@/lib/domain/return-path";
import { getCompanyIndex } from "@/lib/sources/company-index";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/sources/supabase-server";
import * as watchlist from "@/lib/sources/watchlist";

// F6-1 (#16): add and remove companies. Plain <form>s post here, so they work without
// JavaScript; every outcome is a redirect back to the page the form came from (303
// for a no-JS POST). The user is re-checked in each action (forms.md: never trust
// that the form was only shown to a signed-in user), and the hidden fields are
// validated, never trusted.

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
      ? await watchlist.addToWatchlist(supabase, user.id, cik)
      : await watchlist.removeFromWatchlist(supabase, user.id, cik);
  if (!result.ok) console.error(`Watchlist ${kind} failed`, { reason: result.reason });
  redirect(returnTo);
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
