// Page titles for the company and source pages (WCAG 2.1 AA, 2.4.2 Page Titled; #32).
// Pure string work: the pages' generateMetadata passes in what its cached lookups already
// returned, so a title costs no extra SEC request.
import { METRIC_ROWS } from "@/components/metric-format";
import type { CompanyEntry } from "@/lib/domain/company-search";
import type { CanonicalMetric } from "@/lib/domain/metrics";

const SITE = "FinLens";

type TitledCompany = Pick<CompanyEntry, "name" | "ticker">;

function companyName(company: TitledCompany): string {
  return `${company.name} (${company.ticker})`;
}

/** "Apple Inc. (AAPL) · FinLens" */
export function companyTitle(company: TitledCompany): string {
  return `${companyName(company)} · ${SITE}`;
}

/**
 * "Gross margin, FY2026 · Apple Inc. (AAPL) · FinLens". `period` is the source trail's
 * fiscal label ("FY2026", "Q4 FY2026", from periodLabel in source-trail.ts); the metric
 * label is the one the metrics table and the source page's heading show.
 */
export function sourceTitle(company: TitledCompany, metric: CanonicalMetric, period: string): string {
  const label = METRIC_ROWS.find((row) => row.metric === metric)?.label ?? metric;
  return `${label}, ${period} · ${companyName(company)} · ${SITE}`;
}
