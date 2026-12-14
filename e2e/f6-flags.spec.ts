import { expect, test, type Locator, type Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  LOAD_TIMEOUT,
  SKIP_USERS,
  SKIP_USER_A,
  clearWatchlist,
  expectCompanyHeading,
  redirectOf,
  signInThroughForm,
  signedInClient,
  submit,
  userA,
  userAReady,
  userB,
  usersReady,
} from "./supabase-helpers";

// Issue #16 F6-2: change flags since the user last marked a row as seen, and the
// 20-company cap (F6-1). The baseline is moved through the API as the owner (RLS allows
// updating only seen_at and seen_margins of one's own rows), then the app is driven
// without JavaScript. User A's rows are cleared before each test.

const AAPL = "0000320193";
const MSFT = "0000789019";
const DAY_MS = 24 * 60 * 60 * 1000;
/** Far enough back that Apple has filed at least one 10-Q or 10-K and some 8-Ks since. */
const LONG_AGO = (): string => new Date(Date.now() - 200 * DAY_MS).toISOString();

interface Session {
  client: SupabaseClient;
  userId: string;
}
let a: Session | null = null;

function owner(): Session {
  if (a === null) throw new Error("test user A not signed in");
  return a;
}

test.beforeEach(async () => {
  if (!userAReady) return;
  a ??= await signedInClient(userA);
  await clearWatchlist(a.client, a.userId);
});

test.afterAll(async () => {
  if (a !== null) await clearWatchlist(a.client, a.userId);
});

/** Insert AAPL for A and move its seen_at back through the API. */
async function seedAaplSeenLongAgo(): Promise<string> {
  const { client } = owner();
  expect((await client.from("watchlists").insert({ cik: AAPL })).error).toBeNull();
  const seenAt = LONG_AGO();
  const moved = await client
    .from("watchlists")
    .update({ seen_at: seenAt }, { count: "exact" })
    .eq("cik", AAPL);
  expect(moved.error).toBeNull();
  expect(moved.count).toBe(1);
  return seenAt;
}

async function aaplRow(): Promise<{ seen_at: string; seen_margins: unknown }> {
  const { data, error } = await owner()
    .client.from("watchlists")
    .select("seen_at, seen_margins")
    .eq("cik", AAPL)
    .single();
  expect(error).toBeNull();
  return data as { seen_at: string; seen_margins: unknown };
}

function aaplChanges(page: Page): Locator {
  return page.getByRole("list", { name: "Changes for AAPL" });
}

test.describe("#16 F6-2: change flags without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("F6-2: filings since seen_at flag; Mark as seen is a 303 back and clears them", async ({
    page,
  }) => {
    test.skip(!userAReady, SKIP_USER_A);
    const before = await seedAaplSeenLongAgo();
    await signInThroughForm(page, userA);
    await expect(page).toHaveURL(/\/watchlist$/);

    const flags = aaplChanges(page).getByRole("link", { name: /^New (10-K|10-Q|8-K)/ });
    await expect(flags.first()).toBeVisible({ timeout: LOAD_TIMEOUT });
    await expect(flags.first()).toHaveAttribute(
      "href",
      /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/320193\//,
    );
    await expect(flags.first()).toHaveText(
      /^New (10-K|10-Q|8-K)(\/A \(amendment\))? filed [A-Z][a-z]{2} \d{1,2}, \d{4}$/,
    );

    const response = await submit(page, "Mark as seen for AAPL");
    expect(redirectOf(response)).toEqual({ status: 303, location: "/watchlist" });
    await expect(page.getByText("No changes since you marked it as seen.")).toBeVisible({
      timeout: LOAD_TIMEOUT,
    });
    await expect(aaplChanges(page)).toHaveCount(0);

    const row = await aaplRow();
    expect(Date.parse(row.seen_at)).toBeGreaterThan(Date.parse(before));
    expect(row.seen_margins).toMatchObject({ period: expect.stringMatching(/^Q[1-4] FY\d{4}$/) });
  });

  test("F6-2: Mark all as seen clears every row's flags", async ({ page }) => {
    test.skip(!userAReady, SKIP_USER_A);
    await seedAaplSeenLongAgo();
    await signInThroughForm(page, userA);
    await expect(aaplChanges(page)).toBeVisible({ timeout: LOAD_TIMEOUT });

    const response = await submit(page, "Mark all as seen");
    expect(redirectOf(response)).toEqual({ status: 303, location: "/watchlist" });
    await expect(page.getByText("No changes since you marked it as seen.")).toBeVisible({
      timeout: LOAD_TIMEOUT,
    });
    await expect(aaplChanges(page)).toHaveCount(0);
  });

  test("F6-2: adding a company sets its first baseline, so it starts with no flags", async ({
    page,
  }) => {
    test.skip(!userAReady, SKIP_USER_A);
    await signInThroughForm(page, userA);
    await page.goto("/company/AAPL");
    await expectCompanyHeading(page, "AAPL");
    await submit(page, /^Add to watchlist/);
    await expect(page.getByText("In your watchlist")).toBeVisible({ timeout: LOAD_TIMEOUT });

    const row = await aaplRow();
    expect(row.seen_margins).toMatchObject({ period: expect.stringMatching(/^Q[1-4] FY\d{4}$/) });
    await page.goto("/watchlist");
    await expect(page.getByText("No changes since you marked it as seen.")).toBeVisible({
      timeout: LOAD_TIMEOUT,
    });
  });

  test("F6-1: with 20 companies listed, the company page says the list is full", async ({ page }) => {
    test.skip(!userAReady, SKIP_USER_A);
    // 20 well-formed CIKs; the database checks only the format. The company page never
    // loads them (only /watchlist would), so no SEC requests are made for them.
    const rows = Array.from({ length: 20 }, (_, i) => ({ cik: String(i + 1).padStart(10, "0") }));
    expect((await owner().client.from("watchlists").insert(rows)).error).toBeNull();

    await signInThroughForm(page, userA, "/sign-in?next=%2Fcompany%2FAAPL");
    await expectCompanyHeading(page, "AAPL");
    await expect(
      page.getByText("Your watchlist is full (20 companies). Remove one to add AAPL."),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^Add to watchlist/ })).toHaveCount(0);
  });
});

test.describe("#16 F6-2 privacy: baselines through the API", () => {
  test("F6-2: A can update only seen_at and seen_margins of A's own row", async () => {
    test.skip(!userAReady, SKIP_USER_A);
    const { client } = owner();
    expect((await client.from("watchlists").insert({ cik: MSFT })).error).toBeNull();
    const seen = await client
      .from("watchlists")
      .update({ seen_at: LONG_AGO(), seen_margins: null }, { count: "exact" })
      .eq("cik", MSFT);
    expect(seen.error).toBeNull();
    expect(seen.count).toBe(1);
    const cik = await client
      .from("watchlists")
      .update({ cik: AAPL, seen_at: LONG_AGO() })
      .eq("cik", MSFT);
    expect(cik.error?.code).toBe("42501"); // no update grant on cik
  });

  test("F6-2: B can't update A's seen_at", async () => {
    test.skip(!usersReady, SKIP_USERS);
    const { client, userId } = owner();
    expect((await client.from("watchlists").insert({ cik: MSFT })).error).toBeNull();
    const before = await client.from("watchlists").select("seen_at").eq("cik", MSFT).single();
    expect(before.error).toBeNull();

    const b = await signedInClient(userB);
    await clearWatchlist(b.client, b.userId); // so B has no MSFT row of its own
    const byUser = await b.client
      .from("watchlists")
      .update({ seen_at: LONG_AGO() }, { count: "exact" })
      .eq("user_id", userId);
    expect(byUser.error).toBeNull();
    expect(byUser.count).toBe(0);
    const byCik = await b.client
      .from("watchlists")
      .update({ seen_at: LONG_AGO() }, { count: "exact" })
      .eq("cik", MSFT);
    expect(byCik.error).toBeNull();
    expect(byCik.count).toBe(0);

    const after = await client.from("watchlists").select("seen_at").eq("cik", MSFT).single();
    expect(after.data).toEqual(before.data);
  });
});
