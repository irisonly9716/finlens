import type { Metadata } from "next";
import Link from "next/link";
import type { JSX, ReactNode } from "react";
import { markAllAsSeen, markAsSeen } from "@/app/actions/watchlist";
import { AuthNotConfigured } from "@/components/AuthNotConfigured";
import { companyHref } from "@/components/SearchResults";
import { SignedInAs } from "@/components/SignedInAs";
import { WatchlistButton } from "@/components/WatchlistButton";
import { WatchlistFlags } from "@/components/WatchlistFlags";
import type { CompanyEntry } from "@/lib/domain/company-search";
import { watchlistFlags, type WatchlistFlag } from "@/lib/domain/watchlist-flags";
import { getCompanyIndex } from "@/lib/sources/company-index";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/sources/supabase-server";
import { listWatchlistRows, WATCHLIST_LIMIT, type WatchlistRow } from "@/lib/sources/watchlist";
import { loadWatchlistCurrent } from "@/lib/sources/watchlist-current";

// A private page: never indexed, whoever is signed in.
export const metadata: Metadata = { title: "Watchlist · FinLens", robots: { index: false } };

// PRD §6: works without JavaScript, so the user is read outside <Suspense> and
// `instant = false` accepts the route blocking on cookies. Signed out, the page renders
// a sign-in link in place (200) instead of redirect(), which would be stuck at 200
// without JavaScript under Cache Components (#33).
export const instant = false;

function Shell({ children }: { children: ReactNode }): JSX.Element {
  return (
    <main className="mx-auto flex w-full min-w-0 max-w-5xl flex-1 flex-col gap-6 px-4 py-12">
      <h1 className="text-2xl font-semibold">Watchlist</h1>
      {children}
    </main>
  );
}

/** CIK → company from the cached SEC ticker index; empty if SEC is unavailable. */
async function companiesByCik(): Promise<Map<string, CompanyEntry>> {
  const byCik = new Map<string, CompanyEntry>();
  try {
    // A CIK can have several tickers (BRK-A, BRK-B): keep the first.
    for (const company of await getCompanyIndex()) {
      if (!byCik.has(company.cik)) byCik.set(company.cik, company);
    }
  } catch (error) {
    console.error("Failed to load SEC ticker file", error);
  }
  return byCik;
}

/** A row with its F6-2 flags; null flags when its SEC data couldn't be loaded. */
interface FlaggedRow extends WatchlistRow {
  flags: WatchlistFlag[] | null;
}

/**
 * Each row's flags against its baseline. Companies load in parallel; sec.ts spaces the
 * uncached SEC requests (at most 2 per company, WATCHLIST_LIMIT companies).
 */
async function withFlags(rows: readonly WatchlistRow[]): Promise<FlaggedRow[]> {
  return Promise.all(
    rows.map(async (row): Promise<FlaggedRow> => {
      try {
        return { ...row, flags: watchlistFlags(row, await loadWatchlistCurrent(row.cik)) };
      } catch (error) {
        console.error(`Failed to load SEC data for watchlist CIK ${row.cik}`, error);
        return { ...row, flags: null };
      }
    }),
  );
}

const SECONDARY_BUTTON = "rounded border border-zinc-400 px-3 py-1 text-sm dark:border-zinc-600";

function MarkAsSeenButton({ cik, label }: { cik: string; label: string }): JSX.Element {
  return (
    <form action={markAsSeen}>
      <input type="hidden" name="cik" value={cik} />
      <input type="hidden" name="returnTo" value="/watchlist" />
      <button type="submit" className={SECONDARY_BUTTON}>
        Mark as seen<span className="sr-only"> for {label}</span>
      </button>
    </form>
  );
}

function WatchlistTable({
  rows,
  companies,
}: {
  rows: FlaggedRow[];
  companies: Map<string, CompanyEntry>;
}): JSX.Element {
  if (rows.length === 0) {
    return (
      <p>
        Your watchlist is empty. Search for a company and choose &ldquo;Add to watchlist&rdquo; on its
        page.
      </p>
    );
  }
  return (
    <>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Flags show new 10-K, 10-Q and 8-K filings (amendments included) and moves of more than 3
        percentage points in the latest quarter&apos;s gross, operating or net margin since you last
        marked a company as seen. {rows.length} of {WATCHLIST_LIMIT} companies.
      </p>
      <form action={markAllAsSeen}>
        <input type="hidden" name="returnTo" value="/watchlist" />
        <button type="submit" className={SECONDARY_BUTTON}>
          Mark all as seen
        </button>
      </form>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Companies in your watchlist</caption>
          <thead>
            <tr className="border-b border-zinc-300 dark:border-zinc-700">
              <th scope="col" className="py-2 pr-4">
                Company
              </th>
              <th scope="col" className="py-2 pr-4">
                Ticker
              </th>
              <th scope="col" className="py-2 pr-4">
                CIK
              </th>
              <th scope="col" className="py-2 pr-4">
                Changes since marked as seen
              </th>
              <th scope="col" className="py-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ cik, flags, seenMargins }) => {
              const company = companies.get(cik);
              const name = company?.name ?? `CIK ${cik}`;
              const short = company?.ticker ?? name;
              return (
                <tr key={cik} className="border-b border-zinc-200 align-top dark:border-zinc-800">
                  <td className="py-2 pr-4">
                    {company ? (
                      <Link href={companyHref(company)} className="underline">
                        {company.name}
                      </Link>
                    ) : (
                      name
                    )}
                  </td>
                  <td className="py-2 pr-4 font-mono">{company?.ticker ?? "—"}</td>
                  <td className="py-2 pr-4 font-mono">{cik}</td>
                  <td className="py-2 pr-4">
                    <WatchlistFlags
                      flags={flags}
                      label={`Changes for ${short}`}
                      hasMarginBaseline={seenMargins !== null}
                    />
                  </td>
                  <td className="py-2">
                    <div className="flex flex-wrap gap-2">
                      <MarkAsSeenButton cik={cik} label={short} />
                      <WatchlistButton
                        kind="remove"
                        cik={cik}
                        returnTo="/watchlist"
                        label={`${short} from your watchlist`}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default async function WatchlistPage(): Promise<JSX.Element> {
  const supabase = await createSupabaseServerClient();
  if (supabase === null) {
    return (
      <Shell>
        <AuthNotConfigured />
      </Shell>
    );
  }

  const user = await getCurrentUser(supabase);
  if (user === null) {
    return (
      <Shell>
        <p>Your watchlist is private. Sign in to see it.</p>
        <p>
          <Link href="/sign-in?next=%2Fwatchlist" prefetch={false} className="underline">
            Sign in
          </Link>{" "}
          or{" "}
          <Link href="/sign-up" prefetch={false} className="underline">
            create an account
          </Link>
          .
        </p>
      </Shell>
    );
  }

  const [list, companies] = await Promise.all([listWatchlistRows(supabase, user.id), companiesByCik()]);
  if (!list.ok) console.error("Watchlist read failed", { reason: list.reason });
  const rows = list.ok ? await withFlags(list.value) : [];

  return (
    <Shell>
      <SignedInAs email={user.email} />
      {list.ok ? (
        <WatchlistTable rows={rows} companies={companies} />
      ) : (
        <p role="status">
          Your watchlist is temporarily unavailable. Please try again in a few minutes.
        </p>
      )}
    </Shell>
  );
}
