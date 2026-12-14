// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import apple from "@/lib/domain/__fixtures__/aapl-submissions.json";
import { filingsOf } from "@/lib/domain/__fixtures__/load-filings";
import { recentEightKs, type EightKEvent } from "@/lib/domain/recent-developments";
import { getCompanyFilings } from "@/lib/sources/submissions";
import { DISCLAIMER, RecentDevelopments, RecentDevelopmentsList } from "./RecentDevelopments";

const mocks = vi.hoisted(() => ({ headlines: vi.fn() }));
vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/sources/submissions", () => ({ getCompanyFilings: vi.fn() }));
vi.mock("./NewsHeadlines", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./NewsHeadlines")>()),
  loadNewsHeadlines: mocks.headlines,
}));

// Apple's real 8-Ks (fixture downloaded 2026-12-13), as of Dec 13, 2026, with a longer
// window so the 8-K/A of Sep 1 is included.
const EVENTS = recentEightKs(filingsOf(apple), new Date("2026-12-13T12:00:00Z"), 120);

const HEADLINES = [
  {
    url: "https://a.example/apple-chip",
    title: "Apple unveils a new chip",
    domain: "a.example",
    publishedAt: new Date("2026-12-12T23:30:00Z"),
  },
];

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

  it("F5-4, F5-5: with no 8-Ks and no news, one combined message and the disclaimer", () => {
    render(<RecentDevelopmentsList events={[]} headlines={[]} />);
    expect(
      screen.getByText("No 8-K filings in the last 90 days and no news in the last 30 days."),
    ).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getByText(DISCLAIMER)).toBeTruthy();
  });

  it("F5-4, F5-7: with 8-Ks but no news, the 8-K list and no news block", () => {
    render(<RecentDevelopmentsList events={EVENTS} headlines={[]} />);
    expect(filingItems()).toHaveLength(3);
    expect(screen.queryByRole("heading", { name: "News headlines" })).toBeNull();
    expect(screen.queryByRole("link", { name: "the GDELT Project" })).toBeNull();
    expect(document.body.textContent).not.toContain("no news");
    expect(screen.getByText(DISCLAIMER)).toBeTruthy();
  });

  it("F5-4, F5-7: with news but no 8-Ks, says so and shows the headlines with attribution", () => {
    render(<RecentDevelopmentsList events={[]} headlines={HEADLINES} />);
    expect(screen.getByText("No 8-K filings in the last 90 days.")).toBeTruthy();
    expect(screen.queryByRole("list", { name: "8-K filings" })).toBeNull();
    expect(screen.getByRole("heading", { level: 3, name: "News headlines" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Apple unveils a new chip" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "the GDELT Project" }).getAttribute("href")).toBe(
      "https://www.gdeltproject.org/",
    );
    expect(screen.getByText(DISCLAIMER)).toBeTruthy();
  });

  it("F5-7: with both, the 8-K list first, then the headlines", () => {
    render(<RecentDevelopmentsList events={EVENTS} headlines={HEADLINES} />);
    const filings = screen.getByRole("list", { name: "8-K filings" });
    const news = screen.getByRole("list", { name: "News headlines" });
    expect(filings.compareDocumentPosition(news) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("link", { name: "the GDELT Project" })).toBeTruthy();
  });
});

describe("RecentDevelopments", () => {
  it("F5-4, F5-7: loads 8-Ks and headlines for the company before rendering", async () => {
    vi.mocked(getCompanyFilings).mockResolvedValue(filingsOf(apple));
    mocks.headlines.mockResolvedValue(HEADLINES);
    render(await RecentDevelopments({ cik: "0000320193" }));
    expect(getCompanyFilings).toHaveBeenCalledWith("0000320193");
    expect(mocks.headlines).toHaveBeenCalledWith("0000320193", expect.any(Date));
    expect(screen.getByRole("heading", { level: 2, name: "Recent developments" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: "News headlines" })).toBeTruthy();
    expect(screen.getByText(DISCLAIMER)).toBeTruthy();
  });

  it("F5-7: with SEC unavailable, still shows the headlines and the disclaimer", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(getCompanyFilings).mockRejectedValue(new Error("SEC down"));
    mocks.headlines.mockResolvedValue(HEADLINES);
    render(await RecentDevelopments({ cik: "0000320193" }));
    expect(screen.getByRole("status").textContent).toContain("temporarily unavailable");
    expect(document.body.textContent).not.toContain("No 8-K filings");
    expect(screen.getByRole("link", { name: "Apple unveils a new chip" })).toBeTruthy();
    expect(screen.getByText(DISCLAIMER)).toBeTruthy();
    error.mockRestore();
  });

  it("F5-5: with SEC unavailable and no news, the notice and the disclaimer only", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(getCompanyFilings).mockRejectedValue(new Error("SEC down"));
    mocks.headlines.mockResolvedValue([]);
    render(await RecentDevelopments({ cik: "0000320193" }));
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "News headlines" })).toBeNull();
    expect(screen.getByText(DISCLAIMER)).toBeTruthy();
    error.mockRestore();
  });
});
