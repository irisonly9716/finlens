import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import apple from "@/lib/domain/__fixtures__/aapl-submissions.json";
import { SecFetchError } from "./sec";
import { fetchCompanyFilings, submissionsUrl } from "./submissions";

// The fixture is an excerpt of https://data.sec.gov/submissions/CIK0000320193.json
// (Apple), downloaded 2026-12-13: a few top-level fields and the first 64 entries of
// every filings.recent array (2026-12-10 back to 2026-04-30), SEC values unchanged.

vi.mock("next/cache", () => ({ cacheLife: vi.fn() }));

const UA = "FinLens/0.1 (test; test@example.com)";
const APPLE_CIK = "0000320193";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** The Apple fixture with filings.recent changed. */
function appleWithRecent(change: (recent: Record<string, unknown[]>) => void): unknown {
  const recent = structuredClone(apple.filings.recent) as unknown as Record<string, unknown[]>;
  change(recent);
  return { ...apple, filings: { ...apple.filings, recent } };
}

beforeEach(() => {
  vi.stubEnv("SEC_USER_AGENT", UA);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("SEC submissions adapter", () => {
  it("F5-6: requests submissions on data.sec.gov with the User-Agent", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(apple));
    await fetchCompanyFilings(APPLE_CIK, fetchImpl);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://data.sec.gov/submissions/CIK0000320193.json");
    expect(url).toBe(submissionsUrl(APPLE_CIK));
    expect(new Headers(init.headers).get("User-Agent")).toBe(UA);
  });

  it("rejects a CIK that is not 10 digits, without calling SEC", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(apple));
    await expect(fetchCompanyFilings("320193", fetchImpl)).rejects.toThrow(/10 digits/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("F6-2: keeps only 10-K, 10-Q and 8-K filings and their amendments, newest first", async () => {
    const { cik, filings } = await fetchCompanyFilings(APPLE_CIK, async () => jsonResponse(apple));
    expect(cik).toBe(APPLE_CIK);
    expect(filings.map((f) => `${f.form} ${f.filingDate}`)).toEqual([
      "8-K 2026-11-09",
      "10-K 2026-11-03",
      "8-K 2026-11-02",
      "8-K/A 2026-09-01",
      "10-Q 2026-07-31",
      "8-K 2026-07-30",
      "10-Q 2026-05-01",
      "8-K 2026-04-30",
    ]);
    // Form 4s, 144s and the like (56 of the 64 entries) are dropped.
    expect(apple.filings.recent.form).toHaveLength(64);
  });

  it("F5-6: maps the parallel arrays to one filing per entry, SEC values unchanged", async () => {
    const { filings } = await fetchCompanyFilings(APPLE_CIK, async () => jsonResponse(apple));
    expect(filings[2]).toEqual({
      form: "8-K",
      filingDate: "2026-11-02",
      acceptanceDateTime: "2026-11-02T21:30:23.000Z",
      accessionNumber: "0000320193-26-000024",
      items: "2.02,9.01",
      primaryDocument: "aapl-20261102.htm",
    });
    expect(filings[1].items).toBe("");
  });

  it("rejects parallel arrays of different lengths (Zod)", async () => {
    const body = appleWithRecent((recent) => recent.items.pop());
    await expect(fetchCompanyFilings(APPLE_CIK, async () => jsonResponse(body))).rejects.toThrow(
      /differ in length/,
    );
  });

  it("rejects a malformed kept filing (Zod)", async () => {
    const tenK = apple.filings.recent.form.indexOf("10-K");
    const body = appleWithRecent((recent) => {
      recent.acceptanceDateTime[tenK] = "Nov 3, 2026";
    });
    await expect(fetchCompanyFilings(APPLE_CIK, async () => jsonResponse(body))).rejects.toThrow();
  });

  it("ignores malformed values in filings it doesn't keep", async () => {
    const form4 = apple.filings.recent.form.indexOf("4");
    const body = appleWithRecent((recent) => {
      recent.acceptanceDateTime[form4] = "";
      recent.accessionNumber[form4] = "?";
    });
    const { filings } = await fetchCompanyFilings(APPLE_CIK, async () => jsonResponse(body));
    expect(filings).toHaveLength(8);
  });

  it("rejects a response without filings.recent (Zod)", async () => {
    await expect(
      fetchCompanyFilings(APPLE_CIK, async () => jsonResponse({ cik: "0000320193" })),
    ).rejects.toThrow();
  });

  it("F5-4: HTTP 404 (no submissions for this CIK) → no filings, not an error", async () => {
    await expect(fetchCompanyFilings(APPLE_CIK, async () => jsonResponse({}, 404))).resolves.toEqual({
      cik: APPLE_CIK,
      filings: [],
    });
  });

  it("HTTP 429 → SecFetchError flagged as rate limited", async () => {
    const error = await fetchCompanyFilings(APPLE_CIK, async () => jsonResponse({}, 429)).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(SecFetchError);
    expect((error as SecFetchError).isRateLimited).toBe(true);
  });

  it("F6-2: getCompanyFilings returns the fetched filings", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(apple)),
    );
    const { getCompanyFilings } = await import("./submissions");
    const { filings } = await getCompanyFilings(APPLE_CIK);
    expect(filings).toHaveLength(8);
  });
});
