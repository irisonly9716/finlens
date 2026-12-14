// F1-1 URL decisions made before page rendering (#33): the proxy's ticker-case
// redirect and the /go search redirect. Pure string work, no I/O.
import type { SearchResult } from "./company-search";

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment; // malformed %-escape: keep it as typed
  }
}

/**
 * The SEC spelling of a typed /company/[ticker] segment: percent-decoded, uppercase,
 * with ".", "/" and spaces turned into "-" (brk.b → BRK-B). Takes the raw segment as
 * it appears in the URL and returns the decoded ticker.
 */
export function normalizeTickerSegment(segment: string): string {
  return safeDecode(segment)
    .toUpperCase()
    .replace(/[./\s]/g, "-");
}

/**
 * Where a search goes: an exact ticker → /company/TICKER; anything else → the search
 * page for the query (just /search for an empty query).
 */
export function searchDestination(result: SearchResult, query: string): string {
  if (result.kind === "exact") return `/company/${encodeURIComponent(result.company.ticker)}`;
  return query === "" ? "/search" : `/search?q=${encodeURIComponent(query)}`;
}
