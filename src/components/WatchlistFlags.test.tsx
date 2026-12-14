// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import apple from "@/lib/domain/__fixtures__/aapl-submissions.json";
import { filingsOf } from "@/lib/domain/__fixtures__/load-filings";
import { watchlistFlags, type WatchlistFlag } from "@/lib/domain/watchlist-flags";
import { MAX_FILING_FLAGS, WatchlistFlags } from "./WatchlistFlags";

// Apple's real filings (fixture downloaded 2026-12-13) since Oct 1, 2026, plus a
// made-up net margin move.
const APPLE = filingsOf(apple);
const MARGINS = { period: "Q3 FY2026", gross_margin: 0.46, operating_margin: 0.3, net_margin: 0.25 };
const FLAGS = watchlistFlags(
  { seenAt: "2026-08-15T00:00:00Z", seenMargins: MARGINS },
  { ...APPLE, margins: { ...MARGINS, period: "Q4 FY2026", net_margin: 0.291 } },
);

afterEach(cleanup);

describe("WatchlistFlags", () => {
  it("F6-2: each flag has an icon and text; filings link to sec.gov; amendments say so", () => {
    render(<WatchlistFlags flags={FLAGS} label="Changes for AAPL" hasMarginBaseline />);
    const list = screen.getByRole("list", { name: "Changes for AAPL" });
    const items = Array.from(list.children).map((li) => li.textContent);
    expect(items).toEqual([
      "📄New 8-K filed Nov 9, 2026",
      "📄New 10-K filed Nov 3, 2026",
      "📄New 8-K filed Nov 2, 2026",
      "📄New 8-K/A (amendment) filed Sep 1, 2026",
      "Net margin ▲up 4.1 pp (25.0% in Q3 FY2026 → 29.1% in Q4 FY2026)",
    ]);
    const tenK = screen.getByRole("link", { name: "New 10-K filed Nov 3, 2026" });
    expect(tenK.getAttribute("href")).toBe(
      "https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.htm",
    );
  });

  it("F6-2: a downward move says down", () => {
    const down: WatchlistFlag = {
      kind: "margin_move",
      metric: "gross_margin",
      from: 0.46,
      to: 0.41,
      change: -0.05,
      fromPeriod: "Q3 FY2026",
      toPeriod: "Q4 FY2026",
    };
    render(<WatchlistFlags flags={[down]} label="Changes for AAPL" hasMarginBaseline />);
    expect(screen.getByRole("list").textContent).toContain("Gross margin ▼down 5.0 pp");
  });

  it("F6-2: lists at most five new filings and counts the rest", () => {
    const filing = FLAGS[0];
    const many = Array.from({ length: MAX_FILING_FLAGS + 2 }, (_, i) => ({
      ...filing,
      accessionNumber: `0000320193-26-00010${i}`,
    }));
    render(<WatchlistFlags flags={many} label="Changes for AAPL" hasMarginBaseline />);
    const items = Array.from(screen.getByRole("list").children).map((li) => li.textContent);
    expect(items).toHaveLength(MAX_FILING_FLAGS + 1);
    expect(items.at(-1)).toBe("and 2 more new filings");
  });

  it("F6-2: no flags says so; no margin baseline says when tracking starts", () => {
    render(<WatchlistFlags flags={[]} label="Changes for AAPL" hasMarginBaseline={false} />);
    expect(screen.getByText("No changes since you marked it as seen.")).toBeTruthy();
    expect(screen.getByText(/Margin changes are tracked from the next/)).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("F6-2: unavailable SEC data is said in words", () => {
    render(<WatchlistFlags flags={null} label="Changes for AAPL" hasMarginBaseline />);
    expect(screen.getByText(/Changes unavailable/)).toBeTruthy();
  });
});
