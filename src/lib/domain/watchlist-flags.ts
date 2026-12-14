// F6-2 watchlist change flags: what changed for one company since the user last marked
// it as seen. A new 10-K, 10-Q or 8-K (amendments and 10-KT included, as in F2-5), or
// a gross, operating or net margin of the latest fiscal quarter that moved more than
// 3 percentage points. Pure; no I/O, no clock: `now` is passed in.
import type { CompanyMetrics } from "./company-metrics";
import type { SecFiling } from "./sec-filing";

export type MarginMetric = "gross_margin" | "operating_margin" | "net_margin";

export const MARGIN_METRICS: readonly MarginMetric[] = [
  "gross_margin",
  "operating_margin",
  "net_margin",
];

/** A move flags when it is more than this (3 percentage points), either way. */
export const MARGIN_MOVE_LIMIT = 0.03;

/** The latest fiscal quarter's margins, as stored in `watchlists.seen_margins`. */
export interface MarginSnapshot {
  /** Fiscal period label, e.g. "Q4 FY2026". */
  period: string;
  gross_margin: number | null;
  operating_margin: number | null;
  net_margin: number | null;
}

/** A row's baseline: `watchlists.seen_at` and `seen_margins`. */
export interface WatchlistBaseline {
  /** ISO instant. */
  seenAt: string;
  seenMargins: MarginSnapshot | null;
}

/** What the company looks like now. */
export interface WatchlistCurrent {
  /** The company's own 10-digit CIK, for filing links. */
  cik: string;
  filings: readonly SecFiling[];
  margins: MarginSnapshot | null;
}

export interface NewFilingFlag {
  kind: "new_filing";
  form: string;
  /** 10-K/A, 10-Q/A or 8-K/A. */
  amendment: boolean;
  filingDate: string;
  acceptanceDateTime: string;
  accessionNumber: string;
  /** sec.gov filing index page. */
  filingUrl: string;
}

export interface MarginMoveFlag {
  kind: "margin_move";
  metric: MarginMetric;
  from: number;
  to: number;
  /** to − from, as a ratio (0.041 = 4.1 percentage points). */
  change: number;
  fromPeriod: string;
  toPeriod: string;
}

export type WatchlistFlag = NewFilingFlag | MarginMoveFlag;

/** Flags since the baseline: new filings (newest first), then margin moves. */
export function watchlistFlags(
  baseline: WatchlistBaseline,
  current: WatchlistCurrent,
): WatchlistFlag[] {
  void baseline;
  void current;
  throw new Error("not implemented");
}

/** The latest fiscal quarter's gross, operating and net margin; null with no quarters. */
export function latestMargins(metrics: CompanyMetrics): MarginSnapshot | null {
  void metrics;
  throw new Error("not implemented");
}

/**
 * The baseline "Mark as seen" (or adding the company) stores. seen_at is the
 * acceptance time of the newest filing that counts, so a filing SEC accepted after
 * the data shown was fetched (cached for hours) still flags later; with no such
 * filing, it is `now`.
 */
export function newBaseline(current: WatchlistCurrent, now: Date): WatchlistBaseline {
  void current;
  void now;
  throw new Error("not implemented");
}
