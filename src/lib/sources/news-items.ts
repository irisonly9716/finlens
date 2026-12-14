import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { HEADLINE_WINDOW_DAYS, MAX_HEADLINES, type Headline } from "@/lib/domain/news";

// F5-7 (#18): the `news_items` table. The news cron writes it with the secret-key
// client (supabase-admin.ts); pages read it with the anonymous publishable-key client
// (supabase-public.ts), which RLS allows. Only headline, publisher domain, URL and
// publish time are stored, never article bodies. Rows are validated with Zod.

export type StoreResult<T> = { ok: true; value: T } | { ok: false; reason: string };

const WINDOW_MS = HEADLINE_WINDOW_DAYS * 24 * 60 * 60 * 1000;

function failure(error: { code?: string }): { ok: false; reason: string } {
  return { ok: false, reason: error.code ?? "unknown" };
}

const cikRowsSchema = z.array(z.object({ cik: z.string().regex(/^[0-9]{10}$/) }));

/**
 * The distinct CIKs on anyone's watchlist, in first-seen order. Needs the secret-key
 * client (RLS hides other users' rows) and selects only `cik`, never user ids.
 */
export async function listWatchedCiks(admin: SupabaseClient): Promise<StoreResult<string[]>> {
  const { data, error } = await admin.from("watchlists").select("cik");
  if (error !== null) return failure(error);
  const rows = cikRowsSchema.safeParse(data);
  if (!rows.success) return { ok: false, reason: "invalid_rows" };
  return { ok: true, value: [...new Set(rows.data.map((row) => row.cik))] };
}

/** Insert or update one company's headlines, keyed by (cik, url). */
export async function storeHeadlines(
  admin: SupabaseClient,
  cik: string,
  headlines: readonly Headline[],
  fetchedAt: Date,
): Promise<StoreResult<number>> {
  if (headlines.length === 0) return { ok: true, value: 0 };
  const rows = headlines.map((h) => ({
    cik,
    url: h.url,
    title: h.title,
    domain: h.domain,
    published_at: h.publishedAt.toISOString(),
    fetched_at: fetchedAt.toISOString(),
  }));
  const { error } = await admin.from("news_items").upsert(rows, { onConflict: "cik,url" });
  if (error !== null) return failure(error);
  return { ok: true, value: rows.length };
}

/** Delete every headline published before `now` − 30 days; returns how many. */
export async function deleteOldHeadlines(
  admin: SupabaseClient,
  now: Date,
): Promise<StoreResult<number>> {
  const cutoff = new Date(now.getTime() - WINDOW_MS).toISOString();
  const { error, count } = await admin
    .from("news_items")
    .delete({ count: "exact" })
    .lt("published_at", cutoff);
  if (error !== null) return failure(error);
  return { ok: true, value: count ?? 0 };
}

const headlineRowsSchema = z.array(
  z.object({
    url: z.string(),
    title: z.string(),
    domain: z.string(),
    published_at: z.string(),
  }),
);

/** One company's headlines from the last 30 days, newest first, at most 10. */
export async function listRecentHeadlines(
  client: SupabaseClient,
  cik: string,
  now: Date,
): Promise<StoreResult<Headline[]>> {
  const cutoff = new Date(now.getTime() - WINDOW_MS).toISOString();
  const { data, error } = await client
    .from("news_items")
    .select("url, title, domain, published_at")
    .eq("cik", cik)
    .gte("published_at", cutoff)
    .lte("published_at", now.toISOString())
    .order("published_at", { ascending: false })
    .limit(MAX_HEADLINES);
  if (error !== null) return failure(error);
  const rows = headlineRowsSchema.safeParse(data);
  if (!rows.success) return { ok: false, reason: "invalid_rows" };
  const headlines: Headline[] = [];
  for (const row of rows.data) {
    const publishedAt = new Date(row.published_at);
    if (Number.isNaN(publishedAt.getTime())) continue;
    headlines.push({ url: row.url, title: row.title, domain: row.domain, publishedAt });
  }
  return { ok: true, value: headlines };
}
