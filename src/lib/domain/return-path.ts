// F6-1 (#16): where to send a user after signing in or changing their watchlist.
// The `next` / `returnTo` value comes from a URL or a hidden form field, so it is
// untrusted: only a same-site path is accepted (no open redirect). Pure, no I/O.

const MAX_LENGTH = 512;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const AUTH_PAGES = new Set(["/sign-in", "/sign-up"]);

/**
 * `raw` if it is a safe same-site path (starts with one "/", no scheme, no host, no
 * backslash or control characters, not a sign-in/sign-up page), otherwise `fallback`.
 * A valid path is returned unchanged, query and hash included.
 */
export function safeReturnPath(raw: unknown, fallback = "/watchlist"): string {
  if (typeof raw !== "string") return fallback;
  if (raw.length === 0 || raw.length > MAX_LENGTH) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//")) return fallback;
  if (raw.includes("\\") || CONTROL_CHARS.test(raw)) return fallback;

  // A percent-encoded "/" or "\" right after the leading "/" could become "//" if
  // anything decodes the path later. A malformed escape is rejected outright.
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return fallback;
  }
  if (decoded.startsWith("//") || decoded.startsWith("/\\")) return fallback;

  const pathname = raw.split(/[?#]/, 1)[0];
  if (AUTH_PAGES.has(pathname)) return fallback;

  return raw;
}
