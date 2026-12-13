import type { Metadata } from "next";
import type { JSX } from "react";
import { AuthPage } from "@/components/AuthPage";

export const metadata: Metadata = { title: "Create an account · FinLens" };

// Same as /sign-in: request data outside <Suspense>, so it works without JavaScript.
export const instant = false;

export default function SignUpPage({ searchParams }: PageProps<"/sign-up">): JSX.Element {
  return <AuthPage mode="sign-up" searchParams={searchParams} />;
}
