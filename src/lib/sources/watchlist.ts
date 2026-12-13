import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

// F6-1 (#16): the `watchlists` table, read and written with the signed-in user's
// client, so row-level security applies to every query. Queries also filter on
// user_id (defense in depth); the privacy E2E tests RLS directly. Rows are validated
// with Zod (no generated database types).

export type WatchlistResult<T> = { ok: true; value: T } | { ok: false; reason: string };

const rowsSchema = z.array(
  z.object({ cik: z.string().regex(/^[0-9]{10}$/), created_at: z.string() }),
);

/** Postgres unique violation: the company is already in the list. */
const UNIQUE_VIOLATION = "23505";

function failure(error: { code?: string; message?: string }): { ok: false; reason: string } {
  return { ok: false, reason: error.code ?? "unknown" };
}

/** The user's CIKs, newest first. */
export async function listWatchlist(
  client: SupabaseClient,
  userId: string,
): Promise<WatchlistResult<string[]>> {
  const { data, error } = await client
    .from("watchlists")
    .select("cik, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error !== null) return failure(error);
  const rows = rowsSchema.safeParse(data);
  if (!rows.success) return { ok: false, reason: "invalid_rows" };
  return { ok: true, value: rows.data.map((row) => row.cik) };
}

/** Whether `cik` is in the user's list. */
export async function isOnWatchlist(
  client: SupabaseClient,
  userId: string,
  cik: string,
): Promise<WatchlistResult<boolean>> {
  const { data, error } = await client
    .from("watchlists")
    .select("cik, created_at")
    .eq("user_id", userId)
    .eq("cik", cik)
    .limit(1);
  if (error !== null) return failure(error);
  const rows = rowsSchema.safeParse(data);
  if (!rows.success) return { ok: false, reason: "invalid_rows" };
  return { ok: true, value: rows.data.length > 0 };
}

/** Add `cik`; already being in the list counts as success. */
export async function addToWatchlist(
  client: SupabaseClient,
  userId: string,
  cik: string,
): Promise<WatchlistResult<null>> {
  const { error } = await client.from("watchlists").insert({ user_id: userId, cik });
  if (error !== null && error.code !== UNIQUE_VIOLATION) return failure(error);
  return { ok: true, value: null };
}

/** Remove `cik`; removing a company that isn't in the list is a no-op. */
export async function removeFromWatchlist(
  client: SupabaseClient,
  userId: string,
  cik: string,
): Promise<WatchlistResult<null>> {
  const { error } = await client
    .from("watchlists")
    .delete()
    .eq("user_id", userId)
    .eq("cik", cik);
  if (error !== null) return failure(error);
  return { ok: true, value: null };
}
