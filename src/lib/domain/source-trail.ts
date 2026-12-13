// F3 source drill-down: for one metric and period, the trail from the shown number to
// the XBRL facts it came from (F3-1) and, for derived numbers, the formula and each
// input's source (F3-2). Built from F2's computeMetrics, unchanged. Pure; no I/O.
import type { ConceptOverrides, ResolvedValue } from "./concept-resolution";
import { buildFiscalCalendar, type FiscalPeriod } from "./fiscal-periods";
import { CONCEPT_LISTS } from "./metric-definitions";
import {
  computeMetrics,
  type CanonicalMetric,
  type MetricInput,
  type MetricReason,
  type MetricResult,
} from "./metrics";
import { latestByPeriod } from "./restatements";
import type { XbrlFact } from "./xbrl-facts";

/** The twelve canonical metrics, as route segments and in display order. */
export const CANONICAL_METRICS: readonly CanonicalMetric[] = [
  "revenue",
  "gross_profit",
  "gross_margin",
  "operating_income",
  "operating_margin",
  "net_income",
  "net_margin",
  "operating_cash_flow",
  "free_cash_flow",
  "cash",
  "total_debt",
  "debt_to_equity",
];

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

const PERIOD_KEY = /^FY(\d{4})(Q[1-4])?$/;

/** sec.gov filing index page for a company (10-digit CIK) and an accession number. */
export function filingIndexUrl(cik: string, accession: string): string {
  const cikNumber = cik.replace(/^0+/, "");
  const folder = accession.replaceAll("-", "");
  return `https://www.sec.gov/Archives/edgar/data/${cikNumber}/${folder}/${accession}-index.htm`;
}

/** "FY2026", "Q2 FY2026", "9M FY2026", "6M FY2026". */
export function periodLabel(period: Pick<FiscalPeriod, "fy" | "fp">): string {
  return period.fp === "FY" ? `FY${period.fy}` : `${period.fp} FY${period.fy}`;
}

function labelOfKey(key: string): string | null {
  const match = PERIOD_KEY.exec(key);
  if (!match) return null;
  const fy = Number(match[1]);
  return match[2] ? periodLabel({ fy, fp: match[2] as FiscalPeriod["fp"] }) : `FY${fy}`;
}

function isCanonicalMetric(name: string): name is CanonicalMetric {
  return (CANONICAL_METRICS as readonly string[]).includes(name);
}

/** Validate the source page's route segments: a period key and a canonical metric. */
export function parseSourceParams(period: string, metric: string): SourceParams {
  const label = labelOfKey(period);
  if (label === null) return { error: "bad_period" };
  if (!isCanonicalMetric(metric)) return { error: "bad_metric" };
  return { key: period, label, metric };
}

/** Path of the source page for one number, e.g. /company/AAPL/FY2026Q4/revenue. */
export function sourcePagePath(ticker: string, key: string, metric: CanonicalMetric): string {
  return `/company/${encodeURIComponent(ticker)}/${key}/${metric}`;
}

function sourceFact(resolved: ResolvedValue, cik: string): SourceFact {
  const { fact } = resolved.source;
  return {
    concept: resolved.concept,
    viaOverride: resolved.viaOverride,
    value: resolved.value,
    form: fact.form,
    filed: fact.filed,
    accession: fact.accn,
    filingUrl: filingIndexUrl(cik, fact.accn),
    periodLabel: periodLabel(resolved.period),
    start: fact.start,
    end: fact.end,
  };
}

function inputSource(name: string, input: MetricInput, cik: string): InputSource {
  if ("derived" in input) {
    return {
      kind: "derived_q4",
      name,
      value: input.value,
      formula: input.formula,
      fy: sourceFact(input.inputs.fy, cik),
      ytd9m: sourceFact(input.inputs.ytd9m, cik),
    };
  }
  return { kind: "reported", name, value: input.value, fact: sourceFact(input, cik) };
}

const FORMULA_OPERATOR = / [/−+] /;

/** Sources of one metric result: its formula operands in order, or its reported input. */
function sourcesOf(
  result: MetricResult,
  metrics: Record<CanonicalMetric, MetricResult>,
  cik: string,
): InputSource[] {
  if (result.formula === null) {
    const input = result.inputs[result.metric];
    return input ? [inputSource(result.metric, input, cik)] : [];
  }
  return result.formula.split(FORMULA_OPERATOR).map((name): InputSource => {
    const input = result.inputs[name];
    if (input) return inputSource(name, input, cik);
    // An operand that is itself computed (total_debt in debt_to_equity) expands in place.
    if (!(name in CONCEPT_LISTS) && isCanonicalMetric(name)) {
      const operand = metrics[name];
      return {
        kind: "computed",
        name,
        value: operand.value,
        reason: operand.reason ?? null,
        formula: operand.formula,
        inputs: sourcesOf(operand, metrics, cik),
      };
    }
    return { kind: "missing", name };
  });
}

/** The source trail of one metric in one period; no_data when the period has none at all. */
export function buildSourceTrail(
  facts: readonly XbrlFact[],
  cik: string,
  key: string,
  metric: CanonicalMetric,
  overrides: ConceptOverrides = {},
): SourceTrailResult {
  const label = labelOfKey(key);
  const values = latestByPeriod(facts, buildFiscalCalendar(facts));
  const metrics = computeMetrics(values, key, overrides);
  if (label === null || Object.values(metrics).every((m) => m.value === null)) {
    return { kind: "no_data" };
  }
  const result = metrics[metric];
  return {
    kind: "trail",
    metric,
    key,
    label,
    value: result.value,
    reason: result.reason ?? null,
    formula: result.formula,
    sources: sourcesOf(result, metrics, cik),
  };
}
