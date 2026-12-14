// F6-2 watchlist change flags: what changed for one company since the user last marked
// it as seen. A new 10-K, 10-Q or 8-K (amendments and 10-KT included, as in F2-5), or
// a gross, operating or net margin of the latest fiscal quarter that moved more than
// 3 percentage points. Pure; no I/O, no clock: `now` is passed in.
import type { CompanyMetrics } from "./company-metrics";
import { STATEMENT_FORMS } from "./restatements";
import type { SecFiling } from "./sec-filing";
import { filingIndexUrl } from "./source-trail";

export type MarginMetric = "gross_margin" | "operating_margin" | "net_margin";

export const MARGIN_METRICS: readonly MarginMetric[] = [
  "gross_margin",
  "operating_margin",
  "net_margin",
];

/** A move flags when it is more than this (3 percentage points), either way. */
export const MARGIN_MOVE_LIMIT = 0.03;

/** Absorbs floating-point error, so a move of exactly 3 pp (0.33 − 0.30) doesn't flag. */
const EPSILON = 1e-9;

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
export function watchlistFlags(baseline: WatchlistBaseline, current: WatchlistCurrent): WatchlistFlag[] {
  return [
    ...newFilings(baseline.seenAt, current),
    ...marginMoves(baseline.seenMargins, current.margins),
  ];
}

/** Filings that count (F2-5 forms), newest acceptance first. */
function countedFilings(filings: readonly SecFiling[]): SecFiling[] {
  return filings
    .filter((f) => STATEMENT_FORMS.includes(f.form) && !Number.isNaN(Date.parse(f.acceptanceDateTime)))
    .sort(
      (a, b) =>
        Date.parse(b.acceptanceDateTime) - Date.parse(a.acceptanceDateTime) ||
        b.accessionNumber.localeCompare(a.accessionNumber),
    );
}

function newFilings(seenAt: string, current: WatchlistCurrent): NewFilingFlag[] {
  const seen = Date.parse(seenAt);
  if (Number.isNaN(seen)) return [];
  return countedFilings(current.filings)
    .filter((f) => Date.parse(f.acceptanceDateTime) > seen)
    .map((f) => ({
      kind: "new_filing",
      form: f.form,
      amendment: f.form.endsWith("/A"),
      filingDate: f.filingDate,
      acceptanceDateTime: f.acceptanceDateTime,
      accessionNumber: f.accessionNumber,
      filingUrl: filingIndexUrl(current.cik, f.accessionNumber),
    }));
}

function marginMoves(seen: MarginSnapshot | null, now: MarginSnapshot | null): MarginMoveFlag[] {
  if (seen === null || now === null) return [];
  return MARGIN_METRICS.flatMap((metric): MarginMoveFlag[] => {
    const from = seen[metric];
    const to = now[metric];
    if (from === null || to === null) return [];
    const change = to - from;
    if (Math.abs(change) <= MARGIN_MOVE_LIMIT + EPSILON) return [];
    return [
      { kind: "margin_move", metric, from, to, change, fromPeriod: seen.period, toPeriod: now.period },
    ];
  });
}

/** The latest fiscal quarter's gross, operating and net margin; null with no quarters. */
export function latestMargins(metrics: CompanyMetrics): MarginSnapshot | null {
  const latest = metrics.quarters[0];
  if (latest === undefined) return null;
  return {
    period: latest.label,
    gross_margin: latest.metrics.gross_margin.value,
    operating_margin: latest.metrics.operating_margin.value,
    net_margin: latest.metrics.net_margin.value,
  };
}

/**
 * The baseline "Mark as seen" (or adding the company) stores. seen_at is the
 * acceptance time of the newest filing that counts, so a filing SEC accepted after
 * the data shown was fetched (cached for hours) still flags later; with no such
 * filing, it is `now`.
 */
export function newBaseline(current: WatchlistCurrent, now: Date): WatchlistBaseline {
  const newest = countedFilings(current.filings)[0];
  return {
    seenAt: newest === undefined ? now.toISOString() : newest.acceptanceDateTime,
    seenMargins: current.margins,
  };
}
