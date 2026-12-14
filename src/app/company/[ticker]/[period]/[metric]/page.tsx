import Link from "next/link";
import type { Metadata } from "next";
import type { JSX, ReactNode } from "react";
import { formatValue, METRIC_ROWS, reasonText, UNIT_SUFFIX } from "@/components/metric-format";
import { SecUnavailable } from "@/components/SecUnavailable";
import { SourceNotFound } from "@/components/SourceNotFound";
import { SourceTrailView } from "@/components/SourceTrail";
import { UnknownCompany } from "@/components/UnknownCompany";
import { companyHref } from "@/components/SearchResults";
import { sourcePagePath } from "@/lib/domain/source-trail";
import { sourceTitle } from "../../../page-title";
import { loadSourcePage } from "./load-source-page";

// F3 source drill-down, one page per number. Same loading pattern as the company page
// (PRD §6, works without JavaScript): no <Suspense>, no loading.tsx, `instant = false`,
// so the content comes in the first response. The status is still fixed at 200 by the
// prerendered shell (#33): ticker case is redirected in src/proxy.ts, and a missing
// source page or an unknown ticker is rendered in place (200, noindex). notFound()
// isn't used: its UI would only reach the page through JavaScript.
export const instant = false;

/**
 * Title "Gross margin, FY2026 · Apple Inc. (AAPL) · FinLens" (WCAG 2.4.2, #32) and a
 * canonical link to the SEC spelling of the ticker (BRKB → BRK-B); not-found states are
 * noindex. loadSourcePage is the page's own loader over cached lookups, so the title
 * adds no SEC request.
 */
export async function generateMetadata({
  params,
}: PageProps<"/company/[ticker]/[period]/[metric]">): Promise<Metadata> {
  const title = "Source · FinLens";
  const data = await loadSourcePage(await params);
  switch (data.kind) {
    case "trail":
      return {
        title: sourceTitle(data.company, data.trail.metric, data.trail.label),
        alternates: {
          canonical: sourcePagePath(data.company.ticker, data.trail.key, data.trail.metric),
        },
      };
    case "not_found":
      return { title: "Source page not found · FinLens", robots: { index: false } };
    case "unknown_company":
      return { title: "Unknown ticker · FinLens", robots: { index: false } };
    default:
      return { title };
  }
}

const LINK = "underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2";

function Shell({ children }: { children: ReactNode }): JSX.Element {
  return (
    <main className="mx-auto flex w-full min-w-0 max-w-3xl flex-1 flex-col px-4 py-12">{children}</main>
  );
}

export default async function SourcePage({
  params,
}: PageProps<"/company/[ticker]/[period]/[metric]">): Promise<JSX.Element> {
  const data = await loadSourcePage(await params);
  switch (data.kind) {
    case "not_found":
      return (
        <Shell>
          <SourceNotFound />
        </Shell>
      );
    // F1-3: an unknown ticker shows the search empty state in place (200, noindex).
    case "unknown_company":
      return (
        <Shell>
          <UnknownCompany query={data.query} result={data.result} />
        </Shell>
      );
    case "sec_unavailable":
      return (
        <Shell>
          <SecUnavailable />
        </Shell>
      );
    case "facts_unavailable":
      return (
        <Shell>
          <p role="status">
            Financial data from SEC is temporarily unavailable. Please try again in a few minutes.
          </p>
        </Shell>
      );
  }
  const { company, trail } = data;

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
            <span>—</span>{" "}
            <span className="text-base">{trail.reason ? reasonText(trail.reason) : "no data"}</span>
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
