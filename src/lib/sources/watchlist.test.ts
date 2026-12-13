import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { addToWatchlist, isOnWatchlist, listWatchlist, removeFromWatchlist } from "./watchlist";

// A fake PostgREST query builder: records every call and resolves to `result`.
interface Call {
  method: string;
  args: unknown[];
}

function fakeClient(result: { data?: unknown; error: { code?: string; message?: string } | null }): {
  client: SupabaseClient;
  calls: Call[];
} {
  const calls: Call[] = [];
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "insert", "delete", "eq", "order", "limit"]) {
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
const MSFT = "0000789019";

describe("F6-1 watchlist adapter (#16)", () => {
  it("F6-1: lists the user's CIKs newest first, filtered by user_id", async () => {
    const { client, calls } = fakeClient({
      data: [
        { cik: MSFT, created_at: "2026-12-13T10:00:00Z" },
        { cik: AAPL, created_at: "2026-12-12T10:00:00Z" },
      ],
      error: null,
    });
    expect(await listWatchlist(client, "user-a")).toEqual({ ok: true, value: [MSFT, AAPL] });
    expect(calls).toContainEqual({ method: "from", args: ["watchlists"] });
    expect(calls).toContainEqual({ method: "eq", args: ["user_id", "user-a"] });
    expect(calls).toContainEqual({ method: "order", args: ["created_at", { ascending: false }] });
  });

  it("F6-1: rejects rows that don't match the schema", async () => {
    const { client } = fakeClient({ data: [{ cik: "123", created_at: "x" }], error: null });
    expect(await listWatchlist(client, "user-a")).toEqual({ ok: false, reason: "invalid_rows" });
  });

  it("F6-1: passes a database error through as a reason code", async () => {
    const { client } = fakeClient({ error: { code: "42501", message: "permission denied" } });
    expect(await listWatchlist(client, "user-a")).toEqual({ ok: false, reason: "42501" });
  });

  it("F6-1: isOnWatchlist is true only when a row comes back", async () => {
    const found = fakeClient({ data: [{ cik: AAPL, created_at: "2026-12-13T10:00:00Z" }], error: null });
    expect(await isOnWatchlist(found.client, "user-a", AAPL)).toEqual({ ok: true, value: true });
    expect(found.calls).toContainEqual({ method: "eq", args: ["cik", AAPL] });
    const none = fakeClient({ data: [], error: null });
    expect(await isOnWatchlist(none.client, "user-a", AAPL)).toEqual({ ok: true, value: false });
  });

  it("F6-1: adds a row with the user's id and the CIK", async () => {
    const { client, calls } = fakeClient({ error: null });
    expect(await addToWatchlist(client, "user-a", AAPL)).toEqual({ ok: true, value: null });
    expect(calls).toContainEqual({ method: "insert", args: [{ user_id: "user-a", cik: AAPL }] });
  });

  it("F6-1: adding a company that is already listed (23505) counts as success", async () => {
    const { client } = fakeClient({ error: { code: "23505", message: "duplicate key" } });
    expect(await addToWatchlist(client, "user-a", AAPL)).toEqual({ ok: true, value: null });
  });

  it("F6-1: an RLS rejection on insert is a failure", async () => {
    const { client } = fakeClient({ error: { code: "42501", message: "row-level security" } });
    expect(await addToWatchlist(client, "user-a", AAPL)).toEqual({ ok: false, reason: "42501" });
  });

  it("F6-1: removes by user_id and CIK", async () => {
    const { client, calls } = fakeClient({ error: null });
    expect(await removeFromWatchlist(client, "user-a", AAPL)).toEqual({ ok: true, value: null });
    expect(calls).toContainEqual({ method: "delete", args: [] });
    expect(calls).toContainEqual({ method: "eq", args: ["user_id", "user-a"] });
    expect(calls).toContainEqual({ method: "eq", args: ["cik", AAPL] });
  });

  it("F6-1: a delete error is a failure; a missing error code is 'unknown'", async () => {
    const { client } = fakeClient({ error: { message: "network" } });
    expect(await removeFromWatchlist(client, "user-a", AAPL)).toEqual({
      ok: false,
      reason: "unknown",
    });
  });
});
