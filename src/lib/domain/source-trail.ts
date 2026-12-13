// F3 source drill-down: for one metric and period, the trail from the shown number to
// the XBRL facts it came from (F3-1) and, for derived numbers, the formula and each
// input's source (F3-2). Built from F2's computeMetrics, unchanged. Pure; no I/O.
import type { ConceptOverrides } from "./concept-resolution";
import type { FiscalPeriod } from "./fiscal-periods";
import type { CanonicalMetric, MetricReason } from "./metrics";
import type { XbrlFact } from "./xbrl-facts";

/** The twelve canonical metrics, as route segments and in display order. */
export const CANONICAL_METRICS: readonly CanonicalMetric[] = []; // not implemented: F3-1

/** One XBRL fact behind a number (F3-1). */
export interface SourceFact {
  concept: string;
  /** True when an admin override chose the concept (F2-1, F7-2). */
  viaOverride: boolean;
  value: number;
  form: string;
  /** Filing date (ISO). */
  filed: string;
  accession: string;
  /** sec.gov filing index page. */
  filingUrl: string;
  /** The fact's own fiscal period: "FY2024", "Q2 FY2024", "9M FY2026". */
  periodLabel: string;
  /** Null for a balance-sheet (point-in-time) value. */
  start: string | null;
  end: string;
}

/** One operand of a formula, or the single input of a reported metric. */
export type InputSource =
  | { kind: "reported"; name: string; value: number; fact: SourceFact }
  | {
      kind: "derived_q4";
      name: string;
      value: number;
      formula: "FY − 9M YTD";
      fy: SourceFact;
      ytd9m: SourceFact;
    }
  | {
      /** An operand that is itself a computed metric, e.g. total_debt in debt_to_equity. */
      kind: "computed";
      name: CanonicalMetric;
      value: number | null;
      reason: MetricReason | null;
      formula: string | null;
      inputs: InputSource[];
    }
  | { kind: "missing"; name: string };

export interface SourceTrail {
  kind: "trail";
  metric: CanonicalMetric;
  /** Period key, e.g. "FY2026Q4". */
  key: string;
  /** "FY2026" or "Q4 FY2026". */
  label: string;
  value: number | null;
  reason: MetricReason | null;
  /** As in MetricResult, e.g. "gross_profit / revenue"; null for reported metrics. */
  formula: string | null;
  /** Formula operands in order; a reported metric's single input; [] when none. */
  sources: InputSource[];
}

export type SourceTrailResult = SourceTrail | { kind: "no_data" };

export type SourceParams =
  | { key: string; label: string; metric: CanonicalMetric; error?: never }
  | { error: "bad_period" | "bad_metric" };

/** sec.gov filing index page for a company (10-digit CIK) and an accession number. */
export function filingIndexUrl(cik: string, accession: string): string {
  void cik;
  void accession;
  throw new Error("not implemented: F3-1");
}

/** "FY2026", "Q2 FY2026", "9M FY2026", "6M FY2026". */
export function periodLabel(period: Pick<FiscalPeriod, "fy" | "fp">): string {
  void period;
  throw new Error("not implemented: F3-1");
}

/** Validate the source page's route segments: a period key and a canonical metric. */
export function parseSourceParams(period: string, metric: string): SourceParams {
  void period;
  void metric;
  throw new Error("not implemented: F3-1");
}

/** Path of the source page for one number, e.g. /company/AAPL/FY2026Q4/revenue. */
export function sourcePagePath(ticker: string, key: string, metric: CanonicalMetric): string {
  void ticker;
  void key;
  void metric;
  throw new Error("not implemented: F3-1");
}

/** The source trail of one metric in one period; no_data when the period has none at all. */
export function buildSourceTrail(
  facts: readonly XbrlFact[],
  cik: string,
  key: string,
  metric: CanonicalMetric,
  overrides: ConceptOverrides = {},
): SourceTrailResult {
  void facts;
  void cik;
  void key;
  void metric;
  void overrides;
  throw new Error("not implemented: F3-2");
}
