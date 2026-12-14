import "server-only";
import { z } from "zod";
import type { NewsArticle } from "@/lib/domain/news";

// GDELT DOC 2.0 API adapter (F5-7, #18; PRD §7.1). Called only by the daily news cron
// (src/app/api/cron/news/route.ts), never on a page view: GDELT allows about one
// request per 5 seconds and answers HTTP 429 with a plain-text notice when busy.
// Parameters per the DOC 2.0 docs (blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/):
// mode=ArtList, format=JSON, maxrecords up to 250, timespan "30d", sort=DateDesc.
// Every failure is soft (a result, never a throw), so one company can't stop the job.

export const GDELT_DOC_API = "https://api.gdeltproject.org/api/v2/doc/doc";

/**
 * GDELT matches the phrase anywhere in the article text, so most of the newest
 * articles don't name the company in their title (see the fixture in
 * src/lib/domain/__fixtures__/gdelt-artlist-apple.json). Ask for the maximum and let
 * selectHeadlines keep the titles that do.
 */
export const GDELT_MAX_RECORDS = 250;

/** No contact details: GDELT needs no key, and the request carries nothing personal. */
const USER_AGENT = "FinLens/0.1 (news headlines; +https://finlens-mauve.vercel.app)";

/** Abort a request that takes longer than this. */
export const GDELT_TIMEOUT_MS = 15_000;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type GdeltFailure =
  | "rate_limited"
  | `http_${number}`
  | "network_error"
  | `network_error:${string}`
  | "timeout"
  | "empty_body"
  | "not_json"
  | "invalid_response";

export type GdeltResult = { ok: true; articles: NewsArticle[] } | { ok: false; reason: GdeltFailure };

/** The artlist URL for an exact-phrase query in English sources over the last 30 days. */
export function gdeltArtlistUrl(name: string): string {
  // Quotes make the phrase exact; a quote inside the name would end it early.
  const phrase = name.replace(/"/g, " ").trim();
  const params: [string, string][] = [
    ["query", `"${phrase}" sourcelang:english`],
    ["mode", "artlist"],
    ["format", "json"],
    ["maxrecords", String(GDELT_MAX_RECORDS)],
    ["timespan", "30d"],
    ["sort", "datedesc"],
  ];
  // encodeURIComponent writes spaces as %20 (URLSearchParams would write "+").
  const query = params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  return `${GDELT_DOC_API}?${query}`;
}

// The outer shape is checked first; each article is then checked on its own, so one
// malformed article is dropped instead of failing the company. GDELT answers `{}`
// when nothing matches.
const responseSchema = z.object({ articles: z.array(z.unknown()).optional() });
const articleSchema = z.object({
  url: z.string(),
  title: z.string(),
  domain: z.string().optional(),
  seendate: z.string(),
});

/** Articles from one artlist response body, or why it isn't one. */
export function parseArtlist(body: string): GdeltResult {
  if (body.trim() === "") return { ok: false, reason: "empty_body" };
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return { ok: false, reason: "not_json" };
  }
  const parsed = responseSchema.safeParse(json);
  if (!parsed.success) return { ok: false, reason: "invalid_response" };
  const articles: NewsArticle[] = [];
  for (const raw of parsed.data.articles ?? []) {
    const article = articleSchema.safeParse(raw);
    if (!article.success) continue;
    const { url, title, domain, seendate } = article.data;
    articles.push({ url, title, domain: domain ?? "", seendate });
  }
  return { ok: true, articles };
}

/** One GDELT request for `name` (a short name from newsName). Never throws. */
export async function fetchGdeltArticles(
  name: string,
  fetchImpl: FetchLike = fetch,
  timeoutMs: number = GDELT_TIMEOUT_MS,
): Promise<GdeltResult> {
  let response: Response;
  let body: string;
  try {
    response = await fetchImpl(gdeltArtlistUrl(name), {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (response.status === 429) return { ok: false, reason: "rate_limited" };
    if (!response.ok) return { ok: false, reason: `http_${response.status}` };
    body = await response.text();
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError";
    return { ok: false, reason: timedOut ? "timeout" : networkFailure(error) };
  }
  return parseArtlist(body);
}

/**
 * "network_error", with the system error code when fetch reports one as its cause
 * (e.g. "network_error:ECONNRESET" when GDELT drops the connection), so the cron's
 * summary says how the request failed.
 */
function networkFailure(error: unknown): GdeltFailure {
  const cause: unknown =
    typeof error === "object" && error !== null ? (error as { cause?: unknown }).cause : undefined;
  const code: unknown =
    typeof cause === "object" && cause !== null ? (cause as { code?: unknown }).code : undefined;
  return typeof code === "string" && /^[A-Z0-9_]{1,40}$/.test(code)
    ? `network_error:${code}`
    : "network_error";
}
