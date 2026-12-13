// F2 company page assembly: from a company's XBRL facts to the canonical metrics of its
// last fiscal years and quarters, newest first, each with the F2-6 gross-profit check.
// Chains F2-3 (fiscal periods), F2-5 (latest filing wins), F2-4 (metrics, using F2-1 and
// F2-2) and F2-6 without changing them. Pure; no I/O, no clock: "latest" means latest
// in the data.
import type { ConceptOverrides } from "./concept-resolution";
import { checkGrossProfit, type ConsistencyCheck } from "./consistency";
import { buildFiscalCalendar, periodKey, type FiscalPeriodKind } from "./fiscal-periods";
import { computeMetrics, type CanonicalMetric, type MetricResult } from "./metrics";
import { latestByPeriod } from "./restatements";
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

type ShownFp = MetricsPeriod["fp"];
type QuarterFp = Exclude<ShownFp, "FY">;
const QUARTER_FPS: readonly QuarterFp[] = ["Q1", "Q2", "Q3", "Q4"];

function isQuarter(fp: FiscalPeriodKind): fp is QuarterFp {
  return (QUARTER_FPS as readonly string[]).includes(fp);
}

/** The last fiscal years and quarters of canonical metrics for one company. */
export function buildCompanyMetrics(
  facts: readonly XbrlFact[],
  overrides: ConceptOverrides = {},
  options: CompanyMetricsOptions = DEFAULT_PERIOD_COUNTS,
): CompanyMetrics {
  const values = latestByPeriod(facts, buildFiscalCalendar(facts));

  // A fiscal year is shown once it has an annual (duration) value; its Q4 is then
  // available too, reported or derived (F2-2). Q1–Q3 come from quarter values.
  const years = new Set<number>();
  const quarters = new Map<string, { fy: number; fp: QuarterFp }>();
  for (const { period } of values) {
    if (period.fp === "FY" && !period.instant) years.add(period.fy);
    if (isQuarter(period.fp)) quarters.set(period.key, { fy: period.fy, fp: period.fp });
  }
  for (const fy of years) quarters.set(periodKey(fy, "Q4"), { fy, fp: "Q4" });

  const toPeriod = (fy: number, fp: ShownFp): MetricsPeriod => {
    const key = periodKey(fy, fp);
    return {
      key,
      fy,
      fp,
      label: fp === "FY" ? `FY${fy}` : `${fp} FY${fy}`,
      metrics: computeMetrics(values, key, overrides),
      qualityCheck: checkGrossProfit(values, key, overrides),
    };
  };

  return {
    years: [...years]
      .sort((a, b) => b - a)
      .slice(0, options.years)
      .map((fy) => toPeriod(fy, "FY")),
    quarters: [...quarters.values()]
      .sort((a, b) => b.fy - a.fy || QUARTER_FPS.indexOf(b.fp) - QUARTER_FPS.indexOf(a.fp))
      .slice(0, options.quarters)
      .map(({ fy, fp }) => toPeriod(fy, fp)),
  };
}
