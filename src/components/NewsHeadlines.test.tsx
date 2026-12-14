// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadNewsHeadlines, NewsHeadlineList } from "./NewsHeadlines";

const mocks = vi.hoisted(() => ({ client: vi.fn(), list: vi.fn() }));
vi.mock("next/server", () => ({ connection: vi.fn(async () => undefined) }));
vi.mock("@/lib/sources/supabase-public", () => ({ createSupabasePublicClient: mocks.client }));
vi.mock("@/lib/sources/news-items", () => ({ listRecentHeadlines: mocks.list }));

afterEach(cleanup);

const HEADLINES = [
  {
    url: "https://a.example/apple-chip",
    title: "Apple unveils a new chip",
    domain: "a.example",
    publishedAt: new Date("2026-12-12T23:30:00Z"),
  },
  {
    url: "https://b.example/apple-store",
    title: "Apple opens a store",
    domain: "b.example",
    publishedAt: new Date("2026-12-01T08:00:00Z"),
  },
];

describe("NewsHeadlineList", () => {
  it("F5-7: shows each headline's title link, domain and date, in order", () => {
    render(<NewsHeadlineList headlines={HEADLINES} />);
    const section = screen.getByRole("region", { name: "News headlines" });
    expect(section.textContent).toContain("Headlines from the last 30 days that name the company");
    const items = within(within(section).getByRole("list", { name: "News headlines" })).getAllByRole(
      "listitem",
    );
    expect(items).toHaveLength(2);

    const link = within(items[0]!).getByRole("link", { name: "Apple unveils a new chip" });
    expect(link.getAttribute("href")).toBe("https://a.example/apple-chip");
    expect(items[0]!.textContent).toContain("a.example");
    // Dates are shown in UTC, the time GDELT records.
    const time = items[0]!.querySelector("time");
    expect(time?.textContent).toBe("Dec 12, 2026");
    expect(time?.getAttribute("dateTime")).toBe("2026-12-12T23:30:00.000Z");
    expect(within(items[1]!).getByRole("link").textContent).toBe("Apple opens a store");
  });

  it("F5-7: credits the GDELT Project with a link", () => {
    render(<NewsHeadlineList headlines={HEADLINES} />);
    expect(screen.getByText(/News via/).textContent).toBe("News via the GDELT Project");
    expect(screen.getByRole("link", { name: "the GDELT Project" }).getAttribute("href")).toBe(
      "https://www.gdeltproject.org/",
    );
  });

  it("F5-7: renders nothing without headlines", () => {
    const { container } = render(<NewsHeadlineList headlines={[]} />);
    expect(container.innerHTML).toBe("");
  });

  it("F5-7: the heading level fits the page", () => {
    render(<NewsHeadlineList headlines={HEADLINES} heading="h3" />);
    expect(screen.getByRole("heading", { level: 3, name: "News headlines" })).toBeTruthy();
  });
});

describe("loadNewsHeadlines", () => {
  const NOW = new Date("2026-12-13T12:00:00Z");

  it("F5-7: reads the company's headlines with the public client", async () => {
    const client = {};
    mocks.client.mockResolvedValue(client);
    mocks.list.mockResolvedValue({ ok: true, value: HEADLINES });
    expect(await loadNewsHeadlines("0000320193", NOW)).toEqual(HEADLINES);
    expect(mocks.list).toHaveBeenCalledWith(client, "0000320193", NOW);
  });

  it("F5-7: no Supabase config, a failed read or a throw gives no headlines", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.client.mockResolvedValueOnce(null);
    expect(await loadNewsHeadlines("0000320193", NOW)).toEqual([]);

    mocks.client.mockResolvedValue({});
    mocks.list.mockResolvedValueOnce({ ok: false, reason: "PGRST205" });
    expect(await loadNewsHeadlines("0000320193", NOW)).toEqual([]);
    mocks.list.mockRejectedValueOnce(new Error("network"));
    expect(await loadNewsHeadlines("0000320193", NOW)).toEqual([]);
    expect(error).toHaveBeenCalledTimes(2);
    error.mockRestore();
  });
});
