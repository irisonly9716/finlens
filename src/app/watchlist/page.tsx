import type { Metadata } from "next";
import Link from "next/link";
import type { JSX, ReactNode } from "react";
import { AuthNotConfigured } from "@/components/AuthNotConfigured";
import { SignedInAs } from "@/components/SignedInAs";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/sources/supabase-server";

// A private page: never indexed, whoever is signed in.
export const metadata: Metadata = { title: "Watchlist · FinLens", robots: { index: false } };

// PRD §6: works without JavaScript, so the user is read outside <Suspense> and
// `instant = false` accepts the route blocking on cookies. Signed out, the page renders
// a sign-in link in place (200) instead of redirect(), which would be stuck at 200
// without JavaScript under Cache Components (#33).
export const instant = false;

function Shell({ children }: { children: ReactNode }): JSX.Element {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-12">
      <h1 className="text-2xl font-semibold">Watchlist</h1>
      {children}
    </main>
  );
}

export default async function WatchlistPage(): Promise<JSX.Element> {
  const supabase = await createSupabaseServerClient();
  if (supabase === null) {
    return (
      <Shell>
        <AuthNotConfigured />
      </Shell>
    );
  }

  const user = await getCurrentUser(supabase);
  if (user === null) {
    return (
      <Shell>
        <p>Your watchlist is private. Sign in to see it.</p>
        <p>
          <Link href="/sign-in?next=%2Fwatchlist" prefetch={false} className="underline">
            Sign in
          </Link>{" "}
          or{" "}
          <Link href="/sign-up" prefetch={false} className="underline">
            create an account
          </Link>
          .
        </p>
      </Shell>
    );
  }

  return (
    <Shell>
      <SignedInAs email={user.email} />
    </Shell>
  );
}
