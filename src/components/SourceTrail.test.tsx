// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import apple from "@/lib/domain/__fixtures__/aapl-companyfacts.json";
import jpm from "@/lib/domain/__fixtures__/jpm-companyfacts.json";
import { allFacts } from "@/lib/domain/__fixtures__/load-facts";
import type { CanonicalMetric } from "@/lib/domain/metrics";
import { buildSourceTrail, type SourceTrail } from "@/lib/domain/source-trail";
import { SourceTrailView } from "./SourceTrail";

const appleFacts = allFacts(apple);
const jpmFacts = allFacts(jpm);

function trailOf(
  facts: typeof appleFacts,
  cik: string,
  key: string,
  metric: CanonicalMetric,
): SourceTrail {
  const result = buildSourceTrail(facts, cik, key, metric);
  if (result.kind !== "trail") throw new Error("expected a trail");
  return result;
}

const INDEX_LINK =
  /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/\d{18}\/\d{10}-\d{2}-\d{6}-index\.htm$/;

afterEach(cleanup);

describe("SourceTrailView", () => {
  it("F3-1: a reported number shows form, period with dates, filing date, concept, accession and the sec.gov link", () => {
    render(<SourceTrailView trail={trailOf(appleFacts, "0000320193", "FY2026", "revenue")} />);
    const sources = screen.getByRole("list", { name: "Sources" });
    const text = sources.textContent ?? "";
    expect(text).toContain("Revenue: 478,834 $M");
    expect(text).toContain("10-K");
    expect(text).toContain("FY2026 (2025-09-28 to 2026-09-26)");
    expect(text).toContain("2026-11-03");
    expect(text).toContain("us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax");
    expect(text).toContain("0000320193-26-000026");
    const link = within(sources).getByRole("link", {
      name: "Open filing 0000320193-26-000026 on sec.gov",
    });
    expect(link.getAttribute("href")).toBe(
      "https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.htm",
    );
    expect(screen.queryByText(/Formula/)).toBeNull();
  });

  it("F3-1: a balance-sheet value shows its date as of the period end (Apple FY2026 cash)", () => {
    render(<SourceTrailView trail={trailOf(appleFacts, "0000320193", "FY2026", "cash")} />);
    expect(screen.getByRole("list", { name: "Sources" }).textContent).toContain(
      "FY2026 (as of 2026-09-26)",
    );
  });

  it("F3-2: a margin shows its formula in words and a source link per input", () => {
    render(<SourceTrailView trail={trailOf(appleFacts, "0000320193", "FY2026", "gross_margin")} />);
    expect(screen.getByText("Gross profit ÷ Revenue")).toBeTruthy();
    const headings = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual(["Gross profit: 233,602 $M", "Revenue: 478,834 $M"]);
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(2);
    for (const link of links) expect(link.getAttribute("href")).toMatch(INDEX_LINK);
  });

  it("F3-2: a derived Q4 shows FY − 9M YTD with the FY and 9M facts and both filing links", () => {
    render(<SourceTrailView trail={trailOf(appleFacts, "0000320193", "FY2026Q4", "revenue")} />);
    const text = screen.getByRole("list", { name: "Sources" }).textContent ?? "";
    expect(text).toContain("Revenue: 114,477 $M derived");
    expect(text).toContain("Q4 = FY − 9M YTD");
    expect(text).toContain("FY (full fiscal year)");
    expect(text).toContain("9M YTD (first nine months)");
    expect(text).toContain("9M FY2026 (2025-09-28 to 2026-06-27)");
    expect(screen.getAllByRole("link").map((a) => a.textContent)).toEqual([
      "Open filing 0000320193-26-000026 on sec.gov",
      "Open filing 0000320193-26-000020 on sec.gov",
    ]);
  });

  it("F3-2: debt-to-equity expands total debt with its formula and component sources", () => {
    render(<SourceTrailView trail={trailOf(appleFacts, "0000320193", "FY2026", "debt_to_equity")} />);
    expect(screen.getByText("Total debt ÷ Stockholders' equity")).toBeTruthy();
    expect(screen.getByText("Total debt = Long-term debt + Commercial paper")).toBeTruthy();
    const headings = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual([
      "Total debt: 80,111 $M",
      "Long-term debt: 78,114 $M",
      "Commercial paper: 1,997 $M",
      "Stockholders' equity: 112,093 $M",
    ]);
    expect(screen.getAllByRole("link")).toHaveLength(3);
  });

  it("F2-4: a missing input shows — and no link; found inputs keep theirs (JPMorgan FY2025 gross margin)", () => {
    render(<SourceTrailView trail={trailOf(jpmFacts, "0000019617", "FY2025", "gross_margin")} />);
    const headings = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual(["Gross profit: — no data", "Revenue: 182,447 $M"]);
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toContain("/data/19617/");
  });

  it("F2-4: a missing reported number says it has no source and shows no link (JPMorgan FY2025 gross profit)", () => {
    render(<SourceTrailView trail={trailOf(jpmFacts, "0000019617", "FY2025", "gross_profit")} />);
    expect(screen.getByText(/No source: SEC companyfacts has no value/)).toBeTruthy();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });
});
