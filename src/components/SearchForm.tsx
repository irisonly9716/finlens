import type { JSX } from "react";
import { MAX_QUERY_LENGTH } from "@/app/search/search-params";

/**
 * GET form to the /go route handler, which answers with a real 307: an exact ticker
 * → /company/TICKER, anything else → /search?q=… (#33). A plain <form>, not next/form:
 * next/form navigates on the client and prefetches its action, which is meant for a
 * page, not a route handler. Same behavior with or without JavaScript (PRD §6).
 */
export function SearchForm({ defaultValue = "" }: { defaultValue?: string }): JSX.Element {
  return (
    <form action="/go" method="get" role="search" className="flex w-full gap-2">
      <label htmlFor="company-search" className="sr-only">
        Ticker or company name
      </label>
      <input
        id="company-search"
        name="q"
        type="search"
        defaultValue={defaultValue}
        maxLength={MAX_QUERY_LENGTH}
        placeholder="Ticker or company name, e.g. AAPL or Apple"
        autoComplete="off"
        className="flex-1 rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
      />
      <button
        type="submit"
        className="rounded bg-zinc-900 px-4 py-2 font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
      >
        Search
      </button>
    </form>
  );
}
