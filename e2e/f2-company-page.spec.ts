import { expect, test, type Locator, type Page } from "@playwright/test";

// Issue #14 — F2: the company page shows key metrics by fiscal year and quarter.
// Live SEC data changes with every filing, so these tests check structure and formats,
// not exact values (exact values are unit-tested against saved fixtures).

// The first visit fetches the SEC ticker file and companyfacts through the dev server.
const LOAD_TIMEOUT = 30_000;
const SEARCH_LABEL = "Ticker or company name";
const UNITS_NOTE = "USD millions ($M); margins in %; debt-to-equity as a ratio (×)";
const AMOUNT = /^−?\d{1,3}(,\d{3})*(\.\d+)?/;

function yearsTable(page: Page): Locator {
  return page.getByRole("table", { name: /Fiscal years/ });
}

function quartersTable(page: Page): Locator {
  return page.getByRole("table", { name: /Quarters/ });
}

/** The data cells of the row whose header starts with `label`. */
function rowCells(table: Locator, label: string): Locator {
  return table
    .getByRole("row")
    .filter({ has: table.page().getByRole("rowheader", { name: new RegExp(`^${label}`) }) })
    .getByRole("cell");
}

async function expectBothTables(page: Page): Promise<void> {
  const years = yearsTable(page);
  await expect(years).toBeVisible({ timeout: LOAD_TIMEOUT });
  await expect(years.locator("caption")).toContainText(UNITS_NOTE);
  const yearHeaders = years.getByRole("columnheader");
  await expect(yearHeaders).toHaveCount(6); // "Metric" + 5 fiscal years
  for (const text of (await yearHeaders.allTextContents()).slice(1)) {
    expect(text).toMatch(/^FY\d{4}/);
  }
  const revenue = rowCells(years, "Revenue");
  await expect(revenue).toHaveCount(5);
  for (const text of await revenue.allTextContents()) expect(text).toMatch(AMOUNT);
  await expect(rowCells(years, "Gross margin").first()).toHaveText(/^\d{1,2}\.\d%$/);

  const quarters = quartersTable(page);
  await expect(quarters).toBeVisible();
  await expect(quarters.locator("caption")).toContainText(UNITS_NOTE);
  const quarterHeaders = quarters.getByRole("columnheader");
  await expect(quarterHeaders).toHaveCount(5); // "Metric" + 4 quarters
  for (const text of (await quarterHeaders.allTextContents()).slice(1)) {
    expect(text).toMatch(/^Q[1-4] FY\d{4}/);
  }
  for (const text of await rowCells(quarters, "Revenue").allTextContents()) {
    expect(text).toMatch(AMOUNT);
  }
}

test.describe("F2: Company page key metrics", () => {
  test("F2: search \"AAPL\" → the company page shows both metrics tables with values", async ({
    page,
  }) => {
    await page.goto("/");
    const field = page.getByLabel(SEARCH_LABEL);
    await field.fill("AAPL");
    await field.press("Enter");

    await expect(page).toHaveURL(/\/company\/AAPL$/, { timeout: LOAD_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Apple Inc.");
    await expectBothTables(page);
  });

  test("F2-2: Apple's unreported Q4 is shown as derived", async ({ page }) => {
    await page.goto("/company/AAPL");
    // Apple files no Q4 10-Q, so four consecutive quarters always include a derived Q4.
    const revenue = rowCells(quartersTable(page), "Revenue");
    await expect(revenue.filter({ hasText: "derived" })).toHaveCount(1, { timeout: LOAD_TIMEOUT });
  });

  test("F2-4: a missing value shows — with its reason, never 0 (JPMorgan gross profit)", async ({
    page,
  }) => {
    await page.goto("/company/JPM");
    const grossProfit = rowCells(yearsTable(page), "Gross profit");
    await expect(grossProfit).toHaveCount(5, { timeout: LOAD_TIMEOUT });
    for (const text of await grossProfit.allTextContents()) expect(text).toBe("—no data");
    await expect(rowCells(yearsTable(page), "Gross margin").first()).toHaveText(
      "—missing gross profit",
    );
  });
});

test.describe("PRD §6: company page on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("PRD §6: only the tables scroll sideways, not the page", async ({ page }) => {
    await page.goto("/company/AAPL");
    await expect(yearsTable(page)).toBeVisible({ timeout: LOAD_TIMEOUT });

    const pageOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(pageOverflow).toBeLessThanOrEqual(0);

    const container = page.getByRole("region", { name: /Fiscal years/ });
    const [scrollWidth, clientWidth] = await container.evaluate((el) => [
      el.scrollWidth,
      el.clientWidth,
    ]);
    expect(scrollWidth).toBeGreaterThan(clientWidth);
  });
});

test.describe("PRD §6: company page without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("PRD §6: the company page shows both tables without JavaScript", async ({ page }) => {
    await page.goto("/company/AAPL");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Apple Inc.");
    await expect(page.getByText("Loading company…")).toHaveCount(0);
    await expectBothTables(page);
  });

  test("PRD §6: search \"AAPL\" and a lowercase URL reach the company page without JavaScript", async ({
    page,
  }) => {
    await page.goto("/");
    const field = page.getByLabel(SEARCH_LABEL);
    await field.fill("AAPL");
    await field.press("Enter");
    await expect(page).toHaveURL(/\/company\/AAPL$/, { timeout: LOAD_TIMEOUT });
    await expect(yearsTable(page)).toBeVisible();

    await page.goto("/company/aapl");
    await expect(page).toHaveURL(/\/company\/AAPL$/, { timeout: LOAD_TIMEOUT });
    await expect(yearsTable(page)).toBeVisible();
  });
});
