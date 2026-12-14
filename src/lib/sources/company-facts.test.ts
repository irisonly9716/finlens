import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import apple from "@/lib/domain/__fixtures__/aapl-companyfacts.json";
import { allFacts } from "@/lib/domain/__fixtures__/load-facts";
import type { XbrlFact } from "@/lib/domain/xbrl-facts";
import { companyFactsUrl, fetchCompanyFacts, SecFetchError } from "./sec";

vi.mock("next/cache", () => ({ cacheLife: vi.fn() }));

const UA = "FinLens/0.1 (test; test@example.com)";
const APPLE_CIK = "0000320193";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** The Apple fixture with extra us-gaap concepts merged in. */
function appleWith(extra: Record<string, unknown>): unknown {
  return { ...apple, facts: { ...apple.facts, "us-gaap": { ...apple.facts["us-gaap"], ...extra } } };
}

const byIdentity = (f: XbrlFact): string => `${f.concept}|${f.accn}|${f.start}|${f.end}|${f.val}`;
const sorted = (facts: XbrlFact[]): XbrlFact[] =>
  [...facts].sort((a, b) => byIdentity(a).localeCompare(byIdentity(b)));

beforeEach(() => {
  vi.stubEnv("SEC_USER_AGENT", UA);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("SEC companyfacts adapter", () => {
  it("F2-1: requests companyfacts on data.sec.gov with the User-Agent", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(apple));
    await fetchCompanyFacts(APPLE_CIK, fetchImpl);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://data.sec.gov/api/xbrl/companyfacts/CIK0000320193.json");
    expect(url).toBe(companyFactsUrl(APPLE_CIK));
    expect(new Headers(init.headers).get("User-Agent")).toBe(UA);
  });

  it("rejects a CIK that is not 10 digits, without calling SEC", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(apple));
    await expect(fetchCompanyFacts("320193", fetchImpl)).rejects.toThrow(/10 digits/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("F2-1: maps every USD fact of the F2 concepts to XbrlFact (Apple fixture)", async () => {
    const facts = await fetchCompanyFacts(APPLE_CIK, async () => jsonResponse(apple));
    expect(sorted(facts)).toEqual(sorted(allFacts(apple)));
    // Missing `start` (balance-sheet instant) and `frame` become null.
    const cash = facts.find((f) => f.concept === "CashAndCashEquivalentsAtCarryingValue");
    expect(cash?.start).toBeNull();
    expect(facts.some((f) => f.frame === null)).toBe(true);
  });

  it("F2-1: keeps only the concepts F2 uses and only USD units", async () => {
    const body = appleWith({
      AccountsPayableCurrent: { label: "AP", units: { USD: [{ bad: "row, never parsed" }] } },
      Revenues: {
        label: "Revenues",
        units: {
          USD: apple.facts["us-gaap"].Revenues.units.USD,
          EUR: [
            {
              end: "2020-01-01",
              val: 1,
              accn: "x",
              fy: 2020,
              fp: "FY",
              form: "10-K",
              filed: "2020-02-01",
            },
          ],
        },
      },
    });
    const facts = await fetchCompanyFacts(APPLE_CIK, async () => jsonResponse(body));
    expect(facts.some((f) => f.concept === "AccountsPayableCurrent")).toBe(false);
    expect(facts.filter((f) => f.concept === "Revenues")).toHaveLength(
      apple.facts["us-gaap"].Revenues.units.USD.length,
    );
  });

  it("rejects a malformed fact in a concept F2 uses (Zod)", async () => {
    const body = appleWith({
      GrossProfit: { label: "Gross profit", units: { USD: [{ end: "2024-09-28", val: "180683" }] } },
    });
    await expect(fetchCompanyFacts(APPLE_CIK, async () => jsonResponse(body))).rejects.toThrow();
  });

  it("rejects a response without facts (Zod)", async () => {
    await expect(
      fetchCompanyFacts(APPLE_CIK, async () => jsonResponse({ cik: 320193 })),
    ).rejects.toThrow();
  });

  it("F2-4: HTTP 404 (no XBRL facts for this CIK) → no facts, not an error", async () => {
    await expect(fetchCompanyFacts(APPLE_CIK, async () => jsonResponse({}, 404))).resolves.toEqual([]);
  });

  it("HTTP 429 → SecFetchError flagged as rate limited", async () => {
    const error = await fetchCompanyFacts(APPLE_CIK, async () => jsonResponse({}, 429)).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(SecFetchError);
    expect((error as SecFetchError).isRateLimited).toBe(true);
  });

  it("F2-1: getCompanyFacts returns the fetched facts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(apple)),
    );
    const { getCompanyFacts } = await import("./company-facts");
    const facts = await getCompanyFacts(APPLE_CIK);
    expect(facts).toHaveLength(allFacts(apple).length);
  });
});
