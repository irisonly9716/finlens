import type { Metadata } from "next";
import Link from "next/link";
import type { JSX, ReactNode } from "react";
import { AuthNotConfigured } from "@/components/AuthNotConfigured";
import { companyHref } from "@/components/SearchResults";
import { SignedInAs } from "@/components/SignedInAs";
import { WatchlistButton } from "@/components/WatchlistButton";
import type { CompanyEntry } from "@/lib/domain/company-search";
import { getCompanyIndex } from "@/lib/sources/company-index";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/sources/supabase-server";
import { listWatchlist } from "@/lib/sources/watchlist";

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

function WatchlistTable({
  ciks,
  companies,
}: {
  ciks: string[];
  companies: Map<string, CompanyEntry>;
}): JSX.Element {
  if (ciks.length === 0) {
    return (
      <p>
        Your watchlist is empty. Search for a company and choose &ldquo;Add to watchlist&rdquo; on its
        page.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Companies in your watchlist</caption>
        <thead>
          <tr className="border-b border-zinc-300 dark:border-zinc-700">
            <th scope="col" className="py-2 pr-4">Company</th>
            <th scope="col" className="py-2 pr-4">Ticker</th>
            <th scope="col" className="py-2 pr-4">CIK</th>
            <th scope="col" className="py-2"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {ciks.map((cik) => {
            const company = companies.get(cik);
            const name = company?.name ?? `CIK ${cik}`;
            return (
              <tr key={cik} className="border-b border-zinc-200 dark:border-zinc-800">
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
                <td className="py-2">
                  <WatchlistButton
                    kind="remove"
                    cik={cik}
                    returnTo="/watchlist"
                    label={`${company?.ticker ?? name} from your watchlist`}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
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

  const [list, companies] = await Promise.all([
    listWatchlist(supabase, user.id),
    companiesByCik(),
  ]);
  if (!list.ok) console.error("Watchlist read failed", { reason: list.reason });

  return (
    <Shell>
      <SignedInAs email={user.email} />
      {list.ok ? (
        <WatchlistTable ciks={list.value} companies={companies} />
      ) : (
        <p role="status">Your watchlist is temporarily unavailable. Please try again in a few minutes.</p>
      )}
    </Shell>
  );
}
