// F5 v1 "Recent developments": a company's 8-K filings from the last 90 days, each
// with its F5-6 categories and severity and a link to its filing index on sec.gov.
// Pure; no I/O, no clock: `now` is passed in.
import type { EightKCategory, EightKSeverity } from "./eight-k-categories";
import type { CompanyFilings } from "./sec-filing";

/** Days back from `now` that count as recent (PRD §5 F5). */
export const RECENT_DAYS = 90;

export interface EightKEvent {
  /** "8-K" or "8-K/A". */
  form: string;
  amendment: boolean;
  /** Filing date (ISO date). */
  filingDate: string;
  acceptanceDateTime: string;
  accessionNumber: string;
  /** Item codes in filing order, e.g. ["2.02", "9.01"]; [] when SEC lists none. */
  items: string[];
  categories: EightKCategory[];
  severity: EightKSeverity;
  /** sec.gov filing index page, under the company's own CIK. */
  filingUrl: string;
}

/** The company's 8-K and 8-K/A filings filed in the last `days` days, newest first. */
export function recentEightKs(
  company: CompanyFilings,
  now: Date,
  days: number = RECENT_DAYS,
): EightKEvent[] {
  void company;
  void now;
  void days;
  throw new Error("not implemented");
}
