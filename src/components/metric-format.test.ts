import { describe, expect, it } from "vitest";
import apple from "@/lib/domain/__fixtures__/aapl-companyfacts.json";
import { allFacts } from "@/lib/domain/__fixtures__/load-facts";
import { buildCompanyMetrics } from "@/lib/domain/company-metrics";
import {
  formatPercent,
  formatRatio,
  formatUsdMillions,
  formatValue,
  isDerivedQ4,
  METRIC_ROWS,
  reasonText,
} from "./metric-format";

describe("PRD §6: metric formatting", () => {
  it("PRD §6: amounts are USD millions with thousands separators", () => {
    expect(formatUsdMillions(391_035_000_000)).toBe("391,035");
    expect(formatUsdMillions(9_447_000_000)).toBe("9,447");
    expect(formatUsdMillions(1_499_999)).toBe("1");
  });

  it("PRD §6: negative amounts use a minus sign", () => {
    expect(formatUsdMillions(-1_234_000_000)).toBe("−1,234");
  });

  it("PRD §6: a non-zero amount that would round to 0 is never shown as 0", () => {
    expect(formatUsdMillions(400_000)).toBe("0.4");
    expect(formatUsdMillions(-400_000)).toBe("−0.4");
    expect(formatUsdMillions(40_000)).toBe("0.04");
    expect(formatUsdMillions(1)).toBe("0.000001");
    expect(formatUsdMillions(460_000)).toBe("0.5");
  });

  it("PRD §6: a reported 0 is shown as 0", () => {
    expect(formatUsdMillions(0)).toBe("0");
  });

  it("PRD §6: margins are percent with one decimal; debt-to-equity is a ratio", () => {
    expect(formatPercent(180683 / 391035)).toBe("46.2%");
    expect(formatPercent(-0.0512)).toBe("−5.1%");
    expect(formatPercent(-0.00001)).toBe("0.0%");
    expect(formatRatio((96662 + 9967) / 56950)).toBe("1.87");
    expect(formatValue(0.5, "percent")).toBe("50.0%");
    expect(formatValue(0.5, "ratio")).toBe("0.50");
    expect(formatValue(500_000_000, "usd_millions")).toBe("500");
  });

  it("PRD §6: rows cover the twelve canonical metrics once each", () => {
    expect(new Set(METRIC_ROWS.map((r) => r.metric)).size).toBe(12);
  });
});

describe("F2-4: reasons in words", () => {
  it("F2-4: no_data → no data", () => {
    expect(reasonText("no_data")).toBe("no data");
  });

  it("F2-4: missing_input:<name> → missing <name in words>", () => {
    expect(reasonText("missing_input:cost_of_revenue")).toBe("missing cost of revenue");
    expect(reasonText("missing_input:gross_profit")).toBe("missing gross profit");
    expect(reasonText("missing_input:capex")).toBe("missing capital expenditures");
    expect(reasonText("missing_input:stockholders_equity")).toBe("missing stockholders' equity");
    expect(reasonText("missing_input:long_term_debt")).toBe("missing long-term debt");
  });

  it("F2-4: zero_denominator:<name> → <name> is 0", () => {
    expect(reasonText("zero_denominator:revenue")).toBe("revenue is 0");
  });
});

describe("F2-2: derived Q4", () => {
  const { years, quarters } = buildCompanyMetrics(allFacts(apple));

  it("F2-2: a reported metric with a derived Q4 input is derived (Apple Q4 FY2026 revenue)", () => {
    expect(isDerivedQ4(quarters[0].metrics.revenue)).toBe(true);
  });

  it("F2-2: reported periods, year-end balances and ratios are not marked derived", () => {
    expect(isDerivedQ4(years[0].metrics.revenue)).toBe(false);
    expect(isDerivedQ4(quarters[1].metrics.revenue)).toBe(false);
    expect(isDerivedQ4(quarters[0].metrics.cash)).toBe(false);
    expect(isDerivedQ4(quarters[0].metrics.gross_margin)).toBe(false);
  });
});
