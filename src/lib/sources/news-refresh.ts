import { newsName, selectHeadlines, type Headline } from "@/lib/domain/news";
import type { GdeltResult } from "./gdelt";
import type { StoreResult } from "./news-items";

// The daily news job's loop (F5-7, #18), with its I/O passed in so it can be tested
// without GDELT, Supabase or real waiting. GDELT requests run one at a time, at least
// `gapMs` apart (end of one request to the start of the next); a company is started
// only if it can finish within the time budget.

/** AAPL, JPM, MSFT: always refreshed, before watchlisted companies. */
export const CURATED_CIKS: readonly string[] = ["0000320193", "0000019617", "0000789019"];

/** At most this many companies per run, so a run fits the function's max duration. */
export const MAX_COMPANIES_PER_RUN = 20;

export interface RefreshDeps {
  fetchArticles: (name: string) => Promise<GdeltResult>;
  store: (cik: string, headlines: readonly Headline[], fetchedAt: Date) => Promise<StoreResult<number>>;
  sleep: (ms: number) => Promise<void>;
  /** Milliseconds since the epoch. */
  clock: () => number;
}

export interface RefreshOptions {
  /** Minimum time between two GDELT requests. */
  gapMs: number;
  /** Stop starting companies that couldn't finish within this time from the start. */
  budgetMs: number;
  /** Worst case for one company: the request timeout plus the database write. */
  perCompanyMs: number;
  /**
   * After a throttled, dropped or timed-out GDELT request, wait this long and retry
   * that company once, if the retry can still finish within the budget. Unset: no retry.
   */
  retryDelayMs?: number;
}

/** GDELT failures worth one retry: throttling (429), a dropped connection, a timeout. */
function isRetryable(reason: string): boolean {
  return reason === "rate_limited" || reason === "timeout" || reason.startsWith("network_error");
}

export type CompanyOutcome =
  | { cik: string; status: "stored"; headlines: number }
  | { cik: string; status: "skipped"; reason: "unknown_cik" | "no_name" | "out_of_time" }
  | { cik: string; status: "failed"; reason: string };

/** Curated CIKs first, then watchlisted ones, each once, at most `max`. */
export function companiesToRefresh(
  curated: readonly string[],
  watched: readonly string[],
  max: number = MAX_COMPANIES_PER_RUN,
): string[] {
  return [...new Set([...curated, ...watched])].slice(0, max);
}

/** Fetches, filters and stores headlines for each company in order. */
export async function refreshNews(
  ciks: readonly string[],
  secNames: ReadonlyMap<string, string>,
  deps: RefreshDeps,
  options: RefreshOptions,
): Promise<CompanyOutcome[]> {
  const start = deps.clock();
  let lastRequestEnd: number | null = null;
  const outcomes: CompanyOutcome[] = [];

  for (const cik of ciks) {
    const secName = secNames.get(cik);
    if (secName === undefined) {
      outcomes.push({ cik, status: "skipped", reason: "unknown_cik" });
      continue;
    }
    const { name } = newsName(secName);
    if (name === null) {
      outcomes.push({ cik, status: "skipped", reason: "no_name" });
      continue;
    }
    if (deps.clock() - start + options.gapMs + options.perCompanyMs > options.budgetMs) {
      outcomes.push({ cik, status: "skipped", reason: "out_of_time" });
      continue;
    }

    if (lastRequestEnd !== null) {
      const wait = options.gapMs - (deps.clock() - lastRequestEnd);
      if (wait > 0) await deps.sleep(wait);
    }
    let result = await deps.fetchArticles(name);
    lastRequestEnd = deps.clock();
    if (
      !result.ok &&
      options.retryDelayMs !== undefined &&
      isRetryable(result.reason) &&
      deps.clock() - start + options.retryDelayMs + options.perCompanyMs <= options.budgetMs
    ) {
      await deps.sleep(options.retryDelayMs);
      result = await deps.fetchArticles(name);
      lastRequestEnd = deps.clock();
    }
    if (!result.ok) {
      outcomes.push({ cik, status: "failed", reason: result.reason });
      continue;
    }

    const now = new Date(deps.clock());
    const stored = await deps.store(cik, selectHeadlines(result.articles, name, now), now);
    outcomes.push(
      stored.ok
        ? { cik, status: "stored", headlines: stored.value }
        : { cik, status: "failed", reason: `store_${stored.reason}` },
    );
  }
  return outcomes;
}
