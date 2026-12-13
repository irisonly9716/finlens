// F6-1 (#16): validation of the sign-up, sign-in and watchlist forms, and the error
// codes the auth actions put in the URL (`/sign-in?error=<code>`). The URL carries
// only a code, never the email or password; the page turns the code into a message.
// Pure, no I/O. Raw input is `Object.fromEntries(formData)`: values are strings or
// Files, or missing.

export type AuthErrorCode =
  | "invalid_email"
  | "missing_password"
  | "password_too_short"
  | "password_too_long"
  | "invalid_credentials"
  | "user_already_exists"
  | "weak_password"
  | "email_not_confirmed"
  | "rate_limited"
  | "unexpected";

export type ParseResult<T, E extends string> = { ok: true; value: T } | { ok: false; error: E };

export interface Credentials {
  email: string;
  password: string;
}

export interface WatchlistForm {
  cik: string;
  returnTo: string;
}

/** Minimum password length for sign-up, in Unicode code points. */
export const PASSWORD_MIN_CHARS = 8;
/** bcrypt's input limit: the UTF-8 byte length of a sign-up password may not exceed it. */
export const PASSWORD_MAX_BYTES = 72;

/**
 * Sign-up form: email trimmed and valid (≤ 254 characters); password at least
 * PASSWORD_MIN_CHARS code points and at most PASSWORD_MAX_BYTES UTF-8 bytes, not
 * trimmed. The email is checked first.
 */
export function parseSignUp(
  raw: Readonly<Record<string, unknown>>,
): ParseResult<Credentials, AuthErrorCode> {
  void raw;
  throw new Error("not implemented: F6-1");
}

/** Sign-in form: same email rule; the password only has to be non-empty. */
export function parseSignIn(
  raw: Readonly<Record<string, unknown>>,
): ParseResult<Credentials, AuthErrorCode> {
  void raw;
  throw new Error("not implemented: F6-1");
}

/**
 * Add/remove form: `cik` must be exactly 10 ASCII digits; `returnTo` goes through
 * safeReturnPath (fallback /watchlist). Existence in the SEC index is checked by the
 * action, not here.
 */
export function parseWatchlistForm(
  raw: Readonly<Record<string, unknown>>,
): ParseResult<WatchlistForm, "invalid_company"> {
  void raw;
  throw new Error("not implemented: F6-1");
}

/** Our URL error code for a Supabase Auth error code (`AuthError.code`). */
export function authErrorCode(supabaseCode: string | undefined): AuthErrorCode {
  void supabaseCode;
  throw new Error("not implemented: F6-1");
}

/**
 * The message for a `?error=` value, or null when it is missing or not one of our
 * codes (the page never shows text taken from the URL).
 */
export function authErrorMessage(raw: unknown): string | null {
  void raw;
  throw new Error("not implemented: F6-1");
}
