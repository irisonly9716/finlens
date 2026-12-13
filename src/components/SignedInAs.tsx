import type { JSX } from "react";
import { signOut } from "@/app/actions/auth";

/** "Signed in as …" with a Sign out button; a form, so it works without JavaScript. */
export function SignedInAs({ email }: { email: string | null }): JSX.Element {
  return (
    <form action={signOut} className="flex flex-wrap items-center gap-3 text-sm">
      <span>
        Signed in as <strong>{email ?? "your account"}</strong>
      </span>
      <button type="submit" className="rounded border border-zinc-400 px-3 py-1 dark:border-zinc-600">
        Sign out
      </button>
    </form>
  );
}
