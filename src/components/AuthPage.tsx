import Link from "next/link";
import type { JSX } from "react";
import { AuthForm } from "@/components/AuthForm";
import { AuthNotConfigured } from "@/components/AuthNotConfigured";
import { SignedInAs } from "@/components/SignedInAs";
import { authErrorMessage } from "@/lib/domain/auth-input";
import { safeReturnPath } from "@/lib/domain/return-path";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/sources/supabase-server";

/**
 * Body of /sign-in and /sign-up (F6-1). Renders in place, never redirect(): with Cache
 * Components a page's request-time redirect is stuck at 200 without JavaScript (#33),
 * so a signed-in visitor sees who they are and a link instead.
 */
export async function AuthPage({
  mode,
  searchParams,
}: {
  mode: "sign-in" | "sign-up";
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<JSX.Element> {
  const params = await searchParams;
  const next = safeReturnPath(params.next);
  const title = mode === "sign-in" ? "Sign in" : "Create an account";

  const supabase = await createSupabaseServerClient();
  const user = await getCurrentUser(supabase);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-12">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {supabase === null ? (
        <AuthNotConfigured />
      ) : user !== null ? (
        <>
          <SignedInAs email={user.email} />
          <p>
            <Link href={next} prefetch={false} className="underline">
              Continue to {next === "/watchlist" ? "your watchlist" : next}
            </Link>
          </p>
        </>
      ) : (
        <AuthForm mode={mode} next={next} errorMessage={authErrorMessage(params.error)} />
      )}
    </main>
  );
}
