import Link from "next/link";
import type { JSX } from "react";
import { signIn, signUp } from "@/app/actions/auth";
import { PASSWORD_MIN_CHARS } from "@/lib/domain/auth-input";

const FIELD = "rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900";

function withNext(path: string, next: string): string {
  return next === "/watchlist" ? path : `${path}?next=${encodeURIComponent(next)}`;
}

/**
 * Email + password form posting to a Server Action (F6-1). A Server Component with a
 * plain <form>, so it submits without JavaScript (forms.md: progressive enhancement).
 * No minLength on the password: the server checks it and explains, the same way with
 * or without JavaScript.
 */
export function AuthForm({
  mode,
  next,
  errorMessage,
}: {
  mode: "sign-in" | "sign-up";
  next: string;
  errorMessage: string | null;
}): JSX.Element {
  const signingUp = mode === "sign-up";
  const describedBy = (...ids: (string | false)[]): string | undefined => {
    const list = ids.filter((id): id is string => id !== false);
    return list.length === 0 ? undefined : list.join(" ");
  };

  return (
    <form action={signingUp ? signUp : signIn} className="flex max-w-sm flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      {errorMessage !== null && (
        <p
          id="form-error"
          role="alert"
          className="rounded border border-red-700 px-3 py-2 text-red-800 dark:text-red-300"
        >
          <span aria-hidden="true">⚠ </span>
          {errorMessage}
        </p>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor="email" className="font-medium">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          aria-describedby={describedBy(errorMessage !== null && "form-error")}
          className={FIELD}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="password" className="font-medium">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={signingUp ? "new-password" : "current-password"}
          required
          aria-describedby={describedBy(
            signingUp && "password-hint",
            errorMessage !== null && "form-error",
          )}
          className={FIELD}
        />
        {signingUp && (
          <p id="password-hint" className="text-sm text-zinc-600 dark:text-zinc-400">
            At least {PASSWORD_MIN_CHARS} characters.
          </p>
        )}
      </div>
      <button
        type="submit"
        className="rounded bg-zinc-900 px-4 py-2 font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
      >
        {signingUp ? "Create account" : "Sign in"}
      </button>
      <p className="text-sm">
        {signingUp ? (
          <>
            Already have an account?{" "}
            <Link href={withNext("/sign-in", next)} prefetch={false} className="underline">
              Sign in
            </Link>
          </>
        ) : (
          <>
            No account yet?{" "}
            <Link href={withNext("/sign-up", next)} prefetch={false} className="underline">
              Create one
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
