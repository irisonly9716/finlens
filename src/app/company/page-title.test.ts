import { describe, expect, it } from "vitest";
import { CANONICAL_METRICS, periodLabel } from "@/lib/domain/source-trail";
import { companyTitle, sourceTitle } from "./page-title";

const APPLE = { name: "Apple Inc.", ticker: "AAPL" };

// WCAG 2.4.2 (Page Titled), issue #32: a title says what the page is about.
describe("#32: companyTitle", () => {
  it("#32: names the company and its ticker, then the site", () => {
    expect(companyTitle(APPLE)).toBe("Apple Inc. (AAPL) · FinLens");
  });

  it("#32: uses the SEC spelling of a ticker with a dash", () => {
    expect(companyTitle({ name: "Berkshire Hathaway Inc", ticker: "BRK-B" })).toBe(
      "Berkshire Hathaway Inc (BRK-B) · FinLens",
    );
  });
});

describe("#32: sourceTitle", () => {
  it("#32: names the metric and fiscal period, then the company, then the site", () => {
    expect(sourceTitle(APPLE, "gross_margin", periodLabel({ fy: 2026, fp: "FY" }))).toBe(
      "Gross margin, FY2026 · Apple Inc. (AAPL) · FinLens",
    );
  });

  it("#32: shows a quarter as Q4 FY2026", () => {
    expect(sourceTitle(APPLE, "revenue", periodLabel({ fy: 2026, fp: "Q4" }))).toBe(
      "Revenue, Q4 FY2026 · Apple Inc. (AAPL) · FinLens",
    );
  });

  it("#32: every canonical metric gets its table label, never the snake_case id", () => {
    for (const metric of CANONICAL_METRICS) {
      const title = sourceTitle(APPLE, metric, "FY2026");
      expect(title, metric).not.toContain("_");
      expect(title, metric).toMatch(/^[A-Z][\w -]+, FY2026 · Apple Inc\. \(AAPL\) · FinLens$/);
    }
  });
});
