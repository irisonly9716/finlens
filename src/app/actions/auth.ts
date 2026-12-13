"use server";

import { redirect } from "next/navigation";
import { authErrorCode, parseSignIn, parseSignUp, type AuthErrorCode } from "@/lib/domain/auth-input";
import { safeReturnPath } from "@/lib/domain/return-path";
import { createSupabaseServerClient } from "@/lib/sources/supabase-server";

// F6-1 (#16): sign up, sign in and sign out as Server Actions, used by plain <form>s so
// they work without JavaScript. Every outcome ends in redirect(): a real 303 for a
// no-JS form POST, a client-side navigation with JavaScript (redirect.md). The URL
// carries only an error code and the return path, never the email or password.
// redirect() throws, so it is never called inside try/catch.

const DEFAULT_NEXT = "/watchlist";

function authPageUrl(path: "/sign-in" | "/sign-up", next: string, error?: AuthErrorCode): string {
  const params = new URLSearchParams();
  if (error !== undefined) params.set("error", error);
  if (next !== DEFAULT_NEXT) params.set("next", next);
  const query = params.toString();
  return query === "" ? path : `${path}?${query}`;
}

/** Log only what helps debugging: never the email, password or token. */
function logUnexpected(action: string, error: { code?: string; status?: number }): void {
  if (authErrorCode(error.code) === "unexpected") {
    console.error(`Supabase ${action} failed`, { code: error.code, status: error.status });
  }
}

export async function signIn(formData: FormData): Promise<void> {
  const raw = Object.fromEntries(formData);
  const next = safeReturnPath(raw.next, DEFAULT_NEXT);
  const input = parseSignIn(raw);
  if (!input.ok) redirect(authPageUrl("/sign-in", next, input.error));

  const supabase = await createSupabaseServerClient();
  if (supabase === null) redirect(authPageUrl("/sign-in", next)); // page says "not configured"

  const { error } = await supabase.auth.signInWithPassword(input.value);
  if (error !== null) {
    logUnexpected("sign-in", error);
    redirect(authPageUrl("/sign-in", next, authErrorCode(error.code)));
  }
  redirect(next);
}

export async function signUp(formData: FormData): Promise<void> {
  const raw = Object.fromEntries(formData);
  const next = safeReturnPath(raw.next, DEFAULT_NEXT);
  const input = parseSignUp(raw);
  if (!input.ok) redirect(authPageUrl("/sign-up", next, input.error));

  const supabase = await createSupabaseServerClient();
  if (supabase === null) redirect(authPageUrl("/sign-up", next));

  const { data, error } = await supabase.auth.signUp(input.value);
  if (error !== null) {
    logUnexpected("sign-up", error);
    redirect(authPageUrl("/sign-up", next, authErrorCode(error.code)));
  }

  // Plan §5 fallback: with "Confirm email" off, signUp should return a session. If it
  // doesn't (the return shape isn't documented), sign in with the same credentials.
  if (data.session === null) {
    const signedIn = await supabase.auth.signInWithPassword(input.value);
    if (signedIn.error !== null) {
      logUnexpected("sign-in after sign-up", signedIn.error);
      redirect(authPageUrl("/sign-up", next, authErrorCode(signedIn.error.code)));
    }
  }
  redirect(next);
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  if (supabase !== null) {
    // "local": only this browser's session; other sessions of the same user stay.
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error !== null) logUnexpected("sign-out", error);
  }
  redirect("/");
}
