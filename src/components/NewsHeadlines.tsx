import type { JSX } from "react";
import { HEADLINE_WINDOW_DAYS, type Headline } from "@/lib/domain/news";
import { listRecentHeadlines } from "@/lib/sources/news-items";
import { createSupabasePublicClient } from "@/lib/sources/supabase-public";

// F5-7 (#18): a company's GDELT headlines, read from `news_items` (written by the
// daily news cron; pages never call GDELT). RecentDevelopments loads them with
// loadNewsHeadlines, so it knows both lists before choosing the F5-4 empty state, and
// renders NewsHeadlineList. Wherever headlines appear, "News via the GDELT Project"
// links to the project (PRD §6).

export const GDELT_PROJECT_URL = "https://www.gdeltproject.org/";

const MUTED = "text-zinc-600 dark:text-zinc-400";

const DATE_FORMAT = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

type HeadingLevel = "h2" | "h3";

/** The headline list with its attribution; nothing when `headlines` is empty. */
export function NewsHeadlineList({
  headlines,
  heading: Heading = "h2",
}: {
  headlines: readonly Headline[];
  heading?: HeadingLevel;
}): JSX.Element | null {
  if (headlines.length === 0) return null;
  return (
    <section aria-labelledby="news-headlines-heading" className="mt-6 flex flex-col gap-3">
      <div>
        <Heading id="news-headlines-heading" className="text-base font-semibold">
          News headlines
        </Heading>
        <p className={`mt-1 text-sm ${MUTED}`}>
          Headlines from the last {HEADLINE_WINDOW_DAYS} days that name the company, newest first.
        </p>
      </div>
      <ul aria-label="News headlines" className="flex flex-col gap-3">
        {headlines.map((h) => (
          <li key={h.url}>
            <a href={h.url} rel="noopener noreferrer nofollow" className="underline">
              {h.title}
            </a>
            <p className={`text-sm ${MUTED}`}>
              {h.domain} ·{" "}
              <time dateTime={h.publishedAt.toISOString()}>{DATE_FORMAT.format(h.publishedAt)}</time>
            </p>
          </li>
        ))}
      </ul>
      <p className={`text-sm ${MUTED}`}>
        News via{" "}
        <a href={GDELT_PROJECT_URL} rel="noopener noreferrer" className="underline">
          the GDELT Project
        </a>
      </p>
    </section>
  );
}

/**
 * One company's headlines from the last 30 days, newest first, at most 10; empty when
 * Supabase isn't configured or the read fails (logged), so the page still renders.
 * Calls connection() (through createSupabasePublicClient) before reading, so `now`
 * must be a request-time clock read.
 */
export async function loadNewsHeadlines(cik: string, now: Date): Promise<Headline[]> {
  const client = await createSupabasePublicClient();
  if (client === null) return [];
  try {
    const result = await listRecentHeadlines(client, cik, now);
    if (result.ok) return result.value;
    console.error("News headlines read failed", { cik, reason: result.reason });
  } catch (error) {
    console.error("News headlines read failed", { cik, error });
  }
  return [];
}
