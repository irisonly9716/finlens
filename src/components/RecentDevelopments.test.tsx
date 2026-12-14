// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import apple from "@/lib/domain/__fixtures__/aapl-submissions.json";
import { filingsOf } from "@/lib/domain/__fixtures__/load-filings";
import { recentEightKs, type EightKEvent } from "@/lib/domain/recent-developments";
import { DISCLAIMER, RecentDevelopmentsList } from "./RecentDevelopments";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/sources/submissions", () => ({ getCompanyFilings: vi.fn() }));

// Apple's real 8-Ks (fixture downloaded 2026-12-13), as of Dec 13, 2026, with a longer
// window so the 8-K/A of Sep 1 is included.
const EVENTS = recentEightKs(filingsOf(apple), new Date("2026-12-13T12:00:00Z"), 120);

afterEach(cleanup);

/** The top-level entries of the 8-K list. */
function filingItems(): HTMLElement[] {
  return Array.from(screen.getByRole("list", { name: "8-K filings" }).children) as HTMLElement[];
}

describe("RecentDevelopmentsList", () => {
  it("F5-6: shows each 8-K's date, form, categories, items and sec.gov link", () => {
    render(<RecentDevelopmentsList events={EVENTS} />);
    const filings = filingItems();
    expect(filings).toHaveLength(3);

    const earnings = filings[1];
    expect(earnings.textContent).toContain("Nov 2, 2026 · 8-K");
    expect(within(earnings).getByRole("list", { name: "Categories" }).textContent).toContain("Earnings");
    expect(earnings.textContent).toContain("Items 2.02, 9.01");
    const link = within(earnings).getByRole("link", {
      name: "View filing on sec.gov: 8-K filed Nov 2, 2026",
    });
    expect(link.getAttribute("href")).toBe(
      "https://www.sec.gov/Archives/edgar/data/320193/000032019326000024/0000320193-26-000024-index.htm",
    );

    expect(filings[2].textContent).toContain("Sep 1, 2026 · 8-K/A (amendment)");
    expect(filings[2].textContent).toContain("Leadership change");
    expect(screen.getByText(DISCLAIMER)).toBeTruthy();
  });

  it("F5-6: high severity shows text next to its icon, not color alone", () => {
    const high: EightKEvent = { ...EVENTS[0], categories: ["cybersecurity_incident"], severity: "high" };
    render(<RecentDevelopmentsList events={[high]} />);
    const categories = screen.getByRole("list", { name: "Categories" });
    expect(categories.textContent).toContain("Cybersecurity incident");
    expect(categories.textContent).toContain("High severity");
  });

  it("F5-4, F5-5: with nothing in range, says so and still shows the disclaimer", () => {
    render(<RecentDevelopmentsList events={[]} />);
    expect(screen.getByText("No 8-K filings in the last 90 days.")).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getByText(DISCLAIMER)).toBeTruthy();
  });
});
