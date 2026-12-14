import { connection } from "next/server";
import type { JSX } from "react";
import { HEADLINE_WINDOW_DAYS, type Headline } from "@/lib/domain/news";
import { RECENT_DAYS, recentEightKs, type EightKEvent } from "@/lib/domain/recent-developments";
import { getCompanyFilings } from "@/lib/sources/submissions";
import {
  CATEGORY_ICONS,
  CATEGORY_LABELS,
  formatFilingDate,
  formLabel,
  itemsLabel,
} from "./filing-format";
import { loadNewsHeadlines, NewsHeadlineList } from "./NewsHeadlines";

// F5 v1 "Recent developments" (#17): the company's 8-K filings of the last 90 days,
// categorized (F5-6), each linked to its filing on sec.gov, then its GDELT headlines
// of the last 30 days (F5-7, #18). No AI summary in v1 (#37).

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
          View filing on sec.gov
          <span className="sr-only">
            : {form} filed {date}
          </span>
        </a>
      </p>
    </li>
  );
}

/**
 * The section's content: the 8-K events, or why there are none (SEC unavailable, or
 * the F5-4 empty state, combined into one message when there are no headlines
 * either), then the headlines (F5-7) when there are any, always with the F5-5
 * disclaimer. `events` is null when SEC couldn't be reached.
 */
export function RecentDevelopmentsList({
  events,
  headlines = [],
}: {
  events: readonly EightKEvent[] | null;
  headlines?: readonly Headline[];
}): JSX.Element {
  let filings: JSX.Element;
  if (events === null) {
    filings = (
      <p role="status" className="mt-3">
        Recent filings from SEC are temporarily unavailable. Please try again in a few minutes.
      </p>
    );
  } else if (events.length === 0 && headlines.length === 0) {
    filings = (
      <p className="mt-3">
        No 8-K filings in the last {RECENT_DAYS} days and no news in the last {HEADLINE_WINDOW_DAYS}{" "}
        days.
      </p>
    );
  } else if (events.length === 0) {
    filings = <p className="mt-3">No 8-K filings in the last {RECENT_DAYS} days.</p>;
  } else {
    filings = (
      <ul aria-label="8-K filings" className="mt-2">
        {events.map((event) => (
          <EventItem key={event.accessionNumber} event={event} />
        ))}
      </ul>
    );
  }
  return (
    <>
      <p className={`mt-1 text-sm ${MUTED}`}>
        Current reports (8-K) filed with the SEC in the last {RECENT_DAYS} days, newest first.
      </p>
      {filings}
      <NewsHeadlineList headlines={headlines} heading="h3" />
      <p className={`mt-3 text-sm ${MUTED}`}>{DISCLAIMER}</p>
    </>
  );
}

/** The 8-K events of the last 90 days, or null when SEC can't be reached (logged). */
async function loadEvents(cik: string, now: Date): Promise<EightKEvent[] | null> {
  try {
    return recentEightKs(await getCompanyFilings(cik), now);
  } catch (error) {
    console.error(`Failed to load SEC submissions for CIK ${cik}`, error);
    return null;
  }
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
  const now = new Date();
  // Both lists are read before rendering, so the F5-4 empty state knows about both.
  // Headlines come from news_items (never GDELT) and are empty on any failure.
  const [events, headlines] = await Promise.all([loadEvents(cik, now), loadNewsHeadlines(cik, now)]);
  return (
    <section aria-labelledby={HEADING_ID} className="mt-10">
      <h2 id={HEADING_ID} className="text-lg font-semibold">
        Recent developments
      </h2>
      <RecentDevelopmentsList events={events} headlines={headlines} />
    </section>
  );
}
