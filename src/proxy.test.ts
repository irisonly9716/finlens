import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

// #16: the Supabase client is mocked; no test reaches Supabase.
const supabaseMock = vi.hoisted(() => ({
  createServerClient: vi.fn(),
  getClaims: vi.fn(),
}));
vi.mock("@supabase/ssr", () => ({ createServerClient: supabaseMock.createServerClient }));

// proxy() is async since #16 (session refresh); the F1-1 assertions are unchanged.
async function run(path: string): Promise<{ status: number; location: string | null }> {
  const response = await proxy(new NextRequest(`http://localhost${path}`));
  return { status: response.status, location: response.headers.get("location") };
}

describe("F1-1 proxy: ticker case before rendering (#33)", () => {
  it("F1-1: redirects a lowercase ticker with a 307", async () => {
    expect(await run("/company/aapl")).toEqual({
      status: 307,
      location: "http://localhost/company/AAPL",
    });
  });

  it("F1-1: redirects a share-class dot to the SEC hyphen", async () => {
    expect((await run("/company/brk.b")).location).toBe("http://localhost/company/BRK-B");
  });

  it("F1-1: keeps the rest of the path and the query string", async () => {
    expect((await run("/company/aapl/FY2025/net_margin?x=1")).location).toBe(
      "http://localhost/company/AAPL/FY2025/net_margin?x=1",
    );
  });

  it("F1-1: passes through a ticker already in SEC spelling", async () => {
    for (const path of [
      "/company/AAPL",
      "/company/BRK-B",
      "/company/BRKB",
      "/company/AAPL/FY2025/revenue",
    ]) {
      expect((await run(path)).location, path).toBeNull();
    }
  });

  it("F1-1: passes through a path without a ticker segment", async () => {
    expect((await run("/company")).location).toBeNull();
    expect((await run("/company/")).location).toBeNull();
  });

  it("F1-1: a percent-encoded ticker redirects once, then passes through", async () => {
    const first = (await run("/company/%5Egspc")).location;
    expect(first).toBe("http://localhost/company/%5EGSPC");
    expect((await run(new URL(first ?? "").pathname)).location).toBeNull();
  });
});

describe("F6-1 proxy: Supabase session refresh (#16)", () => {
  // Fake values only.
  const AUTH_COOKIE = "sb-abcdefghijklmnop-auth-token";

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcdefghijklmnop.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    supabaseMock.getClaims.mockResolvedValue({ data: null, error: null });
    supabaseMock.createServerClient.mockReturnValue({
      auth: { getClaims: supabaseMock.getClaims },
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  function request(path: string, cookies: Record<string, string> = {}): NextRequest {
    const header = Object.entries(cookies)
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
    return new NextRequest(`http://localhost${path}`, {
      headers: header === "" ? {} : { cookie: header },
    });
  }

  it("F6-1: the matcher covers the company pages and the auth pages only", async () => {
    const { config } = await import("./proxy");
    expect(config.matcher).toEqual(["/company/:path*", "/watchlist", "/sign-in", "/sign-up"]);
  });

  it("F6-1: without an auth cookie, Supabase is never called", async () => {
    for (const path of ["/watchlist", "/sign-in", "/company/AAPL"]) {
      const response = await proxy(request(path, { theme: "dark", "sb-other": "x" }));
      expect(response.headers.get("location"), path).toBeNull();
      expect(response.headers.get("x-middleware-next"), path).toBe("1");
    }
    expect(supabaseMock.createServerClient).not.toHaveBeenCalled();
  });

  it("F6-1: with an auth cookie, refreshes the session through getClaims()", async () => {
    const response = await proxy(request("/watchlist", { [AUTH_COOKIE]: "token" }));
    expect(supabaseMock.createServerClient).toHaveBeenCalledTimes(1);
    expect(supabaseMock.createServerClient.mock.calls[0]?.[0]).toBe(
      "https://abcdefghijklmnop.supabase.co",
    );
    expect(supabaseMock.getClaims).toHaveBeenCalledTimes(1);
    expect(response.headers.get("location")).toBeNull();
  });

  it("F6-1: detects a chunked auth cookie (.0, .1)", async () => {
    await proxy(request("/sign-in", { [`${AUTH_COOKIE}.0`]: "a", [`${AUTH_COOKIE}.1`]: "b" }));
    expect(supabaseMock.getClaims).toHaveBeenCalledTimes(1);
  });

  it("F6-1: refreshed cookies and no-store cache headers reach the browser and the page", async () => {
    supabaseMock.createServerClient.mockImplementation(
      (_url: string, _key: string, options: { cookies: { setAll: SetAll } }) => ({
        auth: {
          getClaims: async () => {
            options.cookies.setAll(
              [{ name: AUTH_COOKIE, value: "refreshed", options: { path: "/", httpOnly: true } }],
              { "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0" },
            );
            return { data: null, error: null };
          },
        },
      }),
    );
    const response = await proxy(request("/company/AAPL", { [AUTH_COOKIE]: "old" }));
    expect(response.cookies.get(AUTH_COOKIE)?.value).toBe("refreshed");
    expect(response.headers.get("cache-control")).toContain("no-store");
    // The page sees the refreshed cookie too (forwarded request headers).
    expect(response.headers.get("x-middleware-request-cookie")).toContain(`${AUTH_COOKIE}=refreshed`);
  });

  it("F6-1: the ticker 307 still comes first, without calling Supabase", async () => {
    const response = await proxy(request("/company/aapl", { [AUTH_COOKIE]: "token" }));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/company/AAPL");
    expect(supabaseMock.createServerClient).not.toHaveBeenCalled();
  });

  it("F6-1: /watchlist and the auth pages are not ticker-normalized", async () => {
    for (const path of ["/watchlist", "/sign-in", "/sign-up"]) {
      expect((await proxy(request(path))).headers.get("location"), path).toBeNull();
    }
  });

  it("F6-1: with Supabase not configured, passes through even with an auth cookie", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const response = await proxy(request("/watchlist", { [AUTH_COOKIE]: "token" }));
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(supabaseMock.createServerClient).not.toHaveBeenCalled();
  });
});

type SetAll = (
  cookies: { name: string; value: string; options: Record<string, unknown> }[],
  headers: Record<string, string>,
) => void;
