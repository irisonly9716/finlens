import { expect, test, type Locator } from "@playwright/test";
import { LOAD_TIMEOUT, expectCompanyHeading } from "./supabase-helpers";

// Issue #17 — F5 v1: the company page's Recent developments section (8-K events of the
// last 90 days, no AI summary). Live SEC data changes, so the test accepts either
// events or the F5-4 empty state, and checks the structure of what is shown.
// JavaScript off: the section is server-rendered in the first response.
// #18 (F5-7): GDELT headlines join the section. Production may have none until the
// daily news cron has run, so they're optional; where they show, so does the GDELT
// attribution link.

const DISCLAIMER = "For informational purposes only. Not investment advice.";
const FILING_INDEX =
  /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/320193\/\d{18}\/\d{10}-\d{2}-\d{6}-index\.htm$/;

/** F5-7: if the section shows headlines, it credits GDELT with a link, and each has a link. */
async function expectNewsAttributionIfHeadlines(section: Locator): Promise<void> {
  const heading = section.getByRole("heading", { level: 3, name: "News headlines" });
  if ((await heading.count()) === 0) return;
  await expect(section.getByText("News via the GDELT Project")).toBeVisible();
  await expect(section.getByRole("link", { name: "the GDELT Project" })).toHaveAttribute(
    "href",
    "https://www.gdeltproject.org/",
  );
  const items = section.getByRole("list", { name: "News headlines" }).locator(":scope > li");
  expect(await items.count()).toBeGreaterThan(0);
  expect(await items.count()).toBeLessThanOrEqual(10);
  for (const item of await items.all()) {
    await expect(item.getByRole("link")).toHaveAttribute("href", /^https?:\/\//);
    await expect(item.locator("time")).toHaveCount(1);
  }
}

test.describe("#17 F5: Recent developments without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("F5-5, F5-6: AAPL shows the section, its disclaimer, and events or the empty state", async ({
    page,
  }) => {
    await page.goto("/company/AAPL");
    await expectCompanyHeading(page, "AAPL");
    const section = page.getByRole("region", { name: "Recent developments" });
    await expect(section.getByRole("heading", { level: 2, name: "Recent developments" })).toBeVisible({
      timeout: LOAD_TIMEOUT,
    });
    await expect(section.getByText(DISCLAIMER)).toBeVisible();
    await expectNewsAttributionIfHeadlines(section);

    const events = section.getByRole("list", { name: "8-K filings" });
    if ((await events.count()) === 0) {
      // F5-4: no 8-Ks in range, alone or combined with "no news in the last 30 days".
      await expect(section.getByText(/^No 8-K filings in the last 90 days/)).toBeVisible();
      return;
    }
    const items = events.locator(":scope > li");
    expect(await items.count()).toBeGreaterThan(0);
    for (const item of await items.all()) {
      await expect(item).toContainText(/[A-Z][a-z]{2} \d{1,2}, \d{4} · 8-K/);
      await expect(item.getByRole("list", { name: "Categories" })).not.toBeEmpty();
      await expect(item).toContainText(/Items? \d\.\d{2}|No items listed/);
      const link = item.getByRole("link", { name: /^View filing on sec\.gov/ });
      await expect(link).toHaveAttribute("href", FILING_INDEX);
    }
  });
});
