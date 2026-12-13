import { expect, test } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  SKIP_USERS,
  anonClient,
  clearWatchlist,
  signInThroughForm,
  signedInClient,
  userA,
  userB,
  usersReady,
  visibleCiks,
} from "./supabase-helpers";

// Issue #16 F6-1: "the list is private (row-level security: users read and write
// only their own rows)". The API tests talk to Supabase directly with the publishable
// key, as each user and as anon, so they prove the database's RLS policies and grants,
// not the app's own user_id filter. Before each test, A's list is exactly [MSFT] and
// B's is exactly [AAPL] (B's own row is the positive control).

const AAPL = "0000320193";
const MSFT = "0000789019";
const INSUFFICIENT_PRIVILEGE = "42501"; // RLS violation or missing grant

interface Session {
  client: SupabaseClient;
  userId: string;
}
let a: Session | null = null;
let b: Session | null = null;

function sessions(): { a: Session; b: Session } {
  if (a === null || b === null) throw new Error("test users not signed in");
  return { a, b };
}

test.beforeEach(async () => {
  test.skip(!usersReady, SKIP_USERS);
  a ??= await signedInClient(userA);
  b ??= await signedInClient(userB);
  await clearWatchlist(a.client, a.userId);
  await clearWatchlist(b.client, b.userId);
  expect((await a.client.from("watchlists").insert({ cik: MSFT })).error).toBeNull();
  expect((await b.client.from("watchlists").insert({ cik: AAPL })).error).toBeNull();
});

test.afterAll(async () => {
  if (a !== null) await clearWatchlist(a.client, a.userId);
  if (b !== null) await clearWatchlist(b.client, b.userId);
});

test.describe("#16 F6-1 privacy: what each user sees in the app", () => {
  test("F6-1: B's /watchlist lists only B's company, and A's only A's", async ({ browser }) => {
    for (const [who, own, other] of [
      [userB, "Apple Inc.", "Microsoft Corp"],
      [userA, "Microsoft Corp", "Apple Inc."],
    ] as const) {
      const context = await browser.newContext({ javaScriptEnabled: false });
      const page = await context.newPage();
      await signInThroughForm(page, who, "/sign-in");
      await expect(page).toHaveURL(/\/watchlist$/);
      const table = page.getByRole("table", { name: "Companies in your watchlist" });
      await expect(table.getByRole("link", { name: own })).toBeVisible();
      await expect(table.getByRole("link", { name: other })).toHaveCount(0);
      await context.close();
    }
  });
});

test.describe("#16 F6-1 privacy: row-level security through the API", () => {
  test("F6-1: B can read only B's rows", async () => {
    const { b } = sessions();
    const { data, error } = await b.client.from("watchlists").select("user_id, cik");
    expect(error).toBeNull();
    expect(data).toEqual([{ user_id: b.userId, cik: AAPL }]);
  });

  test("F6-1: B can't delete A's row; A still sees MSFT", async () => {
    const { a, b } = sessions();
    const byUser = await b.client
      .from("watchlists")
      .delete({ count: "exact" })
      .eq("user_id", a.userId);
    expect(byUser.error).toBeNull();
    expect(byUser.count).toBe(0);

    const byCik = await b.client.from("watchlists").delete({ count: "exact" }).eq("cik", MSFT);
    expect(byCik.error).toBeNull();
    expect(byCik.count).toBe(0);

    expect(await visibleCiks(a.client)).toEqual([MSFT]);
  });

  test("F6-1: B can't insert a row for A", async () => {
    const { a, b } = sessions();
    const { error } = await b.client.from("watchlists").insert({ user_id: a.userId, cik: AAPL });
    expect(error?.code).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await visibleCiks(a.client)).toEqual([MSFT]);
  });

  test("F6-1: nobody can update a row (no update grant)", async () => {
    const { a, b } = sessions();
    const own = await a.client.from("watchlists").update({ cik: AAPL }).eq("cik", MSFT);
    expect(own.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
    const other = await b.client.from("watchlists").update({ user_id: b.userId }).eq("cik", MSFT);
    expect(other.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await visibleCiks(a.client)).toEqual([MSFT]);
  });

  test("F6-1: a signed-out (anon) client is denied, not just shown no rows", async () => {
    const anon = anonClient();
    const read = await anon.from("watchlists").select("cik");
    expect(read.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
    const write = await anon.from("watchlists").insert({ cik: AAPL });
    expect(write.error?.code).toBe(INSUFFICIENT_PRIVILEGE);
  });
});
