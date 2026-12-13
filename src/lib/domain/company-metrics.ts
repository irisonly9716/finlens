// F2 company page assembly: from a company's XBRL facts to the canonical metrics of its
// last fiscal years and quarters, newest first, each with the F2-6 gross-profit check.
// Chains F2-3 (fiscal periods), F2-5 (latest filing wins), F2-4 (metrics, using F2-1 and
// F2-2) and F2-6 without changing them. Pure; no I/O, no clock: "latest" means latest
// in the data.
import type { ConceptOverrides } from "./concept-resolution";
import type { ConsistencyCheck } from "./consistency";
import type { CanonicalMetric, MetricResult } from "./metrics";
import type { XbrlFact } from "./xbrl-facts";

export interface MetricsPeriod {
  /** Period key, e.g. "FY2025" or "FY2025Q2" (as in computeMetrics and source ids). */
  key: string;
  fy: number;
  fp: "FY" | "Q1" | "Q2" | "Q3" | "Q4";
  /** Display label: "FY2025" or "Q2 FY2025". */
  label: string;
  /** Full results, with formulas, inputs and sources for drill-down (F3). */
  metrics: Record<CanonicalMetric, MetricResult>;
  /** The F2-6 gross-profit check for this period, flagged or not. */
  qualityCheck: ConsistencyCheck;
}

export interface CompanyMetrics {
  /** Fiscal years, newest first. */
  years: MetricsPeriod[];
  /** Fiscal quarters, newest first; may cross a fiscal year. */
  quarters: MetricsPeriod[];
}

export interface CompanyMetricsOptions {
  years: number;
  quarters: number;
}

export const DEFAULT_PERIOD_COUNTS: CompanyMetricsOptions = { years: 5, quarters: 4 };

/** The last fiscal years and quarters of canonical metrics for one company. */
export function buildCompanyMetrics(
  facts: readonly XbrlFact[],
  overrides: ConceptOverrides = {},
  options: CompanyMetricsOptions = DEFAULT_PERIOD_COUNTS,
): CompanyMetrics {
  void facts;
  void overrides;
  void options;
  throw new Error("not implemented: F2-3");
}
