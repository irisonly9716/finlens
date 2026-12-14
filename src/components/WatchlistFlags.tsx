import type { JSX } from "react";
import type { MarginMoveFlag, NewFilingFlag, WatchlistFlag } from "@/lib/domain/watchlist-flags";
import { formatPercent } from "./metric-format";
import { formatFilingDate, formatPointChange, formLabel, MARGIN_LABELS } from "./filing-format";

// F6-2 change flags of one watchlist row, each with an icon and text (never color
// alone): "New 8-K filed Dec 11, 2026" (linked to the filing on sec.gov) and
// "Net margin ▲ 4.1 pp".

const MUTED = "text-zinc-600 dark:text-zinc-400";

/** At most this many new filings are listed per row; the rest are counted. */
export const MAX_FILING_FLAGS = 5;

function FilingFlag({ flag }: { flag: NewFilingFlag }): JSX.Element {
  return (
    <li>
      <span aria-hidden="true" className="mr-1">
        📄
      </span>
      <a href={flag.filingUrl} className="underline" rel="noreferrer">
        New {formLabel(flag.form, flag.amendment)} filed {formatFilingDate(flag.filingDate)}
      </a>
    </li>
  );
}

function MarginFlag({ flag }: { flag: MarginMoveFlag }): JSX.Element {
  const up = flag.change > 0;
  return (
    <li>
      {MARGIN_LABELS[flag.metric]} <span aria-hidden="true">{up ? "▲" : "▼"}</span>
      <span className="sr-only">{up ? "up" : "down"}</span> {formatPointChange(flag.change)}{" "}
      <span className={MUTED}>
        ({formatPercent(flag.from)} in {flag.fromPeriod} → {formatPercent(flag.to)} in {flag.toPeriod})
      </span>
    </li>
  );
}

/**
 * The flags of one row, or "No changes". `flags` null means the company's SEC data
 * couldn't be loaded. Without a margin baseline, a note says margins are tracked from
 * the next "Mark as seen".
 */
export function WatchlistFlags({
  flags,
  label,
  hasMarginBaseline,
}: {
  flags: readonly WatchlistFlag[] | null;
  /** Names the list for screen readers, e.g. "Changes for AAPL". */
  label: string;
  hasMarginBaseline: boolean;
}): JSX.Element {
  if (flags === null) {
    return <p className={MUTED}>Changes unavailable: SEC data couldn&apos;t be loaded.</p>;
  }
  const filings = flags.filter((f): f is NewFilingFlag => f.kind === "new_filing");
  const margins = flags.filter((f): f is MarginMoveFlag => f.kind === "margin_move");
  const hidden = filings.length - MAX_FILING_FLAGS;
  return (
    <div className="space-y-1">
      {flags.length === 0 ? (
        <p>No changes since you marked it as seen.</p>
      ) : (
        <ul aria-label={label} className="space-y-1">
          {filings.slice(0, MAX_FILING_FLAGS).map((flag) => (
            <FilingFlag key={flag.accessionNumber} flag={flag} />
          ))}
          {hidden > 0 && (
            <li className={MUTED}>
              and {hidden} more new {hidden === 1 ? "filing" : "filings"}
            </li>
          )}
          {margins.map((flag) => (
            <MarginFlag key={flag.metric} flag={flag} />
          ))}
        </ul>
      )}
      {!hasMarginBaseline && (
        <p className={`text-xs ${MUTED}`}>
          Margin changes are tracked from the next &ldquo;Mark as seen&rdquo;.
        </p>
      )}
    </div>
  );
}
