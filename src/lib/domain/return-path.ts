// F6-1 (#16): where to send a user after signing in or changing their watchlist.
// The `next` / `returnTo` value comes from a URL or a hidden form field, so it is
// untrusted: only a same-site path is accepted (no open redirect). Pure, no I/O.

/**
 * `raw` if it is a safe same-site path (starts with one "/", no scheme, no host, no
 * backslash or control characters, not a sign-in/sign-up page), otherwise `fallback`.
 * A valid path is returned unchanged, query and hash included.
 */
export function safeReturnPath(raw: unknown, fallback = "/watchlist"): string {
  void raw;
  void fallback;
  throw new Error("not implemented: F6-1");
}
