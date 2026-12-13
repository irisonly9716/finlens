import { expect, type Page, type Response } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Shared by the #16 F6 specs. Test users come from E2E_USER_A_* / E2E_USER_B_*
// (local env files via playwright.config.ts, or CI secrets). Credentials and env
// values are never logged or put in test titles.

export const LOAD_TIMEOUT = 30_000;

export interface TestUser {
  email: string;
  password: string;
}

function user(prefix: "A" | "B"): TestUser {
  return {
    email: process.env[`E2E_USER_${prefix}_EMAIL`] ?? "",
    password: process.env[`E2E_USER_${prefix}_PASSWORD`] ?? "",
  };
}

export const supabaseReady =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const userA = user("A");
export const userB = user("B");
export const userAReady = supabaseReady && userA.email !== "" && userA.password !== "";
export const usersReady = userAReady && userB.email !== "" && userB.password !== "";

export const SKIP_SUPABASE = "NEXT_PUBLIC_SUPABASE_* not set: Supabase E2E skipped";
export const SKIP_USER_A = "E2E_USER_A_* (or NEXT_PUBLIC_SUPABASE_*) not set: Supabase E2E skipped";
export const SKIP_USERS =
  "E2E_USER_A_*/E2E_USER_B_* (or NEXT_PUBLIC_SUPABASE_*) not set: Supabase E2E skipped";

/** A Supabase client in the test process, with only the publishable key (RLS applies). */
export function anonClient(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

/** A client signed in as `who`, and that user's id. */
export async function signedInClient(
  who: TestUser,
): Promise<{ client: SupabaseClient; userId: string }> {
  const client = anonClient();
  const { data, error } = await client.auth.signInWithPassword(who);
  if (error !== null || data.user === null) {
    throw new Error(`Test user sign-in failed (${error?.code ?? "no user"})`);
  }
  return { client, userId: data.user.id };
}

/** Delete every row of the signed-in user (owner delete, allowed by RLS). */
export async function clearWatchlist(client: SupabaseClient, userId: string): Promise<void> {
  const { error } = await client.from("watchlists").delete().eq("user_id", userId);
  if (error !== null) throw new Error(`Clearing the test watchlist failed (${error.code})`);
}

/** The CIKs the client can see. */
export async function visibleCiks(client: SupabaseClient): Promise<string[]> {
  const { data, error } = await client.from("watchlists").select("cik");
  if (error !== null) throw new Error(`Reading the test watchlist failed (${error.code})`);
  return (data as { cik: string }[]).map((row) => row.cik);
}

/** Status and Location (path + query) of a redirect response. */
export function redirectOf(response: Response): { status: number; location: string | null } {
  const location = response.headers()["location"];
  if (location === undefined) return { status: response.status(), location: null };
  const url = new URL(location, "http://placeholder");
  return { status: response.status(), location: url.pathname + url.search };
}

/** Click a submit button and return the form POST's own response (not the GET after it). */
export async function submit(page: Page, button: string | RegExp): Promise<Response> {
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST", { timeout: LOAD_TIMEOUT }),
    page.getByRole("button", { name: button }).click(),
  ]);
  return response;
}

export async function fillCredentials(page: Page, who: TestUser): Promise<void> {
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
}

/**
 * Sign in through the form at `path` and wait until the page has left /sign-in.
 * Works with and without JavaScript (a 303 without; a client navigation with), so it
 * doesn't check the status: the f6-auth spec does.
 */
export async function signInThroughForm(page: Page, who: TestUser, path = "/sign-in"): Promise<void> {
  await page.goto(path);
  await fillCredentials(page, who);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/sign-in/, { timeout: LOAD_TIMEOUT });
}

/** Wait for a company page's heading, e.g. "(AAPL)". */
export async function expectCompanyHeading(page: Page, ticker: string): Promise<void> {
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`(${ticker})`, {
    timeout: LOAD_TIMEOUT,
  });
}
