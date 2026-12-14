import { describe, expect, it } from "vitest";
import {
  authErrorCode,
  authErrorMessage,
  parseSignIn,
  parseSignUp,
  parseWatchlistForm,
  type AuthErrorCode,
} from "./auth-input";

const EMAIL = "investor@example.com";

describe("F6-1 sign-up form (#16)", () => {
  it("F6-1: accepts a valid email and an 8-character password", () => {
    expect(parseSignUp({ email: EMAIL, password: "abcd1234" })).toEqual({
      ok: true,
      value: { email: EMAIL, password: "abcd1234" },
    });
  });

  it("F6-1: trims the email but not the password", () => {
    expect(parseSignUp({ email: `  ${EMAIL}\n`, password: "  spaced pass  " })).toEqual({
      ok: true,
      value: { email: EMAIL, password: "  spaced pass  " },
    });
  });

  it("F6-1: rejects a missing, empty or malformed email", () => {
    for (const email of [undefined, "", "   ", "not-an-email", "a@", "@example.com"]) {
      expect(parseSignUp({ email, password: "abcd1234" })).toEqual({
        ok: false,
        error: "invalid_email",
      });
    }
  });

  it("F6-1: rejects an email longer than 254 characters", () => {
    const email = "a".repeat(64) + "@" + "b".repeat(186) + ".com"; // 255
    expect(email.length).toBe(255);
    expect(parseSignUp({ email, password: "abcd1234" })).toEqual({
      ok: false,
      error: "invalid_email",
    });
  });

  it("F6-1: rejects a non-string email (a File from FormData)", () => {
    expect(parseSignUp({ email: new Blob([EMAIL]), password: "abcd1234" })).toEqual({
      ok: false,
      error: "invalid_email",
    });
  });

  it("F6-1: checks the email before the password", () => {
    expect(parseSignUp({ email: "nope", password: "" })).toEqual({
      ok: false,
      error: "invalid_email",
    });
  });

  it("F6-1: rejects a missing or empty password", () => {
    expect(parseSignUp({ email: EMAIL })).toEqual({ ok: false, error: "missing_password" });
    expect(parseSignUp({ email: EMAIL, password: "" })).toEqual({
      ok: false,
      error: "missing_password",
    });
    expect(parseSignUp({ email: EMAIL, password: new Blob(["abcd1234"]) })).toEqual({
      ok: false,
      error: "missing_password",
    });
  });

  it("F6-1: rejects a password shorter than 8 characters", () => {
    expect(parseSignUp({ email: EMAIL, password: "abc1234" })).toEqual({
      ok: false,
      error: "password_too_short",
    });
  });

  it("F6-1: counts the minimum in code points, not UTF-16 units (4 emoji is too short)", () => {
    const fourEmoji = "😀😀😀😀"; // .length 8, 4 code points
    expect(parseSignUp({ email: EMAIL, password: fourEmoji })).toEqual({
      ok: false,
      error: "password_too_short",
    });
    const eightEmoji = "😀".repeat(8); // 32 bytes
    expect(parseSignUp({ email: EMAIL, password: eightEmoji })).toMatchObject({ ok: true });
  });

  it("F6-1: accepts a 72-byte ASCII password and rejects 73 bytes", () => {
    expect(parseSignUp({ email: EMAIL, password: "a".repeat(72) })).toMatchObject({ ok: true });
    expect(parseSignUp({ email: EMAIL, password: "a".repeat(73) })).toEqual({
      ok: false,
      error: "password_too_long",
    });
  });

  it("F6-1: measures the maximum in UTF-8 bytes, not string length", () => {
    // "€" is 3 bytes in UTF-8: 24 × 3 = 72 bytes is fine, 25 × 3 = 75 is too long
    // even though the string is only 25 characters.
    expect(parseSignUp({ email: EMAIL, password: "€".repeat(24) })).toMatchObject({ ok: true });
    expect(parseSignUp({ email: EMAIL, password: "€".repeat(25) })).toEqual({
      ok: false,
      error: "password_too_long",
    });
    // "😀" is 4 bytes: 18 × 4 = 72 is fine, 19 × 4 = 76 is too long.
    expect(parseSignUp({ email: EMAIL, password: "😀".repeat(18) })).toMatchObject({ ok: true });
    expect(parseSignUp({ email: EMAIL, password: "😀".repeat(19) })).toEqual({
      ok: false,
      error: "password_too_long",
    });
  });
});

describe("F6-1 sign-in form (#16)", () => {
  it("F6-1: accepts a valid email and any non-empty password", () => {
    expect(parseSignIn({ email: ` ${EMAIL} `, password: "x" })).toEqual({
      ok: true,
      value: { email: EMAIL, password: "x" },
    });
  });

  it("F6-1: has no maximum length on sign-in (a later rule change can't lock anyone out)", () => {
    const long = "€".repeat(100);
    expect(parseSignIn({ email: EMAIL, password: long })).toEqual({
      ok: true,
      value: { email: EMAIL, password: long },
    });
  });

  it("F6-1: rejects a malformed email", () => {
    expect(parseSignIn({ email: "nope", password: "x" })).toEqual({
      ok: false,
      error: "invalid_email",
    });
  });

  it("F6-1: rejects a missing or empty password", () => {
    expect(parseSignIn({ email: EMAIL })).toEqual({ ok: false, error: "missing_password" });
    expect(parseSignIn({ email: EMAIL, password: "" })).toEqual({
      ok: false,
      error: "missing_password",
    });
  });
});

describe("F6-1 watchlist add/remove form (#16)", () => {
  it("F6-1: accepts a 10-digit CIK and a safe return path", () => {
    expect(parseWatchlistForm({ cik: "0000320193", returnTo: "/company/AAPL" })).toEqual({
      ok: true,
      value: { cik: "0000320193", returnTo: "/company/AAPL" },
    });
  });

  it("F6-1: falls back to /watchlist for a missing or unsafe return path", () => {
    expect(parseWatchlistForm({ cik: "0000320193" })).toEqual({
      ok: true,
      value: { cik: "0000320193", returnTo: "/watchlist" },
    });
    expect(parseWatchlistForm({ cik: "0000320193", returnTo: "//evil.example" })).toEqual({
      ok: true,
      value: { cik: "0000320193", returnTo: "/watchlist" },
    });
  });

  it("F6-1: rejects a CIK that is not exactly 10 ASCII digits", () => {
    for (const cik of [
      undefined,
      "",
      "320193",
      "00003201930",
      " 0000320193",
      "0000320193 ",
      "000032019a",
      "０００００３２０１９３", // full-width digits
      320193,
    ]) {
      expect(parseWatchlistForm({ cik, returnTo: "/watchlist" })).toEqual({
        ok: false,
        error: "invalid_company",
      });
    }
  });
});

describe("F6-1 auth error codes (#16)", () => {
  it("F6-1: maps Supabase Auth error codes to our URL codes", () => {
    const cases: [string | undefined, AuthErrorCode][] = [
      ["invalid_credentials", "invalid_credentials"],
      ["user_already_exists", "user_already_exists"],
      ["email_exists", "user_already_exists"],
      ["weak_password", "weak_password"],
      ["email_not_confirmed", "email_not_confirmed"],
      ["over_request_rate_limit", "rate_limited"],
      ["over_email_send_rate_limit", "rate_limited"],
      ["email_address_invalid", "invalid_email"],
    ];
    for (const [supabase, ours] of cases) {
      expect(authErrorCode(supabase)).toBe(ours);
    }
  });

  it("F6-1: maps an unknown or missing Supabase code to unexpected", () => {
    expect(authErrorCode(undefined)).toBe("unexpected");
    expect(authErrorCode("")).toBe("unexpected");
    expect(authErrorCode("something_new")).toBe("unexpected");
  });

  it("F6-1: has a message for every one of our codes", () => {
    const codes: AuthErrorCode[] = [
      "invalid_email",
      "missing_password",
      "password_too_short",
      "password_too_long",
      "invalid_credentials",
      "user_already_exists",
      "weak_password",
      "email_not_confirmed",
      "rate_limited",
      "unexpected",
    ];
    for (const code of codes) {
      const message = authErrorMessage(code);
      expect(message, code).toEqual(expect.any(String));
      expect(message?.length, code).toBeGreaterThan(0);
    }
  });

  it("F6-1: says 'email or password is incorrect' without revealing which", () => {
    expect(authErrorMessage("invalid_credentials")).toBe("Email or password is incorrect.");
  });

  it("F6-1: tells the user an account already exists and to sign in", () => {
    expect(authErrorMessage("user_already_exists")).toBe(
      "An account with this email already exists. Sign in instead.",
    );
  });

  it("F6-1: shows no message for a missing or unknown ?error= value (never echoes the URL)", () => {
    expect(authErrorMessage(undefined)).toBeNull();
    expect(authErrorMessage("")).toBeNull();
    expect(authErrorMessage("<script>alert(1)</script>")).toBeNull();
    expect(authErrorMessage("toString")).toBeNull();
    expect(authErrorMessage("__proto__")).toBeNull();
    expect(authErrorMessage(["invalid_credentials"])).toBeNull();
  });
});
