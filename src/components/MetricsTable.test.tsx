// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import apple from "@/lib/domain/__fixtures__/aapl-companyfacts.json";
import jpm from "@/lib/domain/__fixtures__/jpm-companyfacts.json";
import { allFacts } from "@/lib/domain/__fixtures__/load-facts";
import { buildCompanyMetrics, type MetricsPeriod } from "@/lib/domain/company-metrics";
import type { XbrlFact } from "@/lib/domain/xbrl-facts";
import { MetricsTable, UNITS_NOTE } from "./MetricsTable";

const appleFacts = allFacts(apple);
const appleMetrics = buildCompanyMetrics(appleFacts);
const jpmMetrics = buildCompanyMetrics(allFacts(jpm));

function renderTable(periods: readonly MetricsPeriod[], title = "Fiscal years"): HTMLTableElement {
  render(<MetricsTable id="t" title={title} periods={periods} />);
  return screen.getByRole("table");
}

/** The cell in the row whose header starts with `rowLabel`, in column `column` (0-based). */
function cell(table: HTMLTableElement, rowLabel: string, column: number): HTMLElement {
  const header = within(table).getByRole("rowheader", { name: new RegExp(`^${rowLabel}`) });
  const row = header.closest("tr") as HTMLTableRowElement;
  return within(row).getAllByRole("cell")[column];
}

afterEach(cleanup);

describe("MetricsTable", () => {
  it("PRD §6: has a caption with the units and header cells with scope", () => {
    const table = renderTable(appleMetrics.years);
    const caption = table.querySelector("caption");
    expect(caption?.textContent).toContain("Fiscal years");
    expect(caption?.textContent).toContain(UNITS_NOTE);
    const columns = within(table).getAllByRole("columnheader");
    expect(columns.map((c) => c.getAttribute("scope"))).toEqual(Array(6).fill("col"));
    expect(columns.map((c) => c.textContent)).toEqual([
      "Metric",
      "FY2026",
      "FY2025",
      "FY2024",
      "FY2023",
      "FY2022",
    ]);
    const rows = within(table).getAllByRole("rowheader");
    expect(rows).toHaveLength(12);
    expect(rows.every((r) => r.getAttribute("scope") === "row")).toBe(true);
    expect(rows[0].textContent).toBe("Revenue ($M)");
    expect(rows[2].textContent).toBe("Gross margin (%)");
    expect(rows[11].textContent).toBe("Debt-to-equity (×)");
  });

  it("PRD §6: the table scrolls in its own labelled, focusable container", () => {
    renderTable(appleMetrics.years);
    const region = screen.getByRole("region", { name: /Fiscal years/ });
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(region.className).toContain("overflow-x-auto");
  });

  it("F2-4: shows amounts in USD millions, margins in % and debt-to-equity as a ratio (Apple FY2026)", () => {
    const table = renderTable(appleMetrics.years);
    expect(cell(table, "Revenue", 0).textContent).toBe("478,834");
    expect(cell(table, "Gross margin", 0).textContent).toMatch(/^\d{1,2}\.\d%$/);
    expect(cell(table, "Debt-to-equity", 0).textContent).toMatch(/^\d+\.\d{2}$/);
  });

  it("F2-4: a missing value shows — with its reason in words, never 0 (JPMorgan FY2025)", () => {
    const table = renderTable(jpmMetrics.years);
    expect(cell(table, "Gross profit", 0).textContent).toBe("—no data");
    expect(cell(table, "Gross margin", 0).textContent).toBe("—missing gross profit");
    expect(cell(table, "Free cash flow", 0).textContent).toBe("—missing capital expenditures");
  });

  it("F2-2: a derived Q4 value says derived; reported quarters don't (Apple quarters)", () => {
    const table = renderTable(appleMetrics.quarters, "Quarters");
    expect(cell(table, "Revenue", 0).textContent).toBe("114,477derived");
    expect(cell(table, "Revenue", 3).textContent).toBe("143,756");
    // Margins and ratios carry no "derived" label (their formulas come with F3).
    expect(cell(table, "Gross margin", 0).textContent).not.toContain("derived");
  });

  it("F2-6: a flagged period shows an icon and text in its header and a note", () => {
    const original = appleFacts.find(
      (f) => f.concept === "GrossProfit" && f.start === "2023-10-01" && f.end === "2024-09-28",
    ) as XbrlFact;
    const restated: XbrlFact = {
      ...original,
      val: Math.round(original.val * 1.05),
      accn: "0000320193-26-999999",
      form: "10-K/A",
      filed: "2026-11-20",
    };
    const table = renderTable(buildCompanyMetrics([...appleFacts, restated]).years);
    const header = within(table).getByRole("columnheader", { name: /FY2024/ });
    expect(header.textContent).toBe("FY2024⚠Data-quality flag");
    expect(header.querySelector('[aria-hidden="true"]')?.textContent).toBe("⚠");
    expect(within(table).getAllByText("Data-quality flag")).toHaveLength(1);

    const notes = screen.getByRole("list", { name: "Data-quality flags" });
    expect(notes.textContent).toContain("Data-quality flag, FY2024:");
    expect(notes.textContent).toContain("more than 0.5% of revenue");
  });

  it("F2-6: no flags → no flag text and no notes", () => {
    renderTable(appleMetrics.years);
    expect(screen.queryByText(/Data-quality flag/)).toBeNull();
    expect(screen.queryByRole("list", { name: "Data-quality flags" })).toBeNull();
  });
});
