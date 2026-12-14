import "server-only";
import { buildCompanyMetrics } from "@/lib/domain/company-metrics";
import { latestMargins, type WatchlistCurrent } from "@/lib/domain/watchlist-flags";
import { getCompanyFacts } from "./company-facts";
import { getCompanyFilings } from "./submissions";

/**
 * What one watched company looks like now (F6-2): its recent filings and its latest
 * fiscal quarter's margins, from the cached SEC adapters. Throws when SEC can't be
 * reached; callers show or skip that row.
 */
export async function loadWatchlistCurrent(cik: string): Promise<WatchlistCurrent> {
  const [facts, company] = await Promise.all([getCompanyFacts(cik), getCompanyFilings(cik)]);
  return { cik, filings: company.filings, margins: latestMargins(buildCompanyMetrics(facts)) };
}
