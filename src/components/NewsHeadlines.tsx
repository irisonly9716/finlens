import type { JSX } from "react";
import type { Headline } from "@/lib/domain/news";
import { listRecentHeadlines } from "@/lib/sources/news-items";
import { createSupabasePublicClient } from "@/lib/sources/supabase-public";

// F5-7 (#18): a company's GDELT headlines, read from `news_items` (written by the
// daily news cron; this component never calls GDELT). Renders nothing when there are
// none; the F5-4 empty state belongs to the section that also shows 8-Ks. Wherever
// headlines appear, "News via the GDELT Project" links to the project (PRD §6).
// No <Suspense>: pages that must work without JavaScript render it in the first
// response.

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
    <section aria-labelledby="news-headlines-heading" className="flex flex-col gap-3">
      <Heading id="news-headlines-heading" className="text-lg font-semibold">
        News headlines
      </Heading>
      <ul className="flex flex-col gap-3">
        {headlines.map((h) => (
          <li key={h.url}>
            <a href={h.url} rel="noopener noreferrer nofollow" className="underline">
              {h.title}
            </a>
            <p className={`text-sm ${MUTED}`}>
              {h.domain} · <time dateTime={h.publishedAt.toISOString()}>{DATE_FORMAT.format(h.publishedAt)}</time>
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

/** Loads one company's recent headlines and renders them; nothing on no rows or errors. */
export async function NewsHeadlines({
  cik,
  heading,
}: {
  cik: string;
  heading?: HeadingLevel;
}): Promise<JSX.Element | null> {
  const client = await createSupabasePublicClient();
  if (client === null) return null;
  // After connection() (in createSupabasePublicClient), so this is request time.
  const result = await listRecentHeadlines(client, cik, new Date());
  if (!result.ok) {
    console.error("News headlines read failed", { cik, reason: result.reason });
    return null;
  }
  return <NewsHeadlineList headlines={result.value} heading={heading} />;
}
