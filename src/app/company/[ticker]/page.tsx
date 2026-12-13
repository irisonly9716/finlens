import { redirect } from "next/navigation";
import type { JSX, ReactNode } from "react";
import { companyHref } from "@/components/SearchResults";
import { MetricsTable } from "@/components/MetricsTable";
import { SecUnavailable } from "@/components/SecUnavailable";
import { buildCompanyMetrics, type CompanyMetrics } from "@/lib/domain/company-metrics";
import { searchCompanies, type CompanyEntry } from "@/lib/domain/company-search";
import { Q4_FORMULA } from "@/lib/domain/derived-q4";
import { getCompanyFacts } from "@/lib/sources/company-facts";
import { getCompanyIndex } from "@/lib/sources/company-index";

// PRD §6: the company page must work without JavaScript. Like /search (0e2afac), the
// page awaits params and its data itself, with no <Suspense> boundary (and no
// loading.tsx), so the server sends the content in the first response instead of
// streaming it into a hidden <div> that only JavaScript reveals. A non-canonical URL
// then redirects with a real 307. `instant = false` lets Cache Components accept this
// route blocking on runtime data (params).
export const instant = false;

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment; // malformed %-escape: search for it as typed
  }
}

function Shell({ children }: { children: ReactNode }): JSX.Element {
  return (
    <main className="mx-auto flex w-full min-w-0 max-w-5xl flex-1 flex-col px-4 py-12">
      {children}
    </main>
  );
}

/** The F2 tables, or a notice when SEC data can't be loaded or has no XBRL facts. */
async function KeyMetrics({ cik }: { cik: string }): Promise<JSX.Element> {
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
      <MetricsTable id="fiscal-years" title="Fiscal years" periods={metrics.years} />
      <MetricsTable id="quarters" title="Quarters" periods={metrics.quarters} />
      <p className="mt-6 text-sm text-zinc-600 dark:text-zinc-400">
        Periods are the company&apos;s fiscal years and quarters. When a fourth quarter is not
        reported, it is derived as {Q4_FORMULA} and marked &ldquo;derived&rdquo;. Source: SEC
        EDGAR XBRL financial data; the latest filing wins when a period is restated.
      </p>
    </>
  );
}

export default async function CompanyPage({
  params,
}: PageProps<"/company/[ticker]">): Promise<JSX.Element> {
  const ticker = safeDecode((await params).ticker);

  let index: CompanyEntry[];
  try {
    index = await getCompanyIndex();
  } catch (error) {
    console.error("Failed to load SEC ticker file", error);
    return (
      <Shell>
        <SecUnavailable />
      </Shell>
    );
  }

  const result = searchCompanies(index, ticker);
  // Unknown ticker → the F1-3 empty state with suggestions, not a 404.
  if (result.kind !== "exact") redirect(`/search?q=${encodeURIComponent(ticker)}`);
  const company = result.company;
  // Canonical URL uses the SEC spelling: /company/aapl → /company/AAPL, BRK.B → BRK-B.
  if (company.ticker !== ticker) redirect(companyHref(company));

  return (
    <Shell>
      <h1 className="text-2xl font-semibold">
        {company.name} <span className="font-mono text-zinc-600 dark:text-zinc-400">({company.ticker})</span>
      </h1>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">CIK {company.cik}</p>
      <KeyMetrics cik={company.cik} />
    </Shell>
  );
}
