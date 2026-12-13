import "server-only";
import { redirect } from "next/navigation";
import { searchCompanies, type CompanyEntry } from "@/lib/domain/company-search";
import { getCompanyIndex } from "@/lib/sources/company-index";

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment; // malformed %-escape: search for it as typed
  }
}

/**
 * Resolve a /company/[ticker]/… route's ticker segment. Unknown ticker → redirect to the
 * F1-3 search empty state (not a 404); non-canonical spelling (aapl, BRK.B) → redirect to
 * `canonicalPath(company)`. Returns null when the SEC ticker file can't be loaded.
 * Call it outside <Suspense> so the redirects are real 307s (PRD §6, no JavaScript).
 */
export async function resolveCompany(
  tickerSegment: string,
  canonicalPath: (company: CompanyEntry) => string,
): Promise<CompanyEntry | null> {
  const ticker = safeDecode(tickerSegment);

  let index: CompanyEntry[];
  try {
    index = await getCompanyIndex();
  } catch (error) {
    console.error("Failed to load SEC ticker file", error);
    return null;
  }

  const result = searchCompanies(index, ticker);
  if (result.kind !== "exact") redirect(`/search?q=${encodeURIComponent(ticker)}`);
  const company = result.company;
  if (company.ticker !== ticker) redirect(canonicalPath(company));
  return company;
}
