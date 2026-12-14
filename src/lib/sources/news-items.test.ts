import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { deleteOldHeadlines, listRecentHeadlines, listWatchedCiks, storeHeadlines } from "./news-items";

// A fake PostgREST query builder: records every call and resolves to `result`.
interface Call {
  method: string;
  args: unknown[];
}

function fakeClient(result: {
  data?: unknown;
  error: { code?: string } | null;
  count?: number | null;
}): { client: SupabaseClient; calls: Call[] } {
  const calls: Call[] = [];
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "upsert", "delete", "eq", "gte", "lte", "lt", "order", "limit"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push({ method, args });
      return builder;
    };
  }
  builder.then = (resolve: (value: unknown) => unknown) =>
    Promise.resolve({
      data: result.data ?? null,
      error: result.error,
      count: result.count ?? null,
    }).then(resolve);
  const client = {
    from: (table: string) => {
      calls.push({ method: "from", args: [table] });
      return builder;
    },
  } as unknown as SupabaseClient;
  return { client, calls };
}

const NOW = new Date("2026-12-13T09:00:00Z");
const CUTOFF = "2026-11-13T09:00:00.000Z";

describe("news_items access", () => {
  it("F5-7: reads only cik from watchlists, each CIK once", async () => {
    const { client, calls } = fakeClient({
      data: [{ cik: "0000320193" }, { cik: "0000019617" }, { cik: "0000320193" }],
      error: null,
    });
    expect(await listWatchedCiks(client)).toEqual({ ok: true, value: ["0000320193", "0000019617"] });
    expect(calls).toEqual([
      { method: "from", args: ["watchlists"] },
      { method: "select", args: ["cik"] },
    ]);
  });

  it("F5-7: watchlist errors and bad rows are failures, not throws", async () => {
    expect(await listWatchedCiks(fakeClient({ error: { code: "42501" } }).client)).toEqual({
      ok: false,
      reason: "42501",
    });
    expect(await listWatchedCiks(fakeClient({ data: [{ cik: 1 }], error: null }).client)).toEqual({
      ok: false,
      reason: "invalid_rows",
    });
    expect(await listWatchedCiks(fakeClient({ error: {} }).client)).toEqual({
      ok: false,
      reason: "unknown",
    });
  });

  it("F5-7: upserts headline, domain, URL and publish time on (cik, url)", async () => {
    const { client, calls } = fakeClient({ error: null });
    const headline = {
      url: "https://a.example/1",
      title: "Apple unveils a chip",
      domain: "a.example",
      publishedAt: new Date("2026-12-12T12:00:00Z"),
    };
    expect(await storeHeadlines(client, "0000320193", [headline], NOW)).toEqual({ ok: true, value: 1 });
    expect(calls).toEqual([
      { method: "from", args: ["news_items"] },
      {
        method: "upsert",
        args: [
          [
            {
              cik: "0000320193",
              url: "https://a.example/1",
              title: "Apple unveils a chip",
              domain: "a.example",
              published_at: "2026-12-12T12:00:00.000Z",
              fetched_at: "2026-12-13T09:00:00.000Z",
            },
          ],
          { onConflict: "cik,url" },
        ],
      },
    ]);
  });

  it("F5-7: storing no headlines makes no request; a write error is a failure", async () => {
    const empty = fakeClient({ error: null });
    expect(await storeHeadlines(empty.client, "0000320193", [], NOW)).toEqual({ ok: true, value: 0 });
    expect(empty.calls).toEqual([]);
    const headline = { url: "https://a.example/1", title: "t", domain: "d", publishedAt: NOW };
    expect(
      await storeHeadlines(
        fakeClient({ error: { code: "23514" } }).client,
        "0000320193",
        [headline],
        NOW,
      ),
    ).toEqual({ ok: false, reason: "23514" });
  });

  it("F5-7: deletes headlines published more than 30 days ago", async () => {
    const { client, calls } = fakeClient({ error: null, count: 3 });
    expect(await deleteOldHeadlines(client, NOW)).toEqual({ ok: true, value: 3 });
    expect(calls).toEqual([
      { method: "from", args: ["news_items"] },
      { method: "delete", args: [{ count: "exact" }] },
      { method: "lt", args: ["published_at", CUTOFF] },
    ]);
    expect(await deleteOldHeadlines(fakeClient({ error: null }).client, NOW)).toEqual({
      ok: true,
      value: 0,
    });
    expect(await deleteOldHeadlines(fakeClient({ error: { code: "x" } }).client, NOW)).toEqual({
      ok: false,
      reason: "x",
    });
  });

  it("F5-7: reads one company's last 30 days, newest first, at most 10", async () => {
    const { client, calls } = fakeClient({
      data: [
        {
          url: "https://a.example/1",
          title: "Apple unveils a chip",
          domain: "a.example",
          published_at: "2026-12-12T12:00:00+00:00",
        },
        { url: "https://a.example/2", title: "bad date", domain: "a.example", published_at: "soon" },
      ],
      error: null,
    });
    expect(await listRecentHeadlines(client, "0000320193", NOW)).toEqual({
      ok: true,
      value: [
        {
          url: "https://a.example/1",
          title: "Apple unveils a chip",
          domain: "a.example",
          publishedAt: new Date("2026-12-12T12:00:00Z"),
        },
      ],
    });
    expect(calls).toEqual([
      { method: "from", args: ["news_items"] },
      { method: "select", args: ["url, title, domain, published_at"] },
      { method: "eq", args: ["cik", "0000320193"] },
      { method: "gte", args: ["published_at", CUTOFF] },
      { method: "lte", args: ["published_at", "2026-12-13T09:00:00.000Z"] },
      { method: "order", args: ["published_at", { ascending: false }] },
      { method: "limit", args: [10] },
    ]);
  });

  it("F5-7: read errors and bad rows are failures, not throws", async () => {
    expect(
      await listRecentHeadlines(fakeClient({ error: { code: "PGRST205" } }).client, "0000320193", NOW),
    ).toEqual({ ok: false, reason: "PGRST205" });
    expect(
      await listRecentHeadlines(
        fakeClient({ data: [{ url: 1 }], error: null }).client,
        "0000320193",
        NOW,
      ),
    ).toEqual({ ok: false, reason: "invalid_rows" });
  });
});
