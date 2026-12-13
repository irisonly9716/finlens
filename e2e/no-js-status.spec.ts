import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

// Issue #33 — status codes and redirects without JavaScript. With Cache Components a
// production build sends the prerendered shell first, which fixes the status at 200,
// so redirects happen before rendering (src/proxy.ts, the /go route handler) and the
// rest renders in place. Run against a production build: npm run test:e2e:prod.
// Each case has a request-level check (no redirect following: status and Location)
// and a page-level check with JavaScript off (final URL and content).

const LOAD_TIMEOUT = 30_000;

/** Status and Location (path + query) of one request, without following redirects. */
async function statusOf(
  request: APIRequestContext,
  path: string,
): Promise<{ status: number; location: string | null }> {
  const response = await request.get(path, { maxRedirects: 0 });
  const location = response.headers()["location"];
  if (location === undefined) return { status: response.status(), location: null };
  const url = new URL(location, "http://placeholder");
  return { status: response.status(), location: url.pathname + url.search };
}

async function expectCompanyPage(page: Page, ticker: string): Promise<void> {
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toContainText(`(${ticker})`, { timeout: LOAD_TIMEOUT });
  await expect(page.getByRole("table", { name: /Fiscal years/ })).toBeVisible();
}

test.describe("#33: ticker case is redirected before rendering (F1-1)", () => {
  for (const [path, location] of [
    ["/company/aapl", "/company/AAPL"],
    ["/company/brk.b", "/company/BRK-B"],
    ["/company/aapl/FY2025/net_margin", "/company/AAPL/FY2025/net_margin"],
  ] as const) {
    test(`F1-1: ${path} is a 307 to ${location}`, async ({ request }) => {
      expect(await statusOf(request, path)).toEqual({ status: 307, location });
    });
  }

  test("F1-1: /company/BRKB is a 200 with a canonical link to /company/BRK-B", async ({
    request,
  }) => {
    const response = await request.get("/company/BRKB", { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain('<link rel="canonical" href="/company/BRK-B"/>');
  });

  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    test("F1-1: /company/aapl lands on the AAPL page", async ({ page }) => {
      await page.goto("/company/aapl");
      await expect(page).toHaveURL(/\/company\/AAPL$/);
      await expectCompanyPage(page, "AAPL");
    });

    test("F1-1: /company/brk.b lands on the BRK-B page", async ({ page }) => {
      await page.goto("/company/brk.b");
      await expect(page).toHaveURL(/\/company\/BRK-B$/);
      await expectCompanyPage(page, "BRK-B");
    });

    test("F1-1: /company/BRKB shows the BRK-B page in place", async ({ page }) => {
      await page.goto("/company/BRKB");
      await expect(page).toHaveURL(/\/company\/BRKB$/);
      await expectCompanyPage(page, "BRK-B");
    });

    test("F1-1: /company/aapl/FY2025/net_margin lands on the AAPL source page", async ({ page }) => {
      await page.goto("/company/aapl/FY2025/net_margin");
      await expect(page).toHaveURL(/\/company\/AAPL\/FY2025\/net_margin$/);
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Net margin, FY2025", {
        timeout: LOAD_TIMEOUT,
      });
    });
  });
});
