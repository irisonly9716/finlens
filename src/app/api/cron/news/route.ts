import { connection, type NextRequest } from "next/server";
import type { CompanyEntry } from "@/lib/domain/company-search";
import { getCompanyIndex } from "@/lib/sources/company-index";
import { isAuthorizedCron } from "@/lib/sources/cron-auth";
import { fetchGdeltArticles, GDELT_TIMEOUT_MS } from "@/lib/sources/gdelt";
import { deleteOldHeadlines, listWatchedCiks, storeHeadlines } from "@/lib/sources/news-items";
import {
  companiesToRefresh,
  CURATED_CIKS,
  refreshNews,
  type CompanyOutcome,
} from "@/lib/sources/news-refresh";
import { createSupabaseAdminClient } from "@/lib/sources/supabase-admin";

// F5-7 (#18): the daily news job. Vercel Cron calls GET /api/cron/news once a day
// (vercel.json) with `Authorization: Bearer <CRON_SECRET>`, on production only. For
// the curated companies and every watchlisted one (capped), it asks GDELT for
// headlines one company at a time, at least 5 s apart, keeps the titles that name the
// company, upserts them into `news_items`, deletes rows older than 30 days, and
// returns a count summary. Page views never call GDELT.
// Vercel: Hobby functions run at most 300 s (Fluid compute), cron delivery is best
// effort (no retries, an occasional double run), so the job is idempotent.

/** Hobby's maximum (Vercel docs, "Configuring maximum duration"). */
export const maxDuration = 300;

/** GDELT allows about one request per 5 s; keep a margin. */
const GAP_MS = 5_500;
/**
 * After a 429, a dropped connection or a timeout, wait this long and retry that company
 * once. The first production runs got 429s and dropped connections from GDELT.
 */
const RETRY_DELAY_MS = 30_000;
/** Leave time for the cleanup and the response after the last company. */
const BUDGET_MS = 270_000;
/** One company's worst case: the GDELT timeout plus the database write. */
const PER_COMPANY_MS = GDELT_TIMEOUT_MS + 5_000;

function json(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function count(outcomes: readonly CompanyOutcome[], status: CompanyOutcome["status"]): number {
  return outcomes.filter((o) => o.status === status).length;
}

export async function GET(request: NextRequest): Promise<Response> {
  // Request time only. Under Cache Components a GET handler that reads no request
  // data could be prerendered at build time (where CRON_SECRET is unset), and the
  // `dynamic` segment option Vercel suggests is removed in that mode.
  await connection();

  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret === undefined || cronSecret === "") {
    return json({ error: "not_configured" }, 503);
  }
  if (!isAuthorizedCron(request.headers.get("authorization"), cronSecret)) {
    return json({ error: "unauthorized" }, 401);
  }
  const admin = createSupabaseAdminClient();
  if (admin === null) return json({ error: "not_configured" }, 503);

  let index: CompanyEntry[];
  try {
    index = await getCompanyIndex();
  } catch (error) {
    console.error("News cron: SEC ticker file unavailable", error);
    return json({ error: "sec_unavailable" }, 502);
  }
  // A CIK can have several tickers (BRK-A, BRK-B): keep the first, as /watchlist does.
  const secNames = new Map<string, string>();
  for (const company of index) {
    if (!secNames.has(company.cik)) secNames.set(company.cik, company.name);
  }

  const watched = await listWatchedCiks(admin);
  if (!watched.ok) console.error("News cron: watchlist CIKs unavailable", { reason: watched.reason });
  const ciks = companiesToRefresh(CURATED_CIKS, watched.ok ? watched.value : []);

  const outcomes = await refreshNews(
    ciks,
    secNames,
    {
      fetchArticles: (name) => fetchGdeltArticles(name),
      store: (cik, headlines, fetchedAt) => storeHeadlines(admin, cik, headlines, fetchedAt),
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      clock: () => Date.now(),
    },
    { gapMs: GAP_MS, budgetMs: BUDGET_MS, perCompanyMs: PER_COMPANY_MS, retryDelayMs: RETRY_DELAY_MS },
  );
  const deleted = await deleteOldHeadlines(admin, new Date());
  if (!deleted.ok) console.error("News cron: cleanup failed", { reason: deleted.reason });

  const stored = count(outcomes, "stored");
  const failed = count(outcomes, "failed");
  const summary = {
    companies: outcomes.length,
    stored,
    failed,
    skipped: count(outcomes, "skipped"),
    headlines: outcomes.reduce((n, o) => n + (o.status === "stored" ? o.headlines : 0), 0),
    deleted: deleted.ok ? deleted.value : null,
    watchlist: watched.ok ? "ok" : "unavailable",
    outcomes,
  };
  // One line per run in the runtime logs: a run from the dashboard shows no response
  // body, and a run without errors would otherwise log nothing. Counts and reasons
  // only; no CIKs, so the log doesn't show which companies are on watchlists.
  const reasons: Record<string, number> = {};
  for (const o of outcomes) {
    if (o.status !== "stored") reasons[o.reason] = (reasons[o.reason] ?? 0) + 1;
  }
  console.info("News cron summary", {
    companies: summary.companies,
    stored,
    failed,
    skipped: summary.skipped,
    headlines: summary.headlines,
    deleted: summary.deleted,
    watchlist: summary.watchlist,
    reasons,
  });
  // Every attempted company failed: report it as an error in Vercel's cron log.
  return json(summary, failed > 0 && stored === 0 ? 502 : 200);
}
