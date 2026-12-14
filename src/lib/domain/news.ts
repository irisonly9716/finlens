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

export const MAX_HEADLINES = 10;
export const HEADLINE_WINDOW_DAYS = 30;
const WINDOW_MS = HEADLINE_WINDOW_DAYS * 24 * 60 * 60 * 1000;
/** news_items.title check: 1–500 characters. */
const MAX_TITLE_LENGTH = 500;

/** Corporate suffixes, lowercase without dots ("N.A." → "na"). */
const SUFFIXES: ReadonlySet<string> = new Set([
  "inc",
  "incorporated",
  "corp",
  "corporation",
  "co",
  "cos",
  "company",
  "companies",
  "holdings",
  "holding",
  "group",
  "plc",
  "ltd",
  "limited",
  "na",
  "lp",
  "llp",
  "llc",
  "sa",
  "nv",
  "ag",
  "se",
]);

/** A trailing state tag: "/DE", " /DE/", "/MN". */
const STATE_TAG = /\s*\/[A-Za-z]+\/?$/;

function isSuffix(token: string): boolean {
  return token === "&" || SUFFIXES.has(token.toLowerCase().replace(/\./g, ""));
}

/**
 * The SEC company name without trailing corporate suffixes, state tags, commas and
 * trailing dots, keeping the SEC's case: "Apple Inc." → "Apple",
 * "JPMORGAN CHASE & CO" → "JPMORGAN CHASE".
 */
export function newsName(secTitle: string): NewsNameResult {
  let tokens = secTitle.replace(/,/g, " ").trim().split(/\s+/);
  let previous = "";
  let current = tokens.join(" ");
  while (current !== previous) {
    previous = current;
    tokens = current.replace(STATE_TAG, "").split(/\s+/);
    while (tokens.length > 0 && isSuffix(tokens[tokens.length - 1] ?? "")) tokens.pop();
    current = tokens.join(" ").replace(/\.+$/, "").trim();
  }
  if (!/[\p{L}\p{N}]/u.test(current)) return { name: null, reason: "no_name" };
  return { name: current };
}

const SEEN_DATE = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/;

/** GDELT's `seendate` ("20261211T143000Z", UTC) as a Date, or null when invalid. */
export function parseSeenDate(seendate: string): Date | null {
  const match = SEEN_DATE.exec(seendate);
  if (match === null) return null;
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  const roundTrips =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    date.getUTCHours() === hour &&
    date.getUTCMinutes() === minute &&
    date.getUTCSeconds() === second;
  return roundTrips ? date : null;
}

/** Whole-word, case-insensitive match of `name`, any run of whitespace between words. */
function namePattern(name: string): RegExp | null {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((word) => word !== "");
  if (words.length === 0) return null;
  const phrase = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}])${phrase}(?![\\p{L}\\p{N}])`, "iu");
}

/** The URL's hostname when it starts with http:// or https:// (news_items.url check). */
function httpHost(url: string): string | null {
  if (!/^https?:\/\//.test(url)) return null;
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

/**
 * Articles whose titles contain `name` as a whole word or phrase, published between
 * `now` − 30 days and `now`, newest first (equal times keep the input order), one per
 * URL (its newest copy), at most 10.
 */
export function selectHeadlines(articles: readonly NewsArticle[], name: string, now: Date): Headline[] {
  const pattern = namePattern(name);
  if (pattern === null) return [];
  const to = now.getTime();
  const from = to - WINDOW_MS;

  const candidates: Headline[] = [];
  for (const article of articles) {
    const title = article.title.trim();
    if (title.length === 0 || title.length > MAX_TITLE_LENGTH) continue;
    const host = httpHost(article.url);
    if (host === null) continue;
    const publishedAt = parseSeenDate(article.seendate);
    if (publishedAt === null) continue;
    const time = publishedAt.getTime();
    if (time < from || time > to) continue;
    if (!pattern.test(title)) continue;
    const domain = article.domain.trim();
    candidates.push({ url: article.url, title, domain: domain === "" ? host : domain, publishedAt });
  }

  // Array.prototype.sort is stable, so equal times keep the input order.
  candidates.sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
  const seen = new Set<string>();
  const headlines: Headline[] = [];
  for (const headline of candidates) {
    if (seen.has(headline.url)) continue;
    seen.add(headline.url);
    headlines.push(headline);
    if (headlines.length === MAX_HEADLINES) break;
  }
  return headlines;
}
