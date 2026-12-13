import type { JSX } from "react";
import { addToWatchlist, removeFromWatchlist } from "@/app/actions/watchlist";

/**
 * One Add or Remove form for a company (F6-1). A plain <form> posting to a Server
 * Action, so it works without JavaScript. `label` names the company for screen
 * readers when several Remove buttons share a page.
 */
export function WatchlistButton({
  kind,
  cik,
  returnTo,
  label,
}: {
  kind: "add" | "remove";
  cik: string;
  returnTo: string;
  label: string;
}): JSX.Element {
  return (
    <form action={kind === "add" ? addToWatchlist : removeFromWatchlist}>
      <input type="hidden" name="cik" value={cik} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <button
        type="submit"
        className={
          kind === "add"
            ? "rounded bg-zinc-900 px-3 py-1 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
            : "rounded border border-zinc-400 px-3 py-1 text-sm dark:border-zinc-600"
        }
      >
        {kind === "add" ? "Add to watchlist" : "Remove"}
        <span className="sr-only"> {label}</span>
      </button>
    </form>
  );
}
