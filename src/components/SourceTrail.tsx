import type { JSX } from "react";
import type { InputSource, SourceFact, SourceTrail } from "@/lib/domain/source-trail";
import {
  factDates,
  formatUsdMillions,
  formulaInWords,
  nameInWords,
  reasonText,
} from "./metric-format";

const MUTED = "text-zinc-600 dark:text-zinc-400";
const LINK =
  "underline underline-offset-2 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 dark:hover:text-white";

/** One XBRL fact: where a reported number came from (F3-1). */
function FactBlock({ fact, title }: { fact: SourceFact; title?: string }): JSX.Element {
  return (
    <div className="mt-2 rounded border border-zinc-200 p-3 dark:border-zinc-800">
      {title && <p className="mb-1 font-medium">{title}</p>}
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className={MUTED}>Value</dt>
        <dd className="tabular-nums">{formatUsdMillions(fact.value)} $M</dd>
        <dt className={MUTED}>Form</dt>
        <dd>{fact.form}</dd>
        <dt className={MUTED}>Fiscal period</dt>
        <dd>
          {fact.periodLabel} ({factDates(fact.start, fact.end)})
        </dd>
        <dt className={MUTED}>Filed</dt>
        <dd>{fact.filed}</dd>
        <dt className={MUTED}>Concept</dt>
        <dd className="break-all font-mono">
          us-gaap:{fact.concept}
          {fact.viaOverride && <span className="ml-2 font-sans">(via admin override)</span>}
        </dd>
        <dt className={MUTED}>Accession</dt>
        <dd className="font-mono">{fact.accession}</dd>
      </dl>
      <p className="mt-2 text-sm">
        <a href={fact.filingUrl} className={LINK}>
          Open filing {fact.accession} on sec.gov
        </a>
      </p>
    </div>
  );
}

function SourceItem({ source }: { source: InputSource }): JSX.Element {
  const name = nameInWords(source.name);
  switch (source.kind) {
    case "reported":
      return (
        <li>
          <h3 className="font-semibold">
            {name}: <span className="tabular-nums">{formatUsdMillions(source.value)} $M</span>
          </h3>
          <FactBlock fact={source.fact} />
        </li>
      );
    case "derived_q4":
      return (
        <li>
          <h3 className="font-semibold">
            {name}: <span className="tabular-nums">{formatUsdMillions(source.value)} $M</span>{" "}
            <span className={`font-normal ${MUTED}`}>derived</span>
          </h3>
          <p className="text-sm">Q4 = {source.formula}: not reported on its own, so derived from:</p>
          <FactBlock fact={source.fy} title="FY (full fiscal year)" />
          <FactBlock fact={source.ytd9m} title="9M YTD (first nine months)" />
        </li>
      );
    case "computed":
      return (
        <li>
          <h3 className="font-semibold">
            {name}:{" "}
            {source.value === null ? (
              <span>— {source.reason ? reasonText(source.reason) : "no data"}</span>
            ) : (
              <span className="tabular-nums">{formatUsdMillions(source.value)} $M</span>
            )}
          </h3>
          {source.formula && (
            <p className="text-sm">
              {name} = {formulaInWords(source.formula)}
            </p>
          )}
          {source.inputs.length > 0 && <SourceList sources={source.inputs} nested />}
        </li>
      );
    case "missing":
      return (
        <li>
          <h3 className="font-semibold">
            {name}: <span>— no data</span>
          </h3>
          <p className={`text-sm ${MUTED}`}>No value is reported for this period.</p>
        </li>
      );
  }
}

function SourceList({
  sources,
  nested = false,
}: {
  sources: readonly InputSource[];
  nested?: boolean;
}): JSX.Element {
  return (
    <ol
      aria-label={nested ? undefined : "Sources"}
      className={nested ? "mt-2 space-y-3 border-l-2 border-zinc-200 pl-4 dark:border-zinc-800" : "mt-4 space-y-6"}
    >
      {sources.map((source) => (
        <SourceItem key={source.name} source={source} />
      ))}
    </ol>
  );
}

/**
 * Where one number came from: the formula of a derived number (F3-2) and the filing
 * facts behind each input (F3-1). A missing value has no source link of its own.
 */
export function SourceTrailView({ trail }: { trail: SourceTrail }): JSX.Element {
  return (
    <section aria-labelledby="sources-heading" className="mt-8">
      <h2 id="sources-heading" className="text-lg font-semibold">
        Where this number comes from
      </h2>
      {trail.formula && (
        <p className="mt-2">
          Formula: <strong>{formulaInWords(trail.formula)}</strong>
        </p>
      )}
      {trail.sources.length === 0 ? (
        <p className="mt-2">
          No source: SEC companyfacts has no value for this metric and period.
        </p>
      ) : (
        <SourceList sources={trail.sources} />
      )}
    </section>
  );
}
