import Link from "next/link";
import type { JSX } from "react";
import type { MetricsPeriod } from "@/lib/domain/company-metrics";
import type { MetricResult } from "@/lib/domain/metrics";
import { sourcePagePath } from "@/lib/domain/source-trail";
import {
  formatUsdMillions,
  formatValue,
  isDerivedQ4,
  METRIC_ROWS,
  reasonText,
  UNIT_SUFFIX,
  type MetricUnit,
} from "./metric-format";

export const UNITS_NOTE = "USD millions ($M); margins in %; debt-to-equity as a ratio (×)";

const MUTED = "text-zinc-600 dark:text-zinc-400";

function FlagIcon(): JSX.Element {
  // Decorative: the text next to it carries the meaning (not color or icon alone).
  return (
    <span aria-hidden="true" className="mr-1">
      ⚠
    </span>
  );
}

const VALUE_LINK =
  "underline decoration-zinc-400 underline-offset-2 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2";

interface CellProps {
  result: MetricResult;
  unit: MetricUnit;
  /** Row label and period label, for the link's accessible name. */
  metricLabel: string;
  periodLabel: string;
  /** Source page path (F3); no link when absent. */
  href?: string;
}

function Cell({ result, unit, metricLabel, periodLabel, href }: CellProps): JSX.Element {
  if (result.value === null) {
    return (
      <td className="px-3 py-2 text-right">
        <span>—</span>
        <span className={`block text-xs ${MUTED}`}>{reasonText(result.reason)}</span>
      </td>
    );
  }
  const text = formatValue(result.value, unit);
  return (
    <td className="px-3 py-2 text-right tabular-nums">
      {href === undefined ? (
        text
      ) : (
        // The link wraps only the digits; its name contains all of its visible text
        // (WCAG 2.5.3). prefetch off: the company page has up to 108 source links.
        <Link
          href={href}
          prefetch={false}
          aria-label={`${metricLabel}, ${periodLabel}: ${text}${unit === "usd_millions" ? " $M" : ""}, view source`}
          className={VALUE_LINK}
        >
          {text}
        </Link>
      )}
      {isDerivedQ4(result) && (
        <span className={`block text-xs ${MUTED}`}>derived</span>
      )}
    </td>
  );
}

function FlagNotes({ periods }: { periods: readonly MetricsPeriod[] }): JSX.Element | null {
  const flagged = periods.flatMap(({ label, qualityCheck: c }) =>
    c.checked && c.flagged ? [{ label, check: c }] : [],
  );
  if (flagged.length === 0) return null;
  return (
    <ul aria-label="Data-quality flags" className="mt-3 space-y-1 text-sm">
      {flagged.map(({ label, check }) => (
        <li key={label}>
          <FlagIcon />
          <strong>Data-quality flag, {label}:</strong> revenue − cost of revenue − gross profit
          = {formatUsdMillions(check.difference)} $M, more than 0.5% of revenue (
          {formatUsdMillions(check.limit)} $M).
        </li>
      ))}
    </ul>
  );
}

/**
 * One table of canonical metrics, a column per period (newest first). Missing values
 * show "—" with the reason in words, derived Q4 values say "derived", and F2-6 flags
 * show an icon and text. Scrolls inside its own container on narrow screens. With a
 * `ticker`, every shown value links to its source page (F3).
 */
export function MetricsTable({
  id,
  title,
  periods,
  ticker,
}: {
  id: string;
  title: string;
  periods: readonly MetricsPeriod[];
  /** SEC ticker of the company; when given, values link to their source pages. */
  ticker?: string;
}): JSX.Element {
  const captionId = `${id}-caption`;
  return (
    <section className="mt-8 min-w-0">
      {/* Focusable so keyboard users can scroll the table sideways. */}
      <div
        role="region"
        aria-labelledby={captionId}
        tabIndex={0}
        className="overflow-x-auto rounded border border-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 dark:border-zinc-800"
      >
        <table className="w-full border-collapse whitespace-nowrap text-sm">
          <caption id={captionId} className="px-3 py-2 text-left">
            <span className="block text-lg font-semibold">{title}</span>
            <span className={`block text-sm ${MUTED}`}>{UNITS_NOTE}</span>
          </caption>
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-800">
              <th scope="col" className="px-3 py-2 text-left font-medium">
                Metric
              </th>
              {periods.map(({ key, label, qualityCheck }) => (
                <th key={key} scope="col" className="px-3 py-2 text-right font-medium">
                  {label}
                  {qualityCheck.flagged && (
                    <span className="block text-xs font-normal">
                      <FlagIcon />
                      Data-quality flag
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {METRIC_ROWS.map(({ metric, label, unit }) => (
              <tr key={metric} className="border-b border-zinc-100 last:border-0 dark:border-zinc-900">
                <th scope="row" className="px-3 py-2 text-left font-normal">
                  {label} ({UNIT_SUFFIX[unit]})
                </th>
                {periods.map((period) => (
                  <Cell
                    key={period.key}
                    result={period.metrics[metric]}
                    unit={unit}
                    metricLabel={label}
                    periodLabel={period.label}
                    href={ticker === undefined ? undefined : sourcePagePath(ticker, period.key, metric)}
                  />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <FlagNotes periods={periods} />
    </section>
  );
}
