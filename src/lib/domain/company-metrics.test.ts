import { describe, expect, it } from "vitest";
import apple from "./__fixtures__/aapl-companyfacts.json";
import jpm from "./__fixtures__/jpm-companyfacts.json";
import { allFacts } from "./__fixtures__/load-facts";
import { buildCompanyMetrics } from "./company-metrics";
import { checkGrossProfit } from "./consistency";
import { buildFiscalCalendar } from "./fiscal-periods";
import { computeMetrics } from "./metrics";
import { latestByPeriod } from "./restatements";
import type { XbrlFact } from "./xbrl-facts";

// Real data (fixtures downloaded 2026-11-23): Apple's fiscal year ends late September and
// its latest 10-K is FY2026; JPMorgan's fiscal year is the calendar year and its latest
// filing is the Q3 FY2026 10-Q.
const appleFacts = allFacts(apple);
const jpmFacts = allFacts(jpm);

const M = 1_000_000; // values below in $M

const keysOf = (periods: { key: string }[]): string[] => periods.map((p) => p.key);

describe("F2-3 periods shown on the company page", () => {
  it("F2-3: shows the last five fiscal years, newest first (Apple FY2026…FY2022)", () => {
    const { years } = buildCompanyMetrics(appleFacts);
    expect(keysOf(years)).toEqual(["FY2026", "FY2025", "FY2024", "FY2023", "FY2022"]);
    expect(years.map((y) => [y.fy, y.fp])).toEqual([
      [2026, "FY"],
      [2025, "FY"],
      [2024, "FY"],
      [2023, "FY"],
      [2022, "FY"],
    ]);
  });

  it("F2-3: shows the last four quarters, newest first, with Q4 when its fiscal year is reported (Apple Q4 FY2026…Q1 FY2026)", () => {
    const { quarters } = buildCompanyMetrics(appleFacts);
    expect(keysOf(quarters)).toEqual(["FY2026Q4", "FY2026Q3", "FY2026Q2", "FY2026Q1"]);
  });

  it("F2-3: quarters end at the latest reported quarter and may cross a fiscal year (JPMorgan Q3 FY2026…Q4 FY2025)", () => {
    const { years, quarters } = buildCompanyMetrics(jpmFacts);
    expect(keysOf(quarters)).toEqual(["FY2026Q3", "FY2026Q2", "FY2026Q1", "FY2025Q4"]);
    expect(quarters.map((q) => [q.fy, q.fp])).toEqual([
      [2026, "Q3"],
      [2026, "Q2"],
      [2026, "Q1"],
      [2025, "Q4"],
    ]);
    // FY2026 is not reported yet, so it is not a fiscal-year column.
    expect(keysOf(years)).toEqual(["FY2025", "FY2024", "FY2023", "FY2022", "FY2021"]);
  });

  it("F2-3: labels periods FY2025 and Q2 FY2025", () => {
    const { years, quarters } = buildCompanyMetrics(jpmFacts);
    expect(years.map((y) => y.label)).toEqual(["FY2025", "FY2024", "FY2023", "FY2022", "FY2021"]);
    expect(quarters.map((q) => q.label)).toEqual(["Q3 FY2026", "Q2 FY2026", "Q1 FY2026", "Q4 FY2025"]);
  });

  it("F2-3: the number of years and quarters can be set", () => {
    const { years, quarters } = buildCompanyMetrics(appleFacts, {}, { years: 2, quarters: 6 });
    expect(keysOf(years)).toEqual(["FY2026", "FY2025"]);
    expect(keysOf(quarters)).toEqual([
      "FY2026Q4",
      "FY2026Q3",
      "FY2026Q2",
      "FY2026Q1",
      "FY2025Q4",
      "FY2025Q3",
    ]);
  });

  it("F2-4: no facts → no periods, never zeros", () => {
    expect(buildCompanyMetrics([])).toEqual({ years: [], quarters: [] });
  });
});

describe("F2-4 cells are the full metric results", () => {
  it("F2-4: each cell is the MetricResult computeMetrics gives for that period (Apple and JPMorgan)", () => {
    for (const facts of [appleFacts, jpmFacts]) {
      const values = latestByPeriod(facts, buildFiscalCalendar(facts));
      const { years, quarters } = buildCompanyMetrics(facts);
      for (const period of [...years, ...quarters]) {
        expect(period.metrics).toEqual(computeMetrics(values, period.key));
      }
    }
  });

  it("F2-4: reported values come through (Apple FY2026 revenue $478,834M)", () => {
    const { years } = buildCompanyMetrics(appleFacts);
    expect(years[0].metrics.revenue.value).toBe(478834 * M);
    expect(years[0].metrics.gross_profit.value).toBe(233602 * M);
    expect(years[4].metrics.revenue.value).toBe(394328 * M); // FY2022
  });

  it("F2-4: missing values keep their reasons, never 0 (JPMorgan FY2025: no gross profit)", () => {
    const { years, quarters } = buildCompanyMetrics(jpmFacts);
    expect(years[0].metrics.gross_profit).toMatchObject({ value: null, reason: "no_data" });
    expect(years[0].metrics.gross_margin).toMatchObject({
      value: null,
      reason: "missing_input:gross_profit",
    });
    expect(years[0].metrics.net_income.value).toBe(57048 * M);
    // JPMorgan's 10-Qs tag revenue for no quarter in this excerpt.
    expect(quarters[0].metrics.revenue).toMatchObject({ value: null, reason: "no_data" });
  });
});

describe("F2-2 derived Q4 on the company page", () => {
  it("F2-2: a Q4 flow is derived and keeps its FY and 9M inputs (Apple Q4 FY2026 revenue)", () => {
    const q4 = buildCompanyMetrics(appleFacts).quarters[0];
    expect(q4.label).toBe("Q4 FY2026");
    expect(q4.metrics.revenue.value).toBe((478834 - 364357) * M);
    expect(q4.metrics.revenue.inputs.revenue).toMatchObject({
      derived: true,
      inputs: { fy: { value: 478834 * M }, ytd9m: { value: 364357 * M } },
    });
  });

  it("F2-2: reported quarters are not derived (Apple Q1 FY2026 revenue $143,756M)", () => {
    const q1 = buildCompanyMetrics(appleFacts).quarters[3];
    expect(q1.metrics.revenue.value).toBe(143756 * M);
    expect(q1.metrics.revenue.inputs.revenue).not.toHaveProperty("derived");
  });
});

describe("F2-6 data-quality flags on the company page", () => {
  it("F2-6: every period carries its gross-profit check (Apple FY2026 passes)", () => {
    const values = latestByPeriod(appleFacts, buildFiscalCalendar(appleFacts));
    const { years, quarters } = buildCompanyMetrics(appleFacts);
    for (const period of [...years, ...quarters]) {
      expect(period.qualityCheck).toEqual(checkGrossProfit(values, period.key));
    }
    expect(years[0].qualityCheck).toMatchObject({ key: "FY2026", checked: true, flagged: false });
  });

  it("F2-6: a period that fails the gross-profit check is flagged (Apple FY2024 gross profit restated 5% higher)", () => {
    // A later 10-K/A repeats Apple's FY2024 gross profit, 5% higher: it wins (F2-5) and
    // revenue − cost of revenue − gross profit is now far beyond 0.5% of revenue.
    const original = appleFacts.find(
      (f) => f.concept === "GrossProfit" && f.start === "2023-10-01" && f.end === "2024-09-28",
    ) as XbrlFact;
    const restated: XbrlFact = {
      ...original,
      val: Math.round(original.val * 1.05),
      accn: "0000320193-26-999999",
      form: "10-K/A",
      filed: "2026-11-20",
      fy: 2024,
      fp: "FY",
    };
    const { years } = buildCompanyMetrics([...appleFacts, restated]);
    const fy2024 = years.find((y) => y.key === "FY2024");
    expect(fy2024?.qualityCheck).toMatchObject({ checked: true, flagged: true });
    expect(years.filter((y) => y.qualityCheck.flagged).map((y) => y.key)).toEqual(["FY2024"]);
  });
});

describe("F2-1 overrides on the company page", () => {
  it("F2-1: concept overrides reach the metrics and the F2-6 check", () => {
    // Deliberately wrong override: gross profit read from cost of sales.
    const { years } = buildCompanyMetrics(appleFacts, { gross_profit: "CostOfGoodsAndServicesSold" });
    expect(years[0].metrics.gross_profit.value).toBe((478834 - 233602) * M);
    expect(years[0].qualityCheck).toMatchObject({ checked: true, flagged: true });
  });
});
