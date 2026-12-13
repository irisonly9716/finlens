import type { Metadata } from "next";
import type { JSX, ReactNode } from "react";
import { companyHref } from "@/components/SearchResults";
import { MetricsTable } from "@/components/MetricsTable";
import { SecUnavailable } from "@/components/SecUnavailable";
import { buildCompanyMetrics, type CompanyMetrics } from "@/lib/domain/company-metrics";
import { Q4_FORMULA } from "@/lib/domain/derived-q4";
import { getCompanyFacts } from "@/lib/sources/company-facts";
import { lookupCompany, resolveCompany } from "../resolve-company";

// PRD §6: the company page must work without JavaScript. Like /search (0e2afac), the
// page awaits params and its data itself, with no <Suspense> boundary (and no
// loading.tsx), so the server sends the content in the first response instead of
// streaming it into a hidden <div> that only JavaScript reveals. `instant = false` lets
// Cache Components accept this route blocking on runtime data (params).
// The status is still fixed at 200 by the prerendered shell, so a redirect() here
// would only work with JavaScript (#33): ticker case is redirected in src/proxy.ts.
export const instant = false;

/** Canonical link to the SEC spelling, e.g. /company/BRKB → /company/BRK-B. */
export async function generateMetadata({
  params,
}: PageProps<"/company/[ticker]">): Promise<Metadata> {
  const lookup = await lookupCompany((await params).ticker);
  if (lookup.kind === "found") return { alternates: { canonical: companyHref(lookup.company) } };
  return {};
}

function Shell({ children }: { children: ReactNode }): JSX.Element {
  return (
    <main className="mx-auto flex w-full min-w-0 max-w-5xl flex-1 flex-col px-4 py-12">
      {children}
    </main>
  );
}

/** The F2 tables, or a notice when SEC data can't be loaded or has no XBRL facts. */
async function KeyMetrics({ cik, ticker }: { cik: string; ticker: string }): Promise<JSX.Element> {
  let metrics: CompanyMetrics;
  try {
    metrics = buildCompanyMetrics(await getCompanyFacts(cik));
  } catch (error) {
    console.error(`Failed to load SEC companyfacts for CIK ${cik}`, error);
    return (
      <p role="status" className="mt-6">
        Financial data from SEC is temporarily unavailable. Please try again in a few minutes.
      </p>
    );
  }
  if (metrics.years.length === 0 && metrics.quarters.length === 0) {
    return <p className="mt-6">SEC has no XBRL financial data for this company.</p>;
  }
  return (
    <>
      <MetricsTable id="fiscal-years" title="Fiscal years" periods={metrics.years} ticker={ticker} />
      <MetricsTable id="quarters" title="Quarters" periods={metrics.quarters} ticker={ticker} />
      <p className="mt-6 text-sm text-zinc-600 dark:text-zinc-400">
        Periods are the company&apos;s fiscal years and quarters. When a fourth quarter is not
        reported, it is derived as {Q4_FORMULA} and marked &ldquo;derived&rdquo;. Select a number to see
        the filing it came from or its formula. Source: SEC EDGAR XBRL financial data; the latest filing wins when a period is restated.
      </p>
    </>
  );
}

export default async function CompanyPage({
  params,
}: PageProps<"/company/[ticker]">): Promise<JSX.Element> {
  // Unknown ticker → the F1-3 search empty state.
  const company = await resolveCompany((await params).ticker);
  if (company === null) {
    return (
      <Shell>
        <SecUnavailable />
      </Shell>
    );
  }

  return (
    <Shell>
      <h1 className="text-2xl font-semibold">
        {company.name} <span className="font-mono text-zinc-600 dark:text-zinc-400">({company.ticker})</span>
      </h1>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">CIK {company.cik}</p>
      <KeyMetrics cik={company.cik} ticker={company.ticker} />
    </Shell>
  );
}
