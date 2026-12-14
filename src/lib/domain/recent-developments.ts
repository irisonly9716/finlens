// F5 v1 "Recent developments": a company's 8-K filings from the last 90 days, each
// with its F5-6 categories and severity and a link to its filing index on sec.gov.
// Pure; no I/O, no clock: `now` is passed in.
import {
  categorizeEightK,
  type EightKCategory,
  type EightKSeverity,
} from "./eight-k-categories";
import type { CompanyFilings } from "./sec-filing";
import { filingIndexUrl } from "./source-trail";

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

const EIGHT_K_FORMS: readonly string[] = ["8-K", "8-K/A"];
const DAY_MS = 24 * 60 * 60 * 1000;

/** The ISO date (UTC) `days` days before `now`. */
function isoDateDaysBefore(now: Date, days: number): string {
  return new Date(now.getTime() - days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * The company's 8-K and 8-K/A filings filed in the last `days` days, newest first
 * (latest acceptance first). The window is calendar days, inclusive at both ends:
 * from `now`'s UTC date minus `days` through `now`'s UTC date. Filing dates are SEC
 * business days (Eastern time), so the edge can shift by a day around midnight UTC.
 */
export function recentEightKs(
  company: CompanyFilings,
  now: Date,
  days: number = RECENT_DAYS,
): EightKEvent[] {
  const today = isoDateDaysBefore(now, 0);
  const first = isoDateDaysBefore(now, days);
  return company.filings
    .filter(
      (f) => EIGHT_K_FORMS.includes(f.form) && f.filingDate >= first && f.filingDate <= today,
    )
    .sort(
      (a, b) =>
        b.acceptanceDateTime.localeCompare(a.acceptanceDateTime) ||
        b.accessionNumber.localeCompare(a.accessionNumber),
    )
    .map((f) => ({
      form: f.form,
      amendment: f.form.endsWith("/A"),
      filingDate: f.filingDate,
      acceptanceDateTime: f.acceptanceDateTime,
      accessionNumber: f.accessionNumber,
      items: f.items
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item !== ""),
      ...categorizeEightK(f.items),
      filingUrl: filingIndexUrl(company.cik, f.accessionNumber),
    }));
}
