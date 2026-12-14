import { describe, expect, it, vi } from "vitest";
import type { Headline, NewsArticle } from "@/lib/domain/news";
import type { GdeltResult } from "./gdelt";
import { companiesToRefresh, CURATED_CIKS, refreshNews, type RefreshDeps } from "./news-refresh";

const START = Date.parse("2026-12-13T09:00:00Z");
const OPTIONS = { gapMs: 5_500, budgetMs: 270_000, perCompanyMs: 20_000 };

function article(title: string, url: string): NewsArticle {
  return { url, title, domain: "news.example.com", seendate: "20261212T120000Z" };
}

/** Fake I/O on a fake clock: each GDELT request takes `requestMs`, sleeping advances time. */
function fakeDeps(
  results: Record<string, GdeltResult>,
  requestMs = 1_000,
): RefreshDeps & { requests: { name: string; at: number }[]; stored: Map<string, readonly Headline[]> } {
  let now = START;
  const requests: { name: string; at: number }[] = [];
  const stored = new Map<string, readonly Headline[]>();
  return {
    requests,
    stored,
    clock: () => now,
    sleep: vi.fn(async (ms: number) => {
      now += ms;
    }),
    fetchArticles: async (name) => {
      requests.push({ name, at: now });
      now += requestMs;
      return results[name] ?? { ok: true, articles: [] };
    },
    store: async (cik, headlines) => {
      stored.set(cik, headlines);
      return { ok: true, value: headlines.length };
    },
  };
}

describe("companiesToRefresh", () => {
  it("F5-7: curated companies first, then watchlisted ones, each once, capped", () => {
    expect(CURATED_CIKS).toEqual(["0000320193", "0000019617", "0000789019"]);
    expect(companiesToRefresh(["1", "2"], ["2", "3", "4"], 3)).toEqual(["1", "2", "3"]);
  });
});

describe("refreshNews", () => {
  const NAMES = new Map([
    ["0000320193", "Apple Inc."],
    ["0000789019", "MICROSOFT CORP"],
    ["0000000001", "Inc."],
  ]);

  it("F5-7: queries the short name and stores only titles that name the company", async () => {
    const deps = fakeDeps({
      Apple: {
        ok: true,
        articles: [
          article("Apple unveils a new chip", "https://a.example/1"),
          article("Pineapple season starts", "https://a.example/2"),
        ],
      },
    });
    const outcomes = await refreshNews(["0000320193"], NAMES, deps, OPTIONS);
    expect(deps.requests.map((r) => r.name)).toEqual(["Apple"]);
    expect(deps.stored.get("0000320193")?.map((h) => h.url)).toEqual(["https://a.example/1"]);
    expect(outcomes).toEqual([{ cik: "0000320193", status: "stored", headlines: 1 }]);
  });

  it("F5-7: GDELT requests run one at a time, at least the gap apart", async () => {
    const deps = fakeDeps({}, 2_000);
    await refreshNews(["0000320193", "0000789019"], NAMES, deps, OPTIONS);
    const [first, second] = deps.requests;
    expect(deps.requests).toHaveLength(2);
    // The first request ends 2 s after it starts; the next starts 5.5 s after that.
    expect((second?.at ?? 0) - (first?.at ?? 0)).toBe(2_000 + 5_500);
    expect(deps.sleep).toHaveBeenCalledTimes(1);
  });

  it("F5-7: skips unknown CIKs and names with nothing left, without a request", async () => {
    const deps = fakeDeps({});
    const outcomes = await refreshNews(["0000000002", "0000000001"], NAMES, deps, OPTIONS);
    expect(deps.requests).toEqual([]);
    expect(deps.sleep).not.toHaveBeenCalled();
    expect(outcomes).toEqual([
      { cik: "0000000002", status: "skipped", reason: "unknown_cik" },
      { cik: "0000000001", status: "skipped", reason: "no_name" },
    ]);
  });

  it("F5-7: a GDELT failure fails that company only", async () => {
    const deps = fakeDeps({ Apple: { ok: false, reason: "rate_limited" } });
    const outcomes = await refreshNews(["0000320193", "0000789019"], NAMES, deps, OPTIONS);
    expect(outcomes).toEqual([
      { cik: "0000320193", status: "failed", reason: "rate_limited" },
      { cik: "0000789019", status: "stored", headlines: 0 },
    ]);
  });

  it("F5-7: a database failure is reported for that company", async () => {
    const deps = fakeDeps({});
    deps.store = async () => ({ ok: false, reason: "23514" });
    expect(await refreshNews(["0000320193"], NAMES, deps, OPTIONS)).toEqual([
      { cik: "0000320193", status: "failed", reason: "store_23514" },
    ]);
  });

  it("F5-7: stops starting companies that couldn't finish within the budget", async () => {
    const deps = fakeDeps({}, 10_000);
    const budget = { ...OPTIONS, budgetMs: 45_000 };
    const outcomes = await refreshNews(["0000320193", "0000789019"], NAMES, deps, budget);
    // Apple: 0 + 5.5 + 20 ≤ 45 → runs (10 s). Microsoft: 10 + 5.5 + 20 ≤ 45 → runs.
    expect(outcomes.map((o) => o.status)).toEqual(["stored", "stored"]);

    const late = fakeDeps({}, 30_000);
    const lateOutcomes = await refreshNews(["0000320193", "0000789019"], NAMES, late, budget);
    // Microsoft: 30 + 5.5 + 20 > 45 → skipped, never requested.
    expect(lateOutcomes[1]).toEqual({ cik: "0000789019", status: "skipped", reason: "out_of_time" });
    expect(late.requests).toHaveLength(1);
  });

  describe("retry", () => {
    const RETRY = { ...OPTIONS, retryDelayMs: 30_000 };

    /** fakeDeps whose GDELT answers come from a queue, one per request. */
    function queued(answers: GdeltResult[]): ReturnType<typeof fakeDeps> {
      const deps = fakeDeps({});
      const base = deps.fetchArticles;
      deps.fetchArticles = async (name) => {
        await base(name);
        return answers.shift() ?? { ok: true, articles: [] };
      };
      return deps;
    }

    it.each(["rate_limited", "timeout", "network_error", "network_error:ECONNRESET"] as const)(
      "F5-7: after %s, waits the retry delay and retries that company once",
      async (reason) => {
        const deps = queued([
          { ok: false, reason },
          { ok: true, articles: [] },
        ]);
        const outcomes = await refreshNews(["0000320193"], NAMES, deps, RETRY);
        expect(deps.requests.map((r) => r.name)).toEqual(["Apple", "Apple"]);
        expect((deps.requests[1]?.at ?? 0) - (deps.requests[0]?.at ?? 0)).toBe(1_000 + 30_000);
        expect(outcomes).toEqual([{ cik: "0000320193", status: "stored", headlines: 0 }]);
      },
    );

    it("F5-7: retries only once, and reports the second failure", async () => {
      const deps = queued([
        { ok: false, reason: "rate_limited" },
        { ok: false, reason: "network_error:ECONNRESET" },
      ]);
      expect(await refreshNews(["0000320193"], NAMES, deps, RETRY)).toEqual([
        { cik: "0000320193", status: "failed", reason: "network_error:ECONNRESET" },
      ]);
      expect(deps.requests).toHaveLength(2);
    });

    it("F5-7: doesn't retry other failures, or without a retry delay", async () => {
      const http = queued([{ ok: false, reason: "http_500" }]);
      await refreshNews(["0000320193"], NAMES, http, RETRY);
      expect(http.requests).toHaveLength(1);

      const noRetry = queued([{ ok: false, reason: "rate_limited" }]);
      await refreshNews(["0000320193"], NAMES, noRetry, OPTIONS);
      expect(noRetry.requests).toHaveLength(1);
    });

    it("F5-7: doesn't retry when the retry couldn't finish within the budget", async () => {
      const deps = queued([{ ok: false, reason: "rate_limited" }]);
      // 1 s used + 30 s delay + 20 s per company > 45 s.
      await refreshNews(["0000320193"], NAMES, deps, { ...RETRY, budgetMs: 45_000 });
      expect(deps.requests).toHaveLength(1);
    });
  });
});
