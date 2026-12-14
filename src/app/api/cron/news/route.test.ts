import type { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  adminClient: vi.fn(),
  companyIndex: vi.fn(),
}));

vi.mock("next/server", () => ({ connection: vi.fn(async () => undefined) }));
vi.mock("@/lib/sources/supabase-admin", () => ({ createSupabaseAdminClient: mocks.adminClient }));
vi.mock("@/lib/sources/company-index", () => ({ getCompanyIndex: mocks.companyIndex }));

const { GET, maxDuration } = await import("./route");

const SECRET = "a-long-random-cron-secret";

function request(authorization?: string): NextRequest {
  const headers = new Headers();
  if (authorization !== undefined) headers.set("authorization", authorization);
  return { headers } as unknown as NextRequest;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CRON_SECRET", SECRET);
  mocks.adminClient.mockReturnValue({});
  mocks.companyIndex.mockRejectedValue(new Error("SEC down"));
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("GET /api/cron/news", () => {
  it("F5-7: fits Hobby's 300 s maximum", () => {
    expect(maxDuration).toBe(300);
  });

  it("F5-7: 503 when CRON_SECRET isn't set", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const response = await GET(request(`Bearer ${SECRET}`));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "not_configured" });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it.each([undefined, "Bearer wrong", SECRET])("F5-7: 401 for Authorization %j", async (auth) => {
    const response = await GET(request(auth));
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthorized" });
    expect(mocks.adminClient).not.toHaveBeenCalled();
  });

  it("F5-7: 503 when the Supabase secret key isn't set", async () => {
    mocks.adminClient.mockReturnValue(null);
    const response = await GET(request(`Bearer ${SECRET}`));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "not_configured" });
  });

  it("F5-7: 502 when the SEC ticker file can't be loaded", async () => {
    const response = await GET(request(`Bearer ${SECRET}`));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "sec_unavailable" });
  });
});
