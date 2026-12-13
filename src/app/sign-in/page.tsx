import type { Metadata } from "next";
import type { JSX } from "react";
import { AuthPage } from "@/components/AuthPage";

export const metadata: Metadata = { title: "Sign in · FinLens" };

// PRD §6/§7: works without JavaScript. Reads cookies and searchParams outside
// <Suspense> so the form is in the first response; `instant = false` lets Cache
// Components accept this route blocking on that request data (like /search).
export const instant = false;

export default function SignInPage({ searchParams }: PageProps<"/sign-in">): JSX.Element {
  return <AuthPage mode="sign-in" searchParams={searchParams} />;
}
