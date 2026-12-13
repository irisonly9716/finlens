import { NextResponse, type NextRequest } from "next/server";
import { searchCompanies, type SearchResult } from "@/lib/domain/company-search";
import { searchDestination } from "@/lib/domain/ticker-path";
import { getCompanyIndex } from "@/lib/sources/company-index";
import { parseSearchQuery } from "../search/search-params";

// F1-1 / PRD §6 (#33): the search form submits here (GET /go?q=…). A Route Handler
// returns a real 307 with or without JavaScript; a page's redirect() can't, because
// with Cache Components the prerendered shell already started a 200 response.
// Exact ticker → /company/TICKER; anything else → /search?q=…, which also shows the
// SEC-unavailable notice when the ticker file can't be loaded.
export async function GET(request: NextRequest): Promise<NextResponse> {
  const q = request.nextUrl.searchParams.getAll("q");
  const query = parseSearchQuery({ q: q.length > 1 ? q : q[0] });

  // Not an exact match, so SEC being down falls back to the search page.
  let result: SearchResult = { kind: "empty_query" };
  try {
    result = searchCompanies(await getCompanyIndex(), query);
  } catch (error) {
    console.error("Failed to load SEC ticker file", error);
  }
  return NextResponse.redirect(new URL(searchDestination(result, query), request.url), 307);
}
