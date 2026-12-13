import Link from "next/link";
import type { JSX } from "react";
import { WatchlistButton } from "@/components/WatchlistButton";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/sources/supabase-server";
import { isOnWatchlist } from "@/lib/sources/watchlist";

/**
 * The company page's watchlist control (F6-1). Signed out: a link to sign in that
 * returns here. Signed in: "Add to watchlist", or "In your watchlist" with Remove.
 * Renders nothing when Supabase isn't configured.
 */
export async function WatchlistControl({
  cik,
  ticker,
  href,
}: {
  cik: string;
  ticker: string;
  href: string;
}): Promise<JSX.Element | null> {
  const supabase = await createSupabaseServerClient();
  if (supabase === null) return null;

  const user = await getCurrentUser(supabase);
  if (user === null) {
    return (
      <p className="mt-3 text-sm">
        <Link
          href={`/sign-in?next=${encodeURIComponent(href)}`}
          prefetch={false}
          className="underline"
        >
          Sign in to add {ticker} to your watchlist
        </Link>
      </p>
    );
  }

  const listed = await isOnWatchlist(supabase, user.id, cik);
  if (!listed.ok) {
    console.error("Watchlist lookup failed", { reason: listed.reason });
    return <p className="mt-3 text-sm">The watchlist is temporarily unavailable.</p>;
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
      {listed.value ? (
        <>
          <span>
            <span aria-hidden="true">★ </span>In your watchlist
          </span>
          <WatchlistButton kind="remove" cik={cik} returnTo={href} label={`${ticker} from your watchlist`} />
        </>
      ) : (
        <WatchlistButton kind="add" cik={cik} returnTo={href} label={ticker} />
      )}
      <Link href="/watchlist" prefetch={false} className="underline">
        Your watchlist
      </Link>
    </div>
  );
}
