import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { JSX, ReactNode } from "react";
import { formatValue, METRIC_ROWS, reasonText, UNIT_SUFFIX } from "@/components/metric-format";
import { SecUnavailable } from "@/components/SecUnavailable";
import { SourceTrailView } from "@/components/SourceTrail";
import { UnknownCompany } from "@/components/UnknownCompany";
import { companyHref } from "@/components/SearchResults";
import type { SourceTrailResult } from "@/lib/domain/source-trail";
import { buildSourceTrail, parseSourceParams, sourcePagePath } from "@/lib/domain/source-trail";
import { getCompanyFacts } from "@/lib/sources/company-facts";
import { lookupCompany } from "../../../resolve-company";

// F3 source drill-down, one page per number. Same loading pattern as the company page
// (PRD §6, works without JavaScript): no <Suspense>, no loading.tsx, `instant = false`,
// so the content comes in the first response. The status is still fixed at 200 by the
// prerendered shell (#33): ticker case is redirected in src/proxy.ts, and notFound()
// shows the not-found message with 200 and a noindex tag.
export const instant = false;

/** Canonical link to the SEC spelling of the ticker (BRKB → BRK-B); an unknown ticker is noindex. */
export async function generateMetadata({
  params,
}: PageProps<"/company/[ticker]/[period]/[metric]">): Promise<Metadata> {
  const title = "Source · FinLens";
  const { ticker, period, metric } = await params;
  const parsed = parseSourceParams(period, metric);
  if (parsed.error) return { title };
  const lookup = await lookupCompany(ticker);
  if (lookup.kind === "not_found") return { title: "Unknown ticker · FinLens", robots: { index: false } };
  if (lookup.kind !== "found") return { title };
  return {
    title,
    alternates: { canonical: sourcePagePath(lookup.company.ticker, parsed.key, parsed.metric) },
  };
}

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
  // Bad period or metric → the not-found message before any SEC request.
  const parsed = parseSourceParams(period, metric);
  if (parsed.error) notFound();

  const lookup = await lookupCompany(ticker);
  if (lookup.kind === "sec_unavailable") {
    return (
      <Shell>
        <SecUnavailable />
      </Shell>
    );
  }
  // F1-3: an unknown ticker shows the search empty state in place (200, noindex).
  if (lookup.kind === "not_found") {
    return (
      <Shell>
        <UnknownCompany query={lookup.query} result={lookup.result} />
      </Shell>
    );
  }
  const { company } = lookup;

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
  // A valid period with no data at all for this company (e.g. FY1990) → not found.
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
