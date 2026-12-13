import { expect, test, type Page, type Response } from "@playwright/test";

// Issue #16 F6-1: sign up, sign in and sign out with Server Action forms that work
// without JavaScript. Run against a production build (npm run test:e2e:prod): only
// there does the prerendered shell fix a page's status, so the form POST's own 303
// is what's being proven (plan risk 1).
//
// Needs the Supabase variables and test user A (E2E_USER_A_EMAIL / _PASSWORD), from
// the local env file or CI secrets. Without them the tests skip. Credentials are
// never logged.

const LOAD_TIMEOUT = 30_000;
const NOINDEX = '<meta name="robots" content="noindex"/>';

const supabaseReady =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const userA = {
  email: process.env.E2E_USER_A_EMAIL ?? "",
  password: process.env.E2E_USER_A_PASSWORD ?? "",
};
const userAReady = supabaseReady && userA.email !== "" && userA.password !== "";
const SKIP_SUPABASE = "NEXT_PUBLIC_SUPABASE_* not set: Supabase E2E skipped";
const SKIP_USER_A = "E2E_USER_A_* (or NEXT_PUBLIC_SUPABASE_*) not set: Supabase E2E skipped";

/** Status and Location (path + query) of a redirect response. */
function redirectOf(response: Response): { status: number; location: string | null } {
  const location = response.headers()["location"];
  if (location === undefined) return { status: response.status(), location: null };
  const url = new URL(location, "http://placeholder");
  return { status: response.status(), location: url.pathname + url.search };
}

/** Click the submit button and return the form POST's own response (not the GET after it). */
async function submit(page: Page, button: string): Promise<Response> {
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST", { timeout: LOAD_TIMEOUT }),
    page.getByRole("button", { name: button }).click(),
  ]);
  return response;
}

async function fillCredentials(page: Page, email: string, password: string): Promise<void> {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
}

async function signInAsA(page: Page, path = "/sign-in"): Promise<Response> {
  await page.goto(path);
  await fillCredentials(page, userA.email, userA.password);
  return submit(page, "Sign in");
}

/** An address that is never sent to Supabase (validation fails first) or never exists. */
function unusedEmail(): string {
  return `finlens-e2e-unused-${Date.now()}@example.com`;
}

test.describe("#16 F6-1: sign in and sign out without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("F6-1: signing in is a 303 to /watchlist, which shows the account", async ({ page }) => {
    test.skip(!userAReady, SKIP_USER_A);
    const response = await signInAsA(page);
    const seen = redirectOf(response);
    test.info().annotations.push({
      type: "sign-in POST",
      description: `${seen.status} Location: ${seen.location}`,
    });
    expect(seen).toEqual({ status: 303, location: "/watchlist" });
    await expect(page).toHaveURL(/\/watchlist$/);
    await expect(page.getByText(`Signed in as ${userA.email}`)).toBeVisible();
  });

  test("F6-1: signing in returns to a safe ?next= path", async ({ page }) => {
    test.skip(!userAReady, SKIP_USER_A);
    const response = await signInAsA(page, "/sign-in?next=%2Fcompany%2FAAPL");
    expect(redirectOf(response)).toEqual({ status: 303, location: "/company/AAPL" });
    await expect(page.getByRole("heading", { level: 1 })).toContainText("(AAPL)", {
      timeout: LOAD_TIMEOUT,
    });
  });

  test("F6-1: an unsafe ?next= falls back to /watchlist", async ({ page }) => {
    test.skip(!userAReady, SKIP_USER_A);
    const response = await signInAsA(page, "/sign-in?next=%2F%2Fevil.example");
    expect(redirectOf(response)).toEqual({ status: 303, location: "/watchlist" });
  });

  test("F6-1: a wrong password is a 303 back with a message, still signed out", async ({ page }) => {
    test.skip(!userAReady, SKIP_USER_A);
    await page.goto("/sign-in");
    await fillCredentials(page, userA.email, `${userA.password}-wrong`);
    const response = await submit(page, "Sign in");
    expect(redirectOf(response)).toEqual({
      status: 303,
      location: "/sign-in?error=invalid_credentials",
    });
    await expect(page.getByRole("alert")).toHaveText(/Email or password is incorrect\./);
    // The URL carries only the error code, never the email.
    expect(page.url()).not.toContain(encodeURIComponent(userA.email));
    await page.goto("/watchlist");
    await expect(page.getByText("Sign in to see it.")).toBeVisible();
  });

  test("F6-1: signing out is a 303 to /, and /watchlist is private again", async ({ page }) => {
    test.skip(!userAReady, SKIP_USER_A);
    await signInAsA(page);
    await expect(page).toHaveURL(/\/watchlist$/);
    const response = await submit(page, "Sign out");
    expect(redirectOf(response)).toEqual({ status: 303, location: "/" });
    await page.goto("/watchlist");
    await expect(page.getByText("Sign in to see it.")).toBeVisible();
  });

  test("F6-1: /sign-in shows who is signed in instead of the form", async ({ page }) => {
    test.skip(!userAReady, SKIP_USER_A);
    await signInAsA(page);
    await page.goto("/sign-in");
    await expect(page.getByText(`Signed in as ${userA.email}`)).toBeVisible();
    await expect(page.getByLabel("Password")).toHaveCount(0);
  });
});

test.describe("#16 F6-1: sign up without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("F6-1: a 5-character password is a 303 back with a message", async ({ page }) => {
    test.skip(!supabaseReady, SKIP_SUPABASE);
    await page.goto("/sign-up");
    await fillCredentials(page, unusedEmail(), "abc12");
    const response = await submit(page, "Create account");
    expect(redirectOf(response)).toEqual({
      status: 303,
      location: "/sign-up?error=password_too_short",
    });
    await expect(page.getByRole("alert")).toHaveText(/at least 8 characters/);
  });

  test("F6-1: an existing email says the account already exists", async ({ page }) => {
    test.skip(!userAReady, SKIP_USER_A);
    await page.goto("/sign-up");
    // A different password, so even the sign-in fallback can't sign A in.
    await fillCredentials(page, userA.email, `not-${userA.password}-x`);
    const response = await submit(page, "Create account");
    expect(redirectOf(response)).toEqual({
      status: 303,
      location: "/sign-up?error=user_already_exists",
    });
    await expect(page.getByRole("alert")).toHaveText(
      "⚠ An account with this email already exists. Sign in instead.",
    );
  });
});

test.describe("#16 F6-1: /watchlist signed out", () => {
  test("F6-1: is a 200 with noindex and a sign-in link back to /watchlist", async ({ request }) => {
    test.skip(!supabaseReady, SKIP_SUPABASE);
    const response = await request.get("/watchlist", { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain(NOINDEX);
    expect(html).toContain('href="/sign-in?next=%2Fwatchlist"');
  });

  test("F6-1: the header links to the watchlist on every page", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "Watchlist" }),
    ).toHaveAttribute("href", "/watchlist");
  });
});

test.describe("#16 F6-1: sign in and out with JavaScript", () => {
  test("F6-1: the same forms navigate on the client", async ({ page }) => {
    test.skip(!userAReady, SKIP_USER_A);
    await page.goto("/sign-in");
    await fillCredentials(page, userA.email, userA.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/watchlist$/, { timeout: LOAD_TIMEOUT });
    await expect(page.getByText(`Signed in as ${userA.email}`)).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/$/, { timeout: LOAD_TIMEOUT });
    await page.goto("/watchlist");
    await expect(page.getByText("Sign in to see it.")).toBeVisible();
  });
});
