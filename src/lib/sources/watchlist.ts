import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { WatchlistBaseline } from "@/lib/domain/watchlist-flags";

// F6-1 (#16): the `watchlists` table, read and written with the signed-in user's
// client, so row-level security applies to every query. Queries also filter on
// user_id (defense in depth); the privacy E2E tests RLS directly. Rows are validated
// with Zod (no generated database types).

export type WatchlistResult<T> = { ok: true; value: T } | { ok: false; reason: string };

/**
 * Most companies in one watchlist (F6-1). A cold /watchlist view needs two SEC requests
 * per company (facts and filings), so 20 keeps it within SEC fair access.
 */
export const WATCHLIST_LIMIT = 20;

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

/**
 * Add `cik`; already being in the list counts as success (and keeps the existing
 * baseline). With a `baseline` (F6-2), the row starts from it; without one, seen_at is
 * the database default now() and seen_margins null.
 */
export async function addToWatchlist(
  client: SupabaseClient,
  userId: string,
  cik: string,
  baseline?: WatchlistBaseline,
): Promise<WatchlistResult<null>> {
  const row: { user_id: string; cik: string; seen_at?: string; seen_margins?: unknown } =
    baseline === undefined
      ? { user_id: userId, cik }
      : { user_id: userId, cik, seen_at: baseline.seenAt, seen_margins: baseline.seenMargins };
  const { error } = await client.from("watchlists").insert(row);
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

// F6-2 (#16): each row's baseline, read and set by its owner. RLS allows updating only
// seen_at and seen_margins of one's own rows (migration 20261213230000).

const marginSnapshotSchema = z.object({
  period: z.string(),
  gross_margin: z.number().nullable(),
  operating_margin: z.number().nullable(),
  net_margin: z.number().nullable(),
});

const baselineRowsSchema = z.array(
  z.object({
    cik: z.string().regex(/^[0-9]{10}$/),
    seen_at: z.string(),
    // A malformed snapshot only means no margin flags until the next Mark as seen.
    seen_margins: marginSnapshotSchema.nullable().catch(null),
  }),
);

export interface WatchlistRow extends WatchlistBaseline {
  cik: string;
}

/** The user's rows with their baselines, newest first. */
export async function listWatchlistRows(
  client: SupabaseClient,
  userId: string,
): Promise<WatchlistResult<WatchlistRow[]>> {
  const { data, error } = await client
    .from("watchlists")
    .select("cik, seen_at, seen_margins")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error !== null) return failure(error);
  const rows = baselineRowsSchema.safeParse(data);
  if (!rows.success) return { ok: false, reason: "invalid_rows" };
  return {
    ok: true,
    value: rows.data.map((row) => ({
      cik: row.cik,
      seenAt: row.seen_at,
      seenMargins: row.seen_margins,
    })),
  };
}

/** Set the baseline of the user's row for `cik` ("Mark as seen"); no row is a no-op. */
export async function markSeen(
  client: SupabaseClient,
  userId: string,
  cik: string,
  baseline: WatchlistBaseline,
): Promise<WatchlistResult<null>> {
  const { error } = await client
    .from("watchlists")
    .update({ seen_at: baseline.seenAt, seen_margins: baseline.seenMargins })
    .eq("user_id", userId)
    .eq("cik", cik);
  if (error !== null) return failure(error);
  return { ok: true, value: null };
}
