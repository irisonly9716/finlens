import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { WatchlistBaseline } from "@/lib/domain/watchlist-flags";
import { addToWatchlist, listWatchlistRows, markSeen, WATCHLIST_LIMIT } from "./watchlist";

// F6-2 (#16): the baseline columns of `watchlists`. A fake PostgREST query builder
// records every call and resolves to `result` (as in watchlist.test.ts).
interface Call {
  method: string;
  args: unknown[];
}

function fakeClient(result: { data?: unknown; error: { code?: string } | null }): {
  client: SupabaseClient;
  calls: Call[];
} {
  const calls: Call[] = [];
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "insert", "update", "eq", "order"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push({ method, args });
      return builder;
    };
  }
  builder.then = (resolve: (value: unknown) => unknown) =>
    Promise.resolve({ data: result.data ?? null, error: result.error }).then(resolve);
  const client = {
    from: (table: string) => {
      calls.push({ method: "from", args: [table] });
      return builder;
    },
  } as unknown as SupabaseClient;
  return { client, calls };
}

const AAPL = "0000320193";
const MARGINS = { period: "Q4 FY2026", gross_margin: 0.47, operating_margin: 0.32, net_margin: null };
const BASELINE: WatchlistBaseline = { seenAt: "2026-11-09T21:30:40.000Z", seenMargins: MARGINS };

describe("F6-2 watchlist baselines (#16)", () => {
  it("F6-1: a watchlist holds at most 20 companies", () => {
    expect(WATCHLIST_LIMIT).toBe(20);
  });

  it("F6-2: lists rows with their baselines, newest first, filtered by user_id", async () => {
    const { client, calls } = fakeClient({
      data: [
        { cik: AAPL, seen_at: "2026-11-09T21:30:40+00:00", seen_margins: MARGINS },
        { cik: "0000789019", seen_at: "2026-12-13T23:00:00+00:00", seen_margins: null },
      ],
      error: null,
    });
    expect(await listWatchlistRows(client, "user-a")).toEqual({
      ok: true,
      value: [
        { cik: AAPL, seenAt: "2026-11-09T21:30:40+00:00", seenMargins: MARGINS },
        { cik: "0000789019", seenAt: "2026-12-13T23:00:00+00:00", seenMargins: null },
      ],
    });
    expect(calls).toContainEqual({ method: "select", args: ["cik, seen_at, seen_margins"] });
    expect(calls).toContainEqual({ method: "eq", args: ["user_id", "user-a"] });
    expect(calls).toContainEqual({ method: "order", args: ["created_at", { ascending: false }] });
  });

  it("F6-2: a malformed seen_margins reads as no baseline; a bad CIK rejects the rows", async () => {
    const odd = fakeClient({
      data: [{ cik: AAPL, seen_at: "2026-11-09T21:30:40+00:00", seen_margins: { period: 1 } }],
      error: null,
    });
    const result = await listWatchlistRows(odd.client, "user-a");
    expect(result.ok && result.value[0].seenMargins).toBeNull();
    const bad = fakeClient({ data: [{ cik: "1", seen_at: "x", seen_margins: null }], error: null });
    expect(await listWatchlistRows(bad.client, "user-a")).toEqual({ ok: false, reason: "invalid_rows" });
  });

  it("F6-2: passes a database error through as a reason code", async () => {
    const { client } = fakeClient({ error: { code: "42703" } });
    expect(await listWatchlistRows(client, "user-a")).toEqual({ ok: false, reason: "42703" });
  });

  it("F6-2: adding a company with a baseline inserts seen_at and seen_margins", async () => {
    const { client, calls } = fakeClient({ error: null });
    expect(await addToWatchlist(client, "user-a", AAPL, BASELINE)).toEqual({ ok: true, value: null });
    expect(calls).toContainEqual({
      method: "insert",
      args: [{ user_id: "user-a", cik: AAPL, seen_at: BASELINE.seenAt, seen_margins: MARGINS }],
    });
  });

  it("F6-2: Mark as seen updates only seen_at and seen_margins of the user's row", async () => {
    const { client, calls } = fakeClient({ error: null });
    expect(await markSeen(client, "user-a", AAPL, BASELINE)).toEqual({ ok: true, value: null });
    expect(calls).toContainEqual({
      method: "update",
      args: [{ seen_at: BASELINE.seenAt, seen_margins: MARGINS }],
    });
    expect(calls).toContainEqual({ method: "eq", args: ["user_id", "user-a"] });
    expect(calls).toContainEqual({ method: "eq", args: ["cik", AAPL] });
  });

  it("F6-2: an update rejected by the database is a failure", async () => {
    const { client } = fakeClient({ error: { code: "42501" } });
    expect(await markSeen(client, "user-a", AAPL, BASELINE)).toEqual({ ok: false, reason: "42501" });
  });
});
