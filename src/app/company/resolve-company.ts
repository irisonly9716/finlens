import "server-only";
import { redirect } from "next/navigation";
import { searchCompanies, type CompanyEntry, type SearchResult } from "@/lib/domain/company-search";
import { getCompanyIndex } from "@/lib/sources/company-index";

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment; // malformed %-escape: search for it as typed
  }
}

export type CompanyLookup =
  | { kind: "found"; company: CompanyEntry }
  | { kind: "not_found"; query: string; result: SearchResult }
  | { kind: "sec_unavailable" };

/**
 * Look up a /company/[ticker]/… route's ticker segment in the cached SEC ticker index.
 * Never redirects: with Cache Components a page's redirect() can't change the status
 * (#33). Ticker case is fixed earlier, in src/proxy.ts; a spelling the proxy can't fix
 * (BRKB for BRK-B) is found through the normalized ticker key, and the page points to
 * the SEC spelling with a canonical link.
 */
export async function lookupCompany(tickerSegment: string): Promise<CompanyLookup> {
  const query = safeDecode(tickerSegment);

  let index: CompanyEntry[];
  try {
    index = await getCompanyIndex();
  } catch (error) {
    console.error("Failed to load SEC ticker file", error);
    return { kind: "sec_unavailable" };
  }

  const result = searchCompanies(index, query);
  return result.kind === "exact"
    ? { kind: "found", company: result.company }
    : { kind: "not_found", query, result };
}

/**
 * The page-side wrapper: the company, or null when SEC is unavailable. An unknown
 * ticker redirects to the search empty state, which only works with JavaScript.
 */
export async function resolveCompany(tickerSegment: string): Promise<CompanyEntry | null> {
  const lookup = await lookupCompany(tickerSegment);
  if (lookup.kind === "sec_unavailable") return null;
  if (lookup.kind === "not_found") redirect(`/search?q=${encodeURIComponent(lookup.query)}`);
  return lookup.company;
}
