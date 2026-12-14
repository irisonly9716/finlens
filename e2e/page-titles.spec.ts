import { expect, test } from "@playwright/test";

// Issue #32 — WCAG 2.4.2 (Page Titled): each page's title says what the page is about.
// JavaScript is off, so a passing toHaveTitle shows the title is in the first response
// (PRD §6: pages work without JavaScript). The title text is built from the same cached
// SEC lookups the page uses; the company's name is the SEC's spelling ("Apple Inc.").

test.use({ javaScriptEnabled: false });

// The first visit fetches the SEC ticker file and companyfacts through the server.
const LOAD_TIMEOUT = 30_000;

test.describe("#32: page titles without JavaScript", () => {
  test("#32: a company page is titled with the company and its ticker", async ({ page }) => {
    await page.goto("/company/AAPL");
    await expect(page).toHaveTitle("Apple Inc. (AAPL) · FinLens", { timeout: LOAD_TIMEOUT });
  });

  test("#32: a source page is titled with the metric, period and company", async ({ page }) => {
    await page.goto("/company/AAPL/FY2025/gross_margin");
    await expect(page).toHaveTitle("Gross margin, FY2025 · Apple Inc. (AAPL) · FinLens", {
      timeout: LOAD_TIMEOUT,
    });
  });

  test("#32: a derived Q4 source page is titled with its quarter", async ({ page }) => {
    // Apple files no Q4 10-Q, so FY2025 Q4 revenue is derived (F2-2).
    await page.goto("/company/AAPL/FY2025Q4/revenue");
    await expect(page).toHaveTitle("Revenue, Q4 FY2025 · Apple Inc. (AAPL) · FinLens", {
      timeout: LOAD_TIMEOUT,
    });
  });

  test("#32: a missing source page keeps its not-found title", async ({ page }) => {
    await page.goto("/company/AAPL/FY1990/revenue");
    await expect(page).toHaveTitle("Source page not found · FinLens", { timeout: LOAD_TIMEOUT });
  });

  test("#32: an unknown ticker keeps its own title", async ({ page }) => {
    await page.goto("/company/ZZZQQQ");
    await expect(page).toHaveTitle("Unknown ticker · FinLens", { timeout: LOAD_TIMEOUT });
  });

  test("#32: home and search keep their titles", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("FinLens");
    await page.goto("/search?q=apple");
    await expect(page).toHaveTitle("Search · FinLens", { timeout: LOAD_TIMEOUT });
  });
});
