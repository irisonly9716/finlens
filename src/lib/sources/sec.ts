import "server-only";
import { z } from "zod";
import type { TickerRow } from "@/lib/domain/company-search";
import { CONCEPT_LISTS } from "@/lib/domain/metric-definitions";
import type { XbrlFact } from "@/lib/domain/xbrl-facts";

// SEC EDGAR adapter. Server-only: SEC has no CORS and requires a descriptive
// User-Agent with a contact email on every request (fair-access rules).

export const SEC_TICKER_FILE_URL = "https://www.sec.gov/files/company_tickers.json";

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export class SecFetchError extends Error {
  constructor(
    readonly status: number,
    readonly url: string,
  ) {
    super(`SEC request failed with HTTP ${status}: ${url}`);
    this.name = "SecFetchError";
  }

  /** 403 / 429: SEC is throttling or rejecting us; back off rather than retry. */
  get isRateLimited(): boolean {
    return this.status === 403 || this.status === 429;
  }
}

function secUserAgent(): string {
  const ua = process.env.SEC_USER_AGENT?.trim();
  if (!ua) {
    throw new Error(
      "SEC_USER_AGENT is not set. Add it to .env.local, e.g. " +
        '"FinLens/0.1 (CS 6983 project; you@example.com)" (see .env.example).',
    );
  }
  return ua;
}

/**
 * Minimum time between the starts of two SEC requests from one server instance: SEC
 * fair access allows at most 10 requests per second. A cold /watchlist view (F6-2) can
 * need up to 40 requests; cached reads never get here.
 */
export const SEC_REQUEST_SPACING_MS = 110;

let lastSlot: Promise<void> = Promise.resolve();

/** Wait for this instance's next request slot: first come, first served, spaced apart. */
function nextRequestSlot(): Promise<void> {
  const slot = lastSlot;
  lastSlot = slot.then(
    () => new Promise<void>((resolve) => setTimeout(resolve, SEC_REQUEST_SPACING_MS)),
  );
  return slot;
}

/** GET a JSON document from SEC with the required User-Agent, spaced ≥ 110 ms apart. */
export async function secFetchJson(
  url: string,
  fetchImpl: FetchLike = fetch,
): Promise<unknown> {
  const userAgent = secUserAgent();
  await nextRequestSlot();
  const response = await fetchImpl(url, {
    headers: { "User-Agent": userAgent, Accept: "application/json" },
  });
  if (!response.ok) throw new SecFetchError(response.status, url);
  return response.json();
}

const tickerFileSchema = z.record(
  z.string(),
  z.object({
    cik_str: z.number().int().positive(),
    ticker: z.string(),
    title: z.string(),
  }),
);

/** Downloads and validates the SEC ticker file (uncached; see company-index.ts). */
export async function fetchTickerRows(fetchImpl: FetchLike = fetch): Promise<TickerRow[]> {
  const file = tickerFileSchema.parse(await secFetchJson(SEC_TICKER_FILE_URL, fetchImpl));
  // Keys are "0".."N"; integer-like keys iterate in numeric order, i.e. SEC file order.
  return Object.values(file).map((r) => ({ cik: r.cik_str, ticker: r.ticker, name: r.title }));
}

/** companyfacts URL for a 10-digit, zero-padded CIK. */
export function companyFactsUrl(cik: string): string {
  if (!/^\d{10}$/.test(cik)) throw new Error(`CIK must be 10 digits, got "${cik}"`);
  return `https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`;
}

// Two layers: the outer shape is checked loosely, so the many concepts F2 does not use
// (a few MB for a large company) are never parsed row by row; the concepts in
// CONCEPT_LISTS are then validated strictly.
const companyFactsSchema = z.object({
  facts: z.object({ "us-gaap": z.record(z.string(), z.unknown()).optional() }),
});

const factRowSchema = z.object({
  start: z.iso.date().optional(),
  end: z.iso.date(),
  val: z.number(),
  accn: z.string(),
  fy: z.number().int().nullable(),
  fp: z.string().nullable(),
  form: z.string(),
  filed: z.iso.date(),
  frame: z.string().optional(),
});

const conceptSchema = z.object({
  units: z.object({ USD: z.array(factRowSchema).optional() }),
});

const F2_CONCEPTS: readonly string[] = [...new Set(Object.values(CONCEPT_LISTS).flat())];

/**
 * Downloads companyfacts and returns only the USD facts of the us-gaap concepts F2 uses
 * (uncached; see company-facts.ts). HTTP 404 means SEC has no XBRL facts for the CIK: [].
 */
export async function fetchCompanyFacts(
  cik: string,
  fetchImpl: FetchLike = fetch,
): Promise<XbrlFact[]> {
  let json: unknown;
  try {
    json = await secFetchJson(companyFactsUrl(cik), fetchImpl);
  } catch (error) {
    if (error instanceof SecFetchError && error.status === 404) return [];
    throw error;
  }
  const usGaap = companyFactsSchema.parse(json).facts["us-gaap"] ?? {};
  return F2_CONCEPTS.flatMap((concept) => {
    if (usGaap[concept] === undefined) return [];
    const rows = conceptSchema.parse(usGaap[concept]).units.USD ?? [];
    return rows.map((r) => ({
      concept,
      start: r.start ?? null,
      end: r.end,
      val: r.val,
      accn: r.accn,
      fy: r.fy,
      fp: r.fp,
      form: r.form,
      filed: r.filed,
      frame: r.frame ?? null,
    }));
  });
}
