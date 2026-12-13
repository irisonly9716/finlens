import Link from "next/link";
import { notFound } from "next/navigation";
import type { JSX, ReactNode } from "react";
import { formatValue, METRIC_ROWS, reasonText, UNIT_SUFFIX } from "@/components/metric-format";
import { SecUnavailable } from "@/components/SecUnavailable";
import { SourceTrailView } from "@/components/SourceTrail";
import { companyHref } from "@/components/SearchResults";
import type { SourceTrailResult } from "@/lib/domain/source-trail";
import { buildSourceTrail, parseSourceParams, sourcePagePath } from "@/lib/domain/source-trail";
import { getCompanyFacts } from "@/lib/sources/company-facts";
import { resolveCompany } from "../../../resolve-company";

export const metadata = { title: "Source · FinLens" };

// F3 source drill-down, one page per number. Same loading pattern as the company page
// (PRD §6, works without JavaScript): no <Suspense>, no loading.tsx, `instant = false`,
// so the content, redirects (307) and notFound() (404) all come in the first response.
export const instant = false;

const LINK =
  "underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2";

function Shell({ children }: { children: ReactNode }): JSX.Element {
  return (
    <main className="mx-auto flex w-full min-w-0 max-w-3xl flex-1 flex-col px-4 py-12">
      {children}
    </main>
  );
}

export default async function SourcePage({
  params,
}: PageProps<"/company/[ticker]/[period]/[metric]">): Promise<JSX.Element> {
  const { ticker, period, metric } = await params;
  // Bad period or metric → 404 before any SEC request.
  const parsed = parseSourceParams(period, metric);
  if (parsed.error) notFound();

  const company = await resolveCompany(ticker, (c) =>
    sourcePagePath(c.ticker, parsed.key, parsed.metric),
  );
  if (company === null) {
    return (
      <Shell>
        <SecUnavailable />
      </Shell>
    );
  }

  let trail: SourceTrailResult;
  try {
    trail = buildSourceTrail(await getCompanyFacts(company.cik), company.cik, parsed.key, parsed.metric);
  } catch (error) {
    console.error(`Failed to load SEC companyfacts for CIK ${company.cik}`, error);
    return (
      <Shell>
        <p role="status">
          Financial data from SEC is temporarily unavailable. Please try again in a few minutes.
        </p>
      </Shell>
    );
  }
  // A valid period with no data at all for this company (e.g. FY1990) → 404.
  if (trail.kind === "no_data") notFound();

  const row = METRIC_ROWS.find((r) => r.metric === trail.metric);
  const metricLabel = row?.label ?? trail.metric;
  const unit = row?.unit ?? "usd_millions";

  return (
    <Shell>
      <p className="text-sm">
        <Link href={companyHref(company)} className={LINK}>
          ← Back to {company.name} ({company.ticker})
        </Link>
      </p>
      <h1 className="mt-4 text-2xl font-semibold">
        {metricLabel}, {trail.label}
      </h1>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
        {company.name} ({company.ticker}) · CIK {company.cik}
      </p>
      <p className="mt-4 text-xl">
        {trail.value === null ? (
          <>
            <span>—</span> <span className="text-base">{trail.reason ? reasonText(trail.reason) : "no data"}</span>
          </>
        ) : (
          <span className="tabular-nums">
            {formatValue(trail.value, unit)} {unit === "usd_millions" && UNIT_SUFFIX[unit]}
          </span>
        )}
      </p>
      <SourceTrailView trail={trail} />
      <p className="mt-8 text-sm text-zinc-600 dark:text-zinc-400">
        Source: SEC EDGAR XBRL financial data. When a period is restated, the latest filing wins.
      </p>
    </Shell>
  );
}
