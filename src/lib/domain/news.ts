// F5-7: GDELT news headlines for one company. The daily news job (#18) turns the SEC
// company name into a short name for the GDELT query, then keeps the articles whose
// titles name the company, from the last 30 days, newest first, at most 10.
// Pure; no I/O, no clock (`now` is an argument).

/** One article from a GDELT DOC 2.0 `artlist` response, validated by the adapter. */
export interface NewsArticle {
  url: string;
  title: string;
  /** Publisher domain, e.g. "reuters.com"; may be empty. */
  domain: string;
  /** GDELT's `seendate`, e.g. "20261211T143000Z" (UTC). */
  seendate: string;
}

/** A headline as stored and shown: headline, publisher domain, URL and publish time. */
export interface Headline {
  url: string;
  title: string;
  domain: string;
  publishedAt: Date;
}

export type NewsNameResult = { name: string; reason?: never } | { name: null; reason: "no_name" };

/** The SEC company name without corporate suffixes: "Apple Inc." → "Apple". */
export function newsName(secTitle: string): NewsNameResult {
  void secTitle;
  throw new Error("not implemented: F5-7");
}

/** GDELT's `seendate` ("20261211T143000Z", UTC) as a Date, or null when invalid. */
export function parseSeenDate(seendate: string): Date | null {
  void seendate;
  throw new Error("not implemented: F5-7");
}

/** Articles naming the company from the last 30 days, newest first, deduped, at most 10. */
export function selectHeadlines(
  articles: readonly NewsArticle[],
  name: string,
  now: Date,
): Headline[] {
  void articles;
  void name;
  void now;
  throw new Error("not implemented: F5-7");
}
