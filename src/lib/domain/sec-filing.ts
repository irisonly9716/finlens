// F5 and F6-2 input: one filing from SEC submissions (`filings.recent` of
// data.sec.gov/submissions/CIK##########.json). Plain data; the SEC adapter validates
// the JSON with Zod before it reaches the domain. Field names are SEC's.

export interface SecFiling {
  /** Form type, e.g. "10-K", "10-Q", "8-K", "8-K/A". */
  form: string;
  /** Filing date (ISO date, the SEC's Eastern-time business day). */
  filingDate: string;
  /** When EDGAR accepted the filing: an ISO instant in UTC, e.g. "2026-11-02T21:30:23.000Z". */
  acceptanceDateTime: string;
  /** e.g. "0000320193-26-000024"; the prefix may be a filing agent's CIK. */
  accessionNumber: string;
  /** 8-K item codes, comma-separated, e.g. "2.02,9.01"; "" for other forms. */
  items: string;
  primaryDocument: string;
}

/** A company's filings, newest first, with the company's own 10-digit CIK. */
export interface CompanyFilings {
  cik: string;
  filings: SecFiling[];
}
