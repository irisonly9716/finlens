import { connection } from "next/server";
import type { JSX } from "react";
import { RECENT_DAYS, recentEightKs, type EightKEvent } from "@/lib/domain/recent-developments";
import { getCompanyFilings } from "@/lib/sources/submissions";
import {
  CATEGORY_ICONS,
  CATEGORY_LABELS,
  formatFilingDate,
  formLabel,
  itemsLabel,
} from "./filing-format";

// F5 v1 "Recent developments" (#17): the company's 8-K filings of the last 90 days,
// categorized (F5-6), each linked to its filing on sec.gov. No AI summary in v1 (#37).

export const DISCLAIMER = "For informational purposes only. Not investment advice.";

const MUTED = "text-zinc-600 dark:text-zinc-400";
const HEADING_ID = "recent-developments";

function EventItem({ event }: { event: EightKEvent }): JSX.Element {
  const date = formatFilingDate(event.filingDate);
  const form = formLabel(event.form, event.amendment);
  return (
    <li className="border-b border-zinc-200 py-3 last:border-b-0 dark:border-zinc-800">
      <p className="font-medium">
        <time dateTime={event.filingDate}>{date}</time> · {form}
      </p>
      <ul aria-label="Categories" className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {event.categories.map((category) => (
          <li key={category}>
            <span aria-hidden="true" className="mr-1">
              {CATEGORY_ICONS[category]}
            </span>
            {CATEGORY_LABELS[category]}
          </li>
        ))}
        {event.severity === "high" && (
          <li className="font-semibold">
            <span aria-hidden="true" className="mr-1">
              ⚠
            </span>
            High severity
          </li>
        )}
      </ul>
      <p className={`mt-1 text-sm ${MUTED}`}>{itemsLabel(event.items)}</p>
      <p className="mt-1 text-sm">
        <a href={event.filingUrl} className="underline" rel="noreferrer">
          View filing on sec.gov<span className="sr-only">: {form} filed {date}</span>
        </a>
      </p>
    </li>
  );
}

/**
 * The section's content for a list of events: the events, or the F5-4 empty state,
 * always with the F5-5 disclaimer.
 */
export function RecentDevelopmentsList({ events }: { events: readonly EightKEvent[] }): JSX.Element {
  return (
    <>
      <p className={`mt-1 text-sm ${MUTED}`}>
        Current reports (8-K) filed with the SEC in the last {RECENT_DAYS} days, newest first.
      </p>
      {events.length === 0 ? (
        <p className="mt-3">No 8-K filings in the last {RECENT_DAYS} days.</p>
      ) : (
        <ul aria-label="8-K filings" className="mt-2">
          {events.map((event) => (
            <EventItem key={event.accessionNumber} event={event} />
          ))}
        </ul>
      )}
      <p className={`mt-3 text-sm ${MUTED}`}>{DISCLAIMER}</p>
    </>
  );
}

/**
 * The company page's Recent developments section. Server-rendered without Suspense
 * (the company page must work without JavaScript); connection() moves the clock read
 * to request time under Cache Components, as in createSupabaseServerClient.
 */
export async function RecentDevelopments({ cik }: { cik: string }): Promise<JSX.Element> {
  // Outside the try: during the prerender pass connection() rejects on purpose, and
  // Next must see that, not an error state.
  await connection();
  let events: EightKEvent[] | null;
  try {
    events = recentEightKs(await getCompanyFilings(cik), new Date());
  } catch (error) {
    console.error(`Failed to load SEC submissions for CIK ${cik}`, error);
    events = null;
  }
  return (
    <section aria-labelledby={HEADING_ID} className="mt-10">
      <h2 id={HEADING_ID} className="text-lg font-semibold">
        Recent developments
      </h2>
      {events === null ? (
        <>
          <p role="status" className="mt-3">
            Recent filings from SEC are temporarily unavailable. Please try again in a few minutes.
          </p>
          <p className={`mt-3 text-sm ${MUTED}`}>{DISCLAIMER}</p>
        </>
      ) : (
        <RecentDevelopmentsList events={events} />
      )}
    </section>
  );
}
