import Link from "next/link";
import type { JSX } from "react";

/**
 * Static site header (#16). It never reads cookies or the user, so it is part of every
 * page's prerendered shell; who is signed in is shown on /watchlist and /sign-in.
 */
export function SiteHeader(): JSX.Element {
  return (
    <header className="border-b border-zinc-200 dark:border-zinc-800">
      <nav
        aria-label="Site"
        className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-3"
      >
        <Link href="/" className="font-semibold">
          FinLens
        </Link>
        <Link href="/watchlist" prefetch={false} className="underline">
          Watchlist
        </Link>
      </nav>
    </header>
  );
}
