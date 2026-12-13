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

test.describe("#33: search redirects through the /go route handler (F1-1)", () => {
  for (const [path, location] of [
    ["/go?q=AAPL", "/company/AAPL"],
    ["/go?q=aapl", "/company/AAPL"],
    ["/go?q=apple", "/search?q=apple"],
    ["/go?q=", "/search"],
  ] as const) {
    test(`F1-1: ${path} is a 307 to ${location}`, async ({ request }) => {
      expect(await statusOf(request, path)).toEqual({ status: 307, location });
    });
  }

  test("F1-1: /search?q=AAPL is a 200 that lists the exact match", async ({ request }) => {
    expect(await statusOf(request, "/search?q=AAPL")).toEqual({ status: 200, location: null });
  });

  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    test("F1-1: the home form sends \"AAPL\" through /go to the company page", async ({ page }) => {
      await page.goto("/");
      await expect(page.getByRole("search")).toHaveAttribute("action", "/go");
      const field = page.getByLabel("Ticker or company name");
      await field.fill("AAPL");
      await field.press("Enter");
      await expect(page).toHaveURL(/\/company\/AAPL$/, { timeout: LOAD_TIMEOUT });
      await expectCompanyPage(page, "AAPL");
    });

    test("F1-1: /go?q=apple lands on the name matches", async ({ page }) => {
      await page.goto("/go?q=apple");
      await expect(page).toHaveURL(/\/search\?q=apple$/);
      await expect(
        page.getByRole("list", { name: "Search results" }).getByRole("link", { name: /AAPL/ }),
      ).toHaveAttribute("href", "/company/AAPL", { timeout: LOAD_TIMEOUT });
    });

    test("F1-1: /search?q=AAPL lists AAPL first", async ({ page }) => {
      await page.goto("/search?q=AAPL");
      await expect(page).toHaveURL(/\/search\?q=AAPL$/);
      await expect(page.getByRole("heading", { name: "Ticker match for “AAPL”" })).toBeVisible();
      await expect(
        page.getByRole("list", { name: "Search results" }).getByRole("link").first(),
      ).toHaveAttribute("href", "/company/AAPL");
    });
  });
});

const NOINDEX = '<meta name="robots" content="noindex"/>';

test.describe("#33: an unknown ticker shows the F1-3 empty state in place", () => {
  for (const path of ["/company/ZZZQQQ", "/company/ZZZQQQ/FY2025/revenue"]) {
    test(`F1-3: ${path} is a 200 with the empty state and noindex`, async ({ request }) => {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status()).toBe(200);
      // React separates adjacent text with <!-- --> in server HTML.
      const html = (await response.text()).replaceAll("<!-- -->", "");
      expect(html).toContain("No company matches “ZZZQQQ”");
      expect(html).toContain(NOINDEX);
    });
  }

  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    for (const path of ["/company/ZZZQQQ", "/company/ZZZQQQ/FY2025/revenue"]) {
      test(`F1-3: ${path} shows the empty state with a prefilled search`, async ({ page }) => {
        await page.goto(path);
        await expect(page).toHaveURL(new RegExp(`${path}$`));
        await expect(page.getByRole("heading", { name: "No company matches “ZZZQQQ”" })).toBeVisible({
          timeout: LOAD_TIMEOUT,
        });
        await expect(page.getByLabel("Ticker or company name")).toHaveValue("ZZZQQQ");
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
      });
    }
  });
});

test.describe("#33: a missing source page shows the not-found message with 200 + noindex", () => {
  // PRD §6: the streamed not-found keeps the shell's 200 (loading.md, "Status codes").
  for (const path of ["/company/AAPL/FY1990/revenue", "/company/AAPL/FY2025/bogus"]) {
    test(`F3: ${path} is a 200 with the not-found message and noindex`, async ({ request }) => {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status()).toBe(200);
      const html = await response.text();
      expect(html).toContain("Source page not found");
      expect(html).toContain(NOINDEX);
    });
  }

  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    for (const path of ["/company/AAPL/FY1990/revenue", "/company/AAPL/FY2025/bogus"]) {
      test(`F3: ${path} shows the not-found message`, async ({ page }) => {
        await page.goto(path);
        await expect(page.getByRole("heading", { name: "Source page not found" })).toBeVisible({
          timeout: LOAD_TIMEOUT,
        });
        await expect(page.locator('meta[name="robots"][content="noindex"]').first()).toBeAttached();
      });
    }
  });
});
