import { expect, test, type Page } from "@playwright/test";

// Issue #4 — F1: Find a company. Expected values were taken from a manual Playwright MCP
// check of the running app on 2026-12-06, not from memory.

// The first search loads the SEC ticker file through the dev server, and the
// "Searching…" fallback can stay up for a few seconds.
const SEARCH_TIMEOUT = 20_000;
const SEARCH_LABEL = "Ticker or company name";

async function searchFromHome(page: Page, query: string): Promise<void> {
  await page.goto("/");
  const field = page.getByLabel(SEARCH_LABEL);
  await field.fill(query);
  await field.press("Enter");
}

async function expectApplePage(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/company\/AAPL$/, { timeout: SEARCH_TIMEOUT });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Apple Inc.");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("(AAPL)");
  await expect(page.getByText("CIK 0000320193")).toBeVisible();
}

test.describe("F1: Find a company", () => {
  for (const query of ["aapl", "AAPL"]) {
    test(`F1-1: ticker search is case-insensitive ("${query}" lands on Apple with its SEC CIK)`, async ({
      page,
    }) => {
      await searchFromHome(page, query);
      await expectApplePage(page);
    });
  }

  test("F1-2: a company-name prefix returns at most 10 prefix matches", async ({ page }) => {
    await searchFromHome(page, "micro");

    await expect(page.getByRole("heading", { name: /^\d+ match(es)? for “micro”$/ })).toBeVisible({
      timeout: SEARCH_TIMEOUT,
    });
    const results = page.getByRole("list", { name: "Search results" }).getByRole("link");
    const count = await results.count();
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(10);

    // Each result link shows ticker, name and CIK; the name is its second part.
    const names = await results.evaluateAll((links) =>
      links.map((link) => link.children[1]?.textContent ?? ""),
    );
    expect(names).toHaveLength(count);
    for (const name of names) {
      expect(name.toLowerCase(), `"${name}" should start with "micro"`).toMatch(/^micro/);
    }
  });

  test("F1-3: an unknown ticker one edit from real ones suggests them", async ({ page }) => {
    await page.goto("/search?q=MSFX");

    await expect(page.getByRole("heading", { name: "No company matches “MSFX”" })).toBeVisible({
      timeout: SEARCH_TIMEOUT,
    });
    await expect(page.getByText("Did you mean:")).toBeVisible();
    const suggestions = page.getByRole("list", { name: "Suggestions" });
    await expect(suggestions.getByRole("link", { name: /MSFT/ })).toHaveAttribute(
      "href",
      "/company/MSFT",
    );
  });

  test("F1-3: an unknown ticker with no near match shows an empty state, not an error", async ({
    page,
  }) => {
    const response = await page.goto("/search?q=ZZZZQ");
    expect(response?.status()).toBe(200);

    await expect(page.getByRole("heading", { name: "No company matches “ZZZZQ”" })).toBeVisible({
      timeout: SEARCH_TIMEOUT,
    });
    await expect(
      page.getByText("Check the spelling, or try a ticker like AAPL or the start of a company name."),
    ).toBeVisible();
  });
});

test.describe("PRD §6: accessible search", () => {
  test("PRD §6: search is reachable and submittable with the keyboard only", async ({ page }) => {
    await page.goto("/");

    // #16 added a site header, so focus goes FinLens → Watchlist → search field.
    const nav = page.getByRole("navigation", { name: "Site" });
    await page.keyboard.press("Tab");
    await expect(nav.getByRole("link", { name: "FinLens" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(nav.getByRole("link", { name: "Watchlist" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByLabel(SEARCH_LABEL)).toBeFocused();
    await page.keyboard.type("aapl");
    await page.keyboard.press("Enter");

    await expectApplePage(page);
  });

  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    test("PRD §6: search works without JavaScript", async ({ page }) => {
      await searchFromHome(page, "micro");

      await expect(page).toHaveURL(/\/search\?q=micro$/, { timeout: SEARCH_TIMEOUT });
      const results = page.getByRole("list", { name: "Search results" }).getByRole("link");
      await expect(results.first()).toBeVisible({ timeout: SEARCH_TIMEOUT });
      await expect(results.filter({ hasText: "MICROSOFT CORP" })).toHaveAttribute(
        "href",
        "/company/MSFT",
      );
    });
  });
});
