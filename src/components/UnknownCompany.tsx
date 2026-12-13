import type { JSX } from "react";
import type { SearchResult } from "@/lib/domain/company-search";
import { SearchForm } from "./SearchForm";
import { SearchResults } from "./SearchResults";

/**
 * F1-3 on /company/[ticker]/… for a ticker the SEC file doesn't have: the same empty
 * state with suggestions as /search?q=…, rendered in place with status 200 (and a
 * noindex tag from the page's generateMetadata). Not a redirect: with Cache Components
 * a page's redirect() only works with JavaScript (#33).
 */
export function UnknownCompany({
  query,
  result,
}: {
  query: string;
  result: SearchResult;
}): JSX.Element {
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Search companies</h1>
      <SearchForm defaultValue={query} />
      <div className="mt-6">
        <SearchResults query={query} result={result} />
      </div>
    </>
  );
}
