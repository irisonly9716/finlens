import { expect, test, type Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  LOAD_TIMEOUT,
  SKIP_SUPABASE,
  SKIP_USER_A,
  clearWatchlist,
  expectCompanyHeading,
  fillCredentials,
  redirectOf,
  signInThroughForm,
  signedInClient,
  submit,
  supabaseReady,
  userA,
  userAReady,
  visibleCiks,
} from "./supabase-helpers";

// Issue #16 F6-1: add and remove companies from the company page and /watchlist, with
// Server Action forms that work without JavaScript (npm run test:e2e:prod). User A's
// rows are cleared through the API before each test; this spec only uses AAPL.

const AAPL = "0000320193";

let api: { client: SupabaseClient; userId: string } | null = null;

test.beforeEach(async () => {
  if (!userAReady) return;
  api ??= await signedInClient(userA);
  await clearWatchlist(api.client, api.userId);
});

/** Insert AAPL for user A through the API (user_id comes from the column default). */
async function seedAapl(): Promise<void> {
  const { error } = await (api as NonNullable<typeof api>).client
    .from("watchlists")
    .insert({ cik: AAPL });
  expect(error).toBeNull();
}

async function aRows(): Promise<string[]> {
  return visibleCiks((api as NonNullable<typeof api>).client);
}

async function openAapl(page: Page): Promise<void> {
  await page.goto("/company/AAPL");
  await expectCompanyHeading(page, "AAPL");
}

test.describe("#16 F6-1: watchlist without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("F6-1: signed out, the company page links to sign-in and back", async ({ page }) => {
    test.skip(!supabaseReady, SKIP_SUPABASE);
    test.skip(!userAReady, SKIP_USER_A);
    await openAapl(page);
    const link = page.getByRole("link", { name: "Sign in to add AAPL to your watchlist" });
    await expect(link).toHaveAttribute("href", "/sign-in?next=%2Fcompany%2FAAPL");
    await link.click();
    await fillCredentials(page, userA);
    const response = await submit(page, "Sign in");
    expect(redirectOf(response)).toEqual({ status: 303, location: "/company/AAPL" });
    await expectCompanyHeading(page, "AAPL");
    await expect(page.getByRole("button", { name: /^Add to watchlist/ })).toBeVisible();
  });

  test("F6-1: Add is a 303 back to the company page, and /watchlist lists it", async ({ page }) => {
    test.skip(!userAReady, SKIP_USER_A);
    await signInThroughForm(page, userA);
    await openAapl(page);
    const response = await submit(page, /^Add to watchlist/);
    expect(redirectOf(response)).toEqual({ status: 303, location: "/company/AAPL" });
    await expect(page.getByText("In your watchlist")).toBeVisible({ timeout: LOAD_TIMEOUT });
    expect(await aRows()).toEqual([AAPL]);

    await page.goto("/watchlist");
    const table = page.getByRole("table", { name: "Companies in your watchlist" });
    await expect(table.getByRole("link", { name: "Apple Inc." })).toHaveAttribute(
      "href",
      "/company/AAPL",
    );
    await expect(table.getByRole("cell", { name: AAPL })).toBeVisible();
  });

  test("F6-1: Remove on /watchlist is a 303 back, and the row is gone", async ({ page }) => {
    test.skip(!userAReady, SKIP_USER_A);
    await seedAapl();
    await signInThroughForm(page, userA);
    const response = await submit(page, "Remove AAPL from your watchlist");
    expect(redirectOf(response)).toEqual({ status: 303, location: "/watchlist" });
    await expect(page.getByText("Your watchlist is empty.")).toBeVisible();
    expect(await aRows()).toEqual([]);
  });

  test("F6-1: Remove on the company page is a 303 back, and Add returns", async ({ page }) => {
    test.skip(!userAReady, SKIP_USER_A);
    await seedAapl();
    await signInThroughForm(page, userA);
    await openAapl(page);
    await expect(page.getByText("In your watchlist")).toBeVisible();
    const response = await submit(page, "Remove AAPL from your watchlist");
    expect(redirectOf(response)).toEqual({ status: 303, location: "/company/AAPL" });
    await expect(page.getByRole("button", { name: /^Add to watchlist/ })).toBeVisible({
      timeout: LOAD_TIMEOUT,
    });
    expect(await aRows()).toEqual([]);
  });
});

test.describe("#16 F6-1: watchlist with JavaScript", () => {
  test("F6-1: a tampered CIK is rejected and nothing is inserted", async ({ page }) => {
    test.skip(!userAReady, SKIP_USER_A);
    await signInThroughForm(page, userA);
    // Malformed (not 10 digits), then well-formed but not in the SEC ticker index.
    for (const cik of ["123", "0000000000"]) {
      await openAapl(page);
      await page.locator('input[name="cik"]').evaluate((input, value) => {
        (input as HTMLInputElement).value = value;
      }, cik);
      await page.getByRole("button", { name: /^Add to watchlist/ }).click();
      await expect(page).toHaveURL(/\/company\/AAPL$/);
      await expect(page.getByRole("button", { name: /^Add to watchlist/ })).toBeVisible({
        timeout: LOAD_TIMEOUT,
      });
      expect(await aRows(), cik).toEqual([]);
    }
  });

  test("F6-1: add and remove navigate on the client", async ({ page }) => {
    test.skip(!userAReady, SKIP_USER_A);
    await signInThroughForm(page, userA);
    await openAapl(page);
    await page.getByRole("button", { name: /^Add to watchlist/ }).click();
    await expect(page.getByText("In your watchlist")).toBeVisible({ timeout: LOAD_TIMEOUT });
    expect(await aRows()).toEqual([AAPL]);
    await page.getByRole("button", { name: "Remove AAPL from your watchlist" }).click();
    await expect(page.getByRole("button", { name: /^Add to watchlist/ })).toBeVisible({
      timeout: LOAD_TIMEOUT,
    });
    expect(await aRows()).toEqual([]);
  });
});
