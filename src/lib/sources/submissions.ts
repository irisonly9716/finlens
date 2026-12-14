import "server-only";
import { cacheLife } from "next/cache";
import { z } from "zod";
import { STATEMENT_FORMS } from "@/lib/domain/restatements";
import type { CompanyFilings, SecFiling } from "@/lib/domain/sec-filing";
import { SecFetchError, secFetchJson } from "./sec";

// SEC submissions adapter (F5, F6-2): a company's recent filings from
// data.sec.gov/submissions, through secFetchJson (User-Agent, request spacing).
// `filings.recent` is a set of parallel arrays, one entry per filing, newest first: at
// least the last year or the last 1,000 filings. Only 10-K, 10-Q and 8-K filings, their
// amendments and 10-KT reports (STATEMENT_FORMS, as in F2-5) are kept: a bank's list
// can hold tens of thousands of prospectus filings (JPMorgan: 4.6 MB), which are
// neither validated row by row nor cached.

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** submissions URL for a 10-digit, zero-padded CIK. */
export function submissionsUrl(cik: string): string {
  if (!/^\d{10}$/.test(cik)) throw new Error(`CIK must be 10 digits, got "${cik}"`);
  return `https://data.sec.gov/submissions/CIK${cik}.json`;
}

// Two layers, as for companyfacts: the parallel arrays are checked loosely (strings,
// equal lengths), then each kept row strictly.
const column = z.array(z.string());
const recentSchema = z
  .object({
    form: column,
    filingDate: column,
    acceptanceDateTime: column,
    accessionNumber: column,
    items: column,
    primaryDocument: column,
  })
  .refine((recent) => Object.values(recent).every((c) => c.length === recent.form.length), {
    message: "filings.recent arrays differ in length",
  });

const submissionsSchema = z.object({ filings: z.object({ recent: recentSchema }) });

const filingSchema = z.object({
  form: z.string(),
  filingDate: z.iso.date(),
  acceptanceDateTime: z.iso.datetime(),
  accessionNumber: z.string().regex(/^\d{10}-\d{2}-\d{6}$/),
  items: z.string(),
  primaryDocument: z.string(),
});

/**
 * Downloads submissions and returns the company's 10-K, 10-Q and 8-K filings (with
 * amendments and 10-KT), in SEC order: newest first (uncached; see getCompanyFilings).
 * HTTP 404 means SEC has no submissions for the CIK: no filings.
 */
export async function fetchCompanyFilings(
  cik: string,
  fetchImpl: FetchLike = fetch,
): Promise<CompanyFilings> {
  let json: unknown;
  try {
    json = await secFetchJson(submissionsUrl(cik), fetchImpl);
  } catch (error) {
    if (error instanceof SecFetchError && error.status === 404) return { cik, filings: [] };
    throw error;
  }
  const recent = submissionsSchema.parse(json).filings.recent;
  const filings: SecFiling[] = [];
  recent.form.forEach((form, i) => {
    if (!STATEMENT_FORMS.includes(form)) return;
    filings.push(
      filingSchema.parse({
        form,
        filingDate: recent.filingDate[i],
        acceptanceDateTime: recent.acceptanceDateTime[i],
        accessionNumber: recent.accessionNumber[i],
        items: recent.items[i],
        primaryDocument: recent.primaryDocument[i],
      }),
    );
  });
  return { cik, filings };
}

/**
 * The company's recent 10-K, 10-Q and 8-K filings (10-digit CIK), cached for hours
 * (`hours` profile): filings change more often than XBRL facts. Errors are not cached.
 */
export async function getCompanyFilings(cik: string): Promise<CompanyFilings> {
  "use cache";
  cacheLife("hours");
  return fetchCompanyFilings(cik);
}
