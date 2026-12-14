import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";

// Issue #15 — F3: see where each number came from. Live SEC data changes with every
// filing, so these tests check structure and formats, not exact values (exact values are
// unit-tested against saved fixtures).

const LOAD_TIMEOUT = 30_000;
const VALUE_LINK = /, view source$/;

/** sec.gov filing index page of a company (CIK without leading zeros). */
function indexLinkPattern(cik: number): RegExp {
  return new RegExp(
    `^https://www\\.sec\\.gov/Archives/edgar/data/${cik}/\\d{18}/\\d{10}-\\d{2}-\\d{6}-index\\.htm$`,
  );
}

const COMPANIES = [
  { ticker: "AAPL", cik: 320193 },
  { ticker: "JPM", cik: 19617 },
  { ticker: "MSFT", cik: 789019 },
] as const;

function yearsTable(page: Page): Locator {
  return page.getByRole("table", { name: /Fiscal years/ });
}

function quartersTable(page: Page): Locator {
  return page.getByRole("table", { name: /Quarters/ });
}

/** Detail value (dd) for a label (dt) in the first fact block on a source page. */
function detail(page: Page, label: string): Locator {
  return page.locator(`dt:text-is("${label}") + dd`).first();
}

async function openCompany(page: Page, ticker: string): Promise<void> {
  await page.goto(`/company/${ticker}`);
  await expect(yearsTable(page)).toBeVisible({ timeout: LOAD_TIMEOUT });
}

/** All drill-down hrefs on a company page. */
async function sourceHrefs(page: Page): Promise<string[]> {
  return page
    .getByRole("link", { name: VALUE_LINK })
    .evaluateAll((links) => links.map((a) => a.getAttribute("href") ?? ""));
}

async function expectReportedSource(page: Page, cik: number): Promise<void> {
  await expect(detail(page, "Form")).toHaveText(/^(10-K|10-Q|8-K|10-K\/A|10-Q\/A|8-K\/A|10-KT)$/);
  await expect(detail(page, "Fiscal period")).toHaveText(
    /^(FY|Q[1-4] FY|[69]M FY)\d{4} \((\d{4}-\d{2}-\d{2} to |as of )\d{4}-\d{2}-\d{2}\)$/,
  );
  await expect(detail(page, "Filed")).toHaveText(/^\d{4}-\d{2}-\d{2}$/);
  await expect(detail(page, "Concept")).toHaveText(/^us-gaap:[A-Za-z]+/);
  await expect(detail(page, "Accession")).toHaveText(/^\d{10}-\d{2}-\d{6}$/);
  const filing = page.getByRole("link", { name: /^Open filing \d{10}-\d{2}-\d{6} on sec\.gov$/ });
  await expect(filing.first()).toHaveAttribute("href", indexLinkPattern(cik));
}

test.describe("F3: source drill-down", () => {
  for (const { ticker } of COMPANIES.slice(0, 2)) {
    test(`F3: every non-missing value on the company page is a drill-down link (${ticker})`, async ({
      page,
    }) => {
      await openCompany(page, ticker);
      for (const table of [yearsTable(page), quartersTable(page)]) {
        const cells = table.getByRole("cell");
        const texts = await cells.allTextContents();
        const values = texts.filter((t) => !t.startsWith("—")).length;
        expect(values).toBeGreaterThan(0);
        await expect(table.getByRole("link", { name: VALUE_LINK })).toHaveCount(values);
        // Missing cells have no link.
        await expect(cells.filter({ hasText: /^—/ }).getByRole("link")).toHaveCount(0);
      }
    });
  }

  test("F3-1: a reported value opens its filing source, and Back returns to the company page", async ({
    page,
  }) => {
    await openCompany(page, "AAPL");
    await yearsTable(page)
      .getByRole("link", { name: /^Revenue, FY\d{4}: / })
      .first()
      .click();

    await expect(page).toHaveURL(/\/company\/AAPL\/FY\d{4}\/revenue$/, { timeout: LOAD_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Revenue, FY\d{4}$/);
    await expect(detail(page, "Form")).toHaveText("10-K");
    await expectReportedSource(page, 320193);
    await expect(page.getByText(/^Formula:/)).toHaveCount(0);

    await page.getByRole("link", { name: "← Back to Apple Inc. (AAPL)" }).click();
    await expect(page).toHaveURL(/\/company\/AAPL$/);
  });

  test("F3-2: a margin shows its formula and both input sources", async ({ page }) => {
    await openCompany(page, "AAPL");
    await yearsTable(page)
      .getByRole("link", { name: /^Gross margin, FY\d{4}: / })
      .first()
      .click();

    await expect(page).toHaveURL(/\/FY\d{4}\/gross_margin$/, { timeout: LOAD_TIMEOUT });
    await expect(page.getByText("Formula: Gross profit ÷ Revenue")).toBeVisible();
    const sources = page.getByRole("list", { name: "Sources" });
    await expect(sources.getByRole("heading", { level: 3 })).toHaveText([
      /^Gross profit: [\d,]+ \$M$/,
      /^Revenue: [\d,]+ \$M$/,
    ]);
    const filings = sources.getByRole("link", { name: /^Open filing / });
    await expect(filings).toHaveCount(2);
    for (const href of await filings.evaluateAll((a) => a.map((l) => l.getAttribute("href")))) {
      expect(href).toMatch(indexLinkPattern(320193));
    }
  });

  test("F3-2: Apple's derived Q4 revenue shows FY − 9M YTD and both facts", async ({ page }) => {
    await openCompany(page, "AAPL");
    // Apple files no Q4 10-Q, so the quarters always include one derived Q4.
    const derivedCell = quartersTable(page)
      .getByRole("row")
      .filter({ has: page.getByRole("rowheader", { name: /^Revenue/ }) })
      .getByRole("cell")
      .filter({ hasText: "derived" });
    await derivedCell.getByRole("link").click();

    await expect(page).toHaveURL(/\/FY\d{4}Q4\/revenue$/, { timeout: LOAD_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Revenue, Q4 FY\d{4}$/);
    await expect(page.getByText(/^Q4 = FY − 9M YTD/)).toBeVisible();
    await expect(page.getByText("FY (full fiscal year)")).toBeVisible();
    await expect(page.getByText("9M YTD (first nine months)")).toBeVisible();
    await expect(detail(page, "Form")).toHaveText("10-K");
    await expect(page.locator('dt:text-is("Form") + dd').nth(1)).toHaveText("10-Q");
    const filings = page.getByRole("link", { name: /^Open filing / });
    await expect(filings).toHaveCount(2);
    await expect(filings.nth(1)).toHaveAttribute("href", indexLinkPattern(320193));
  });

  test("F3: drill-down links work with the keyboard and show focus", async ({ page }) => {
    await openCompany(page, "AAPL");
    // Tab from the top of the page to the first value link.
    let found = false;
    for (let i = 0; i < 10 && !found; i += 1) {
      await page.keyboard.press("Tab");
      found = await page.evaluate(
        () => document.activeElement?.getAttribute("aria-label")?.endsWith(", view source") ?? false,
      );
    }
    expect(found).toBe(true);
    const outline = await page.evaluate(() => {
      const style = getComputedStyle(document.activeElement as Element);
      return { style: style.outlineStyle, width: style.outlineWidth };
    });
    expect(outline.style).not.toBe("none");
    expect(outline.width).not.toBe("0px");

    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/company\/AAPL\/FY\d{4}(Q[1-4])?\/[a-z_]+$/, {
      timeout: LOAD_TIMEOUT,
    });
    await expect(page.getByRole("heading", { name: "Where this number comes from" })).toBeVisible();
  });

  for (const path of [
    "/company/AAPL/FY26/revenue",
    "/company/AAPL/FY2026/foo",
    "/company/AAPL/FY1990/revenue",
  ]) {
    // With Cache Components the streamed not-found keeps the prerendered shell's 200,
    // and Next.js adds a noindex tag (PRD §6, #33).
    test(`F3: ${path} shows the not-found message with 200 and noindex`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { name: "Source page not found" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Search for a company" })).toHaveAttribute(
        "href",
        "/",
      );
      await expect(page.locator('meta[name="robots"][content="noindex"]').first()).toBeAttached();
    });
  }
});

test.describe("PRD §4: every number has a source (F3 success metric)", () => {
  /** Request every drill-down page of one company; return how many were checked. */
  async function checkEverySource(
    page: Page,
    request: APIRequestContext,
    ticker: string,
    cik: number,
  ): Promise<number> {
    await openCompany(page, ticker);
    const hrefs = await sourceHrefs(page);
    expect(hrefs.length).toBeGreaterThan(0);
    const pattern = indexLinkPattern(cik);
    for (const href of hrefs) {
      const response = await request.get(href);
      expect(response.status(), href).toBe(200);
      const html = await response.text();
      const filingLinks = [...html.matchAll(/href="(https:\/\/www\.sec\.gov\/[^"]*)"/g)].map(
        (m) => m[1],
      );
      // A reported number links its filing; a derived one has a formula and links each
      // found input's filing. Every link has the index-page format.
      expect(filingLinks.length, `${href}: no sec.gov link`).toBeGreaterThan(0);
      for (const link of filingLinks) expect(link, href).toMatch(pattern);
      const derived =
        /\/(gross_margin|operating_margin|net_margin|free_cash_flow|total_debt|debt_to_equity)$/;
      if (derived.test(href)) expect(html, href).toContain("Formula:");
    }
    return hrefs.length;
  }

  test("PRD §4: the source page of every number shown for AAPL, JPM and MSFT has a valid sec.gov link or formula", async ({
    page,
    request,
  }) => {
    test.setTimeout(600_000);
    const started = Date.now();
    let checked = 0;
    for (const { ticker, cik } of COMPANIES)
      checked += await checkEverySource(page, request, ticker, cik);
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    console.log(`PRD §4 F3 metric: ${checked} source pages checked in ${seconds} s`);
    test.info().annotations.push({ type: "timing", description: `${checked} pages in ${seconds} s` });
  });

  test("PRD §4: one filing link per company opens on sec.gov", async ({ page, request }) => {
    // playwright.config.ts loads the local env files (#16); CI sets SEC_USER_AGENT on
    // the e2e step. SEC requires a descriptive User-Agent.
    const userAgent = process.env.SEC_USER_AGENT;
    test.skip(!userAgent, "SEC_USER_AGENT not set: live sec.gov check skipped");

    for (const { ticker, cik } of COMPANIES) {
      await openCompany(page, ticker);
      await yearsTable(page)
        .getByRole("link", { name: /^Revenue, FY\d{4}: / })
        .first()
        .click();
      const filing = page.getByRole("link", { name: /^Open filing / }).first();
      const href = await filing.getAttribute("href");
      expect(href).toMatch(indexLinkPattern(cik));

      const response = await request.get(href as string, {
        headers: { "User-Agent": userAgent as string },
      });
      expect(response.status(), href as string).toBe(200);
      // The index page lists the filing's accession number.
      const accession = /(\d{10}-\d{2}-\d{6})-index\.htm$/.exec(href as string)?.[1] as string;
      expect(await response.text()).toContain(accession);
      await page.waitForTimeout(250); // stay far below SEC's 10 requests per second
    }
  });
});

test.describe("PRD §6: source drill-down without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("F3: source pages work without JavaScript, directly and from the company page", async ({
    page,
  }) => {
    await page.goto("/company/AAPL/FY2025/net_margin");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Net margin, FY2025");
    await expect(page.getByText("Formula: Net income ÷ Revenue")).toBeVisible();
    await expectReportedSource(page, 320193);

    await openCompany(page, "JPM");
    await yearsTable(page)
      .getByRole("link", { name: /^Net income, FY\d{4}: / })
      .first()
      .click();
    await expect(page).toHaveURL(/\/company\/JPM\/FY\d{4}\/net_income$/, { timeout: LOAD_TIMEOUT });
    await expectReportedSource(page, 19617);
  });
});
