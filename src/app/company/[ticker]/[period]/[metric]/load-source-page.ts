import "server-only";
import type { CompanyEntry, SearchResult } from "@/lib/domain/company-search";
import { buildSourceTrail, parseSourceParams, type SourceTrail } from "@/lib/domain/source-trail";
import type { XbrlFact } from "@/lib/domain/xbrl-facts";
import { getCompanyFacts } from "@/lib/sources/company-facts";
import { lookupCompany } from "../../../resolve-company";

export type SourcePageData =
  | { kind: "not_found" }
  | { kind: "unknown_company"; query: string; result: SearchResult }
  | { kind: "sec_unavailable" }
  | { kind: "facts_unavailable" }
  | { kind: "trail"; company: CompanyEntry; trail: SourceTrail };

/**
 * Everything the F3 source page shows, for the page and its generateMetadata (both
 * SEC lookups are cached, so the second call makes no request). Never calls
 * notFound(): with Cache Components the not-found UI would only reach the page
 * through JavaScript (#33), so the page renders it in place.
 */
export async function loadSourcePage(params: {
  ticker: string;
  period: string;
  metric: string;
}): Promise<SourcePageData> {
  // Bad period or metric → not found, before any SEC request.
  const parsed = parseSourceParams(params.period, params.metric);
  if (parsed.error) return { kind: "not_found" };

  const lookup = await lookupCompany(params.ticker);
  if (lookup.kind === "sec_unavailable") return lookup;
  if (lookup.kind === "not_found") {
    return { kind: "unknown_company", query: lookup.query, result: lookup.result };
  }
  const { company } = lookup;

  let facts: XbrlFact[];
  try {
    facts = await getCompanyFacts(company.cik);
  } catch (error) {
    console.error(`Failed to load SEC companyfacts for CIK ${company.cik}`, error);
    return { kind: "facts_unavailable" };
  }
  const trail = buildSourceTrail(facts, company.cik, parsed.key, parsed.metric);
  // A valid period with no data at all for this company (e.g. FY1990) → not found.
  if (trail.kind === "no_data") return { kind: "not_found" };
  return { kind: "trail", company, trail };
}
