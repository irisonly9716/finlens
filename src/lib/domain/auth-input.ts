// F6-1 (#16): validation of the sign-up, sign-in and watchlist forms, and the error
// codes the auth actions put in the URL (`/sign-in?error=<code>`). The URL carries
// only a code, never the email or password; the page turns the code into a message.
// Pure, no I/O. Raw input is `Object.fromEntries(formData)`: values are strings or
// Files, or missing.

import { z } from "zod";
import { safeReturnPath } from "./return-path";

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

const MAX_EMAIL_LENGTH = 254;
const emailSchema = z.string().trim().max(MAX_EMAIL_LENGTH).pipe(z.email());
const cikSchema = z.string().regex(/^[0-9]{10}$/);
const utf8 = new TextEncoder();

function parseEmail(raw: unknown): string | null {
  const parsed = emailSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** Supabase Auth `AuthError.code` → our URL code; anything else is "unexpected". */
const SUPABASE_CODES: ReadonlyMap<string, AuthErrorCode> = new Map([
  ["invalid_credentials", "invalid_credentials"],
  ["user_already_exists", "user_already_exists"],
  ["email_exists", "user_already_exists"],
  ["weak_password", "weak_password"],
  ["email_not_confirmed", "email_not_confirmed"],
  ["over_request_rate_limit", "rate_limited"],
  ["over_email_send_rate_limit", "rate_limited"],
  ["email_address_invalid", "invalid_email"],
]);

// Typed as a Record so every code must have a message; looked up through a Map so
// "toString" or "__proto__" from the URL finds nothing.
const MESSAGE_TEXT: Record<AuthErrorCode, string> = {
  invalid_email: "Enter a valid email address.",
  missing_password: "Enter your password.",
  password_too_short: `Use a password with at least ${PASSWORD_MIN_CHARS} characters.`,
  password_too_long: "That password is too long. Use a shorter one.",
  invalid_credentials: "Email or password is incorrect.",
  user_already_exists: "An account with this email already exists. Sign in instead.",
  weak_password: "That password is too weak. Choose a longer or less common one.",
  email_not_confirmed: "This account's email address hasn't been confirmed yet.",
  rate_limited: "Too many attempts. Wait a few minutes and try again.",
  unexpected: "Something went wrong. Please try again.",
};
const MESSAGES: ReadonlyMap<string, string> = new Map(Object.entries(MESSAGE_TEXT));

/**
 * Sign-up form: email trimmed and valid (≤ 254 characters); password at least
 * PASSWORD_MIN_CHARS code points and at most PASSWORD_MAX_BYTES UTF-8 bytes, not
 * trimmed. The email is checked first.
 */
export function parseSignUp(
  raw: Readonly<Record<string, unknown>>,
): ParseResult<Credentials, AuthErrorCode> {
  const email = parseEmail(raw.email);
  if (email === null) return { ok: false, error: "invalid_email" };
  const password = raw.password;
  if (typeof password !== "string" || password.length === 0) {
    return { ok: false, error: "missing_password" };
  }
  if ([...password].length < PASSWORD_MIN_CHARS) return { ok: false, error: "password_too_short" };
  if (utf8.encode(password).length > PASSWORD_MAX_BYTES) {
    return { ok: false, error: "password_too_long" };
  }
  return { ok: true, value: { email, password } };
}

/** Sign-in form: same email rule; the password only has to be non-empty. */
export function parseSignIn(
  raw: Readonly<Record<string, unknown>>,
): ParseResult<Credentials, AuthErrorCode> {
  const email = parseEmail(raw.email);
  if (email === null) return { ok: false, error: "invalid_email" };
  const password = raw.password;
  if (typeof password !== "string" || password.length === 0) {
    return { ok: false, error: "missing_password" };
  }
  return { ok: true, value: { email, password } };
}

/**
 * Add/remove form: `cik` must be exactly 10 ASCII digits; `returnTo` goes through
 * safeReturnPath (fallback /watchlist). Existence in the SEC index is checked by the
 * action, not here.
 */
export function parseWatchlistForm(
  raw: Readonly<Record<string, unknown>>,
): ParseResult<WatchlistForm, "invalid_company"> {
  const cik = cikSchema.safeParse(raw.cik);
  if (!cik.success) return { ok: false, error: "invalid_company" };
  return { ok: true, value: { cik: cik.data, returnTo: safeReturnPath(raw.returnTo) } };
}

/** Our URL error code for a Supabase Auth error code (`AuthError.code`). */
export function authErrorCode(supabaseCode: string | undefined): AuthErrorCode {
  return (supabaseCode !== undefined && SUPABASE_CODES.get(supabaseCode)) || "unexpected";
}

/**
 * The message for a `?error=` value, or null when it is missing or not one of our
 * codes (the page never shows text taken from the URL).
 */
export function authErrorMessage(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  return MESSAGES.get(raw) ?? null;
}
