import { describe, expect, it } from "vitest";
import apple from "./__fixtures__/aapl-companyfacts.json";
import jpm from "./__fixtures__/jpm-companyfacts.json";
import { allFacts } from "./__fixtures__/load-facts";
import { buildFiscalCalendar } from "./fiscal-periods";
import { computeMetrics } from "./metrics";
import { latestByPeriod } from "./restatements";
import {
  buildSourceTrail,
  CANONICAL_METRICS,
  filingIndexUrl,
  parseSourceParams,
  periodLabel,
  sourcePagePath,
  type SourceTrail,
  type SourceTrailResult,
} from "./source-trail";

// Real data (fixtures downloaded 2026-11-23). Apple's FY2026 10-K is accession
// 0000320193-26-000026 (filed 2026-11-03) and its Q3 FY2026 10-Q 0000320193-26-000020
// (filed 2026-07-31). JPMorgan's FY2025 10-K was filed through Workiva, so its accession
// starts with Workiva's CIK 0001628280, not JPMorgan's 0000019617.
const appleFacts = allFacts(apple);
const jpmFacts = allFacts(jpm);
const APPLE_CIK = "0000320193";
const JPM_CIK = "0000019617";

const M = 1_000_000; // values below in $M

const APPLE_10K_FY2026 = {
  form: "10-K",
  filed: "2026-11-03",
  accession: "0000320193-26-000026",
  filingUrl:
    "https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.htm",
};
const APPLE_10Q_Q3_FY2026 = {
  form: "10-Q",
  filed: "2026-07-31",
  accession: "0000320193-26-000020",
  filingUrl:
    "https://www.sec.gov/Archives/edgar/data/320193/000032019326000020/0000320193-26-000020-index.htm",
};

function trail(result: SourceTrailResult): SourceTrail {
  if (result.kind !== "trail") throw new Error(`expected a trail, got ${result.kind}`);
  return result;
}

describe("F3-1 filing links", () => {
  it("F3-1: the filing link is the sec.gov index page, with the company's CIK without zeros and the accession without dashes", () => {
    expect(filingIndexUrl(APPLE_CIK, "0000320193-26-000026")).toBe(APPLE_10K_FY2026.filingUrl);
  });

  it("F3-1: the filing link uses the company's CIK when a filing agent's accession prefix differs (Workiva 0001628280)", () => {
    expect(filingIndexUrl(JPM_CIK, "0001628280-26-008131")).toBe(
      "https://www.sec.gov/Archives/edgar/data/19617/000162828026008131/0001628280-26-008131-index.htm",
    );
    const revenue = trail(buildSourceTrail(jpmFacts, JPM_CIK, "FY2025", "revenue")).sources[0];
    expect(revenue).toMatchObject({
      kind: "reported",
      fact: {
        accession: "0001628280-26-008131",
        filingUrl:
          "https://www.sec.gov/Archives/edgar/data/19617/000162828026008131/0001628280-26-008131-index.htm",
      },
    });
  });
});

describe("F3-1 reported metrics", () => {
  it("F3-1: a reported metric lists form, fiscal period with dates, filing date, concept and accession (Apple FY2026 revenue)", () => {
    const t = trail(buildSourceTrail(appleFacts, APPLE_CIK, "FY2026", "revenue"));
    expect(t).toEqual({
      kind: "trail",
      metric: "revenue",
      key: "FY2026",
      label: "FY2026",
      value: 478834 * M,
      reason: null,
      formula: null,
      sources: [
        {
          kind: "reported",
          name: "revenue",
          value: 478834 * M,
          fact: {
            concept: "RevenueFromContractWithCustomerExcludingAssessedTax",
            viaOverride: false,
            value: 478834 * M,
            ...APPLE_10K_FY2026,
            periodLabel: "FY2026",
            start: "2025-09-28",
            end: "2026-09-26",
          },
        },
      ],
    });
  });

  it("F3-1: a comparative value keeps its own fiscal period and its latest filing (Apple FY2024 revenue from the FY2026 10-K)", () => {
    const t = trail(buildSourceTrail(appleFacts, APPLE_CIK, "FY2024", "revenue"));
    expect(t.sources[0]).toMatchObject({
      kind: "reported",
      fact: {
        value: 391035 * M,
        ...APPLE_10K_FY2026,
        periodLabel: "FY2024",
        start: "2023-10-01",
        end: "2024-09-28",
      },
    });
  });

  it("F3-1: a balance-sheet value has an end date and no start (Apple FY2026 cash)", () => {
    const t = trail(buildSourceTrail(appleFacts, APPLE_CIK, "FY2026", "cash"));
    expect(t.sources[0]).toMatchObject({
      kind: "reported",
      fact: {
        concept: "CashAndCashEquivalentsAtCarryingValue",
        value: 36305 * M,
        periodLabel: "FY2026",
        start: null,
        end: "2026-09-26",
      },
    });
  });

  it("F3-1: an admin override is marked (overrides passed through)", () => {
    const t = trail(
      buildSourceTrail(appleFacts, APPLE_CIK, "FY2026", "gross_profit", {
        gross_profit: "GrossProfit",
      }),
    );
    expect(t.sources[0]).toMatchObject({
      kind: "reported",
      fact: { concept: "GrossProfit", viaOverride: true, value: 233602 * M },
    });
  });
});

describe("F3-2 derived metrics", () => {
  it("F3-2: a margin lists its formula and one source per input, in formula order (Apple FY2026 gross margin)", () => {
    const t = trail(buildSourceTrail(appleFacts, APPLE_CIK, "FY2026", "gross_margin"));
    expect(t.formula).toBe("gross_profit / revenue");
    expect(t.value).toBeCloseTo(233602 / 478834, 10);
    expect(t.sources).toEqual([
      {
        kind: "reported",
        name: "gross_profit",
        value: 233602 * M,
        fact: expect.objectContaining({ concept: "GrossProfit", ...APPLE_10K_FY2026 }),
      },
      {
        kind: "reported",
        name: "revenue",
        value: 478834 * M,
        fact: expect.objectContaining({
          concept: "RevenueFromContractWithCustomerExcludingAssessedTax",
          ...APPLE_10K_FY2026,
        }),
      },
    ]);
  });

  it("F3-2: a derived Q4 lists FY − 9M YTD with both facts (Apple Q4 FY2026 revenue)", () => {
    const t = trail(buildSourceTrail(appleFacts, APPLE_CIK, "FY2026Q4", "revenue"));
    expect(t.label).toBe("Q4 FY2026");
    expect(t.formula).toBeNull();
    expect(t.sources).toEqual([
      {
        kind: "derived_q4",
        name: "revenue",
        value: (478834 - 364357) * M,
        formula: "FY − 9M YTD",
        fy: expect.objectContaining({
          value: 478834 * M,
          ...APPLE_10K_FY2026,
          periodLabel: "FY2026",
          start: "2025-09-28",
          end: "2026-09-26",
        }),
        ytd9m: expect.objectContaining({
          value: 364357 * M,
          ...APPLE_10Q_Q3_FY2026,
          periodLabel: "9M FY2026",
          start: "2025-09-28",
          end: "2026-06-27",
        }),
      },
    ]);
  });

  it("F3-2: a Q4 margin's inputs are derived Q4s (Apple Q4 FY2026 gross margin)", () => {
    const t = trail(buildSourceTrail(appleFacts, APPLE_CIK, "FY2026Q4", "gross_margin"));
    expect(t.formula).toBe("gross_profit / revenue");
    expect(t.sources.map((s) => [s.kind, s.name])).toEqual([
      ["derived_q4", "gross_profit"],
      ["derived_q4", "revenue"],
    ]);
    expect(t.sources[0]).toMatchObject({
      value: (233602 - 178782) * M,
      fy: { concept: "GrossProfit", value: 233602 * M },
      ytd9m: { concept: "GrossProfit", value: 178782 * M, periodLabel: "9M FY2026" },
    });
  });

  it("F3-2: debt-to-equity expands total debt into its components (Apple FY2026)", () => {
    const t = trail(buildSourceTrail(appleFacts, APPLE_CIK, "FY2026", "debt_to_equity"));
    expect(t.formula).toBe("total_debt / stockholders_equity");
    expect(t.sources).toEqual([
      {
        kind: "computed",
        name: "total_debt",
        value: (78114 + 1997) * M,
        reason: null,
        formula: "long_term_debt + commercial_paper",
        inputs: [
          {
            kind: "reported",
            name: "long_term_debt",
            value: 78114 * M,
            fact: expect.objectContaining({ concept: "LongTermDebt", start: null }),
          },
          {
            kind: "reported",
            name: "commercial_paper",
            value: 1997 * M,
            fact: expect.objectContaining({ concept: "CommercialPaper" }),
          },
        ],
      },
      {
        kind: "reported",
        name: "stockholders_equity",
        value: 112093 * M,
        fact: expect.objectContaining({ concept: "StockholdersEquity", ...APPLE_10K_FY2026 }),
      },
    ]);
  });

  it("F3-2: total debt lists its components (Apple FY2026)", () => {
    const t = trail(buildSourceTrail(appleFacts, APPLE_CIK, "FY2026", "total_debt"));
    expect(t.formula).toBe("long_term_debt + commercial_paper");
    expect(t.sources.map((s) => [s.kind, s.name, "value" in s ? s.value : null])).toEqual([
      ["reported", "long_term_debt", 78114 * M],
      ["reported", "commercial_paper", 1997 * M],
    ]);
  });

  it("F3-2: free cash flow lists operating cash flow and capex (Apple FY2026)", () => {
    const t = trail(buildSourceTrail(appleFacts, APPLE_CIK, "FY2026", "free_cash_flow"));
    expect(t.formula).toBe("operating_cash_flow − capex");
    expect(t.value).toBe((145097 - 9041) * M);
    expect(t.sources.map((s) => [s.kind, s.name, "value" in s ? s.value : null])).toEqual([
      ["reported", "operating_cash_flow", 145097 * M],
      ["reported", "capex", 9041 * M],
    ]);
  });
});

describe("F3 missing values", () => {
  it("F2-4: a missing metric keeps its reason and lists found and missing inputs (JPMorgan FY2025 gross margin)", () => {
    const t = trail(buildSourceTrail(jpmFacts, JPM_CIK, "FY2025", "gross_margin"));
    expect(t.value).toBeNull();
    expect(t.reason).toBe("missing_input:gross_profit");
    expect(t.formula).toBe("gross_profit / revenue");
    expect(t.sources).toEqual([
      { kind: "missing", name: "gross_profit" },
      {
        kind: "reported",
        name: "revenue",
        value: 182447 * M,
        fact: expect.objectContaining({ concept: "Revenues", form: "10-K" }),
      },
    ]);
  });

  it("F2-4: a missing reported metric has its reason and no source (JPMorgan FY2025 gross profit)", () => {
    const t = trail(buildSourceTrail(jpmFacts, JPM_CIK, "FY2025", "gross_profit"));
    expect(t).toMatchObject({ value: null, reason: "no_data", formula: null, sources: [] });
  });

  it("F2-4: a missing computed operand keeps its reason (JPMorgan FY2025 debt-to-equity)", () => {
    const t = trail(buildSourceTrail(jpmFacts, JPM_CIK, "FY2025", "debt_to_equity"));
    expect(t.reason).toBe("missing_input:total_debt");
    expect(t.sources[0]).toEqual({
      kind: "computed",
      name: "total_debt",
      value: null,
      reason: "missing_input:long_term_debt",
      formula: null,
      inputs: [],
    });
    expect(t.sources[1]).toMatchObject({ kind: "reported", name: "stockholders_equity" });
  });

  it("F3-1: a period with no data at all is no_data (Apple FY1990)", () => {
    expect(buildSourceTrail(appleFacts, APPLE_CIK, "FY1990", "revenue")).toEqual({
      kind: "no_data",
    });
    expect(buildSourceTrail([], APPLE_CIK, "FY2026", "revenue")).toEqual({ kind: "no_data" });
  });
});

describe("F3 source page routes", () => {
  it("F3-1: parses period and metric params", () => {
    expect(parseSourceParams("FY2026", "revenue")).toEqual({
      key: "FY2026",
      label: "FY2026",
      metric: "revenue",
    });
    expect(parseSourceParams("FY2026Q4", "gross_margin")).toEqual({
      key: "FY2026Q4",
      label: "Q4 FY2026",
      metric: "gross_margin",
    });
  });

  it("F3-1: rejects bad period and metric params (FY26, FY2026Q5, Revenue, gross-margin)", () => {
    for (const period of ["FY26", "FY2026Q5", "fy2026", "FY2026-9M", "2026", ""]) {
      expect(parseSourceParams(period, "revenue")).toEqual({ error: "bad_period" });
    }
    for (const metric of ["Revenue", "gross-margin", "capex", "toString", ""]) {
      expect(parseSourceParams("FY2026", metric)).toEqual({ error: "bad_metric" });
    }
    expect(parseSourceParams("FY26", "Revenue")).toEqual({ error: "bad_period" });
  });

  it("F3-1: builds the source page path (AAPL, BRK-B, FY2026Q4)", () => {
    expect(sourcePagePath("AAPL", "FY2026Q4", "revenue")).toBe("/company/AAPL/FY2026Q4/revenue");
    expect(sourcePagePath("BRK-B", "FY2025", "debt_to_equity")).toBe(
      "/company/BRK-B/FY2025/debt_to_equity",
    );
  });

  it("F3-1: labels fiscal periods (FY, quarters and year-to-date)", () => {
    expect(periodLabel({ fy: 2026, fp: "FY" })).toBe("FY2026");
    expect(periodLabel({ fy: 2026, fp: "Q2" })).toBe("Q2 FY2026");
    expect(periodLabel({ fy: 2026, fp: "9M" })).toBe("9M FY2026");
    expect(periodLabel({ fy: 2026, fp: "6M" })).toBe("6M FY2026");
  });

  it("F3-1: CANONICAL_METRICS matches the metrics computeMetrics returns", () => {
    const values = latestByPeriod(appleFacts, buildFiscalCalendar(appleFacts));
    expect([...CANONICAL_METRICS]).toEqual(Object.keys(computeMetrics(values, "FY2026")));
  });
});
