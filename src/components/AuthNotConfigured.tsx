import type { JSX } from "react";

/** Shown on auth pages when the Supabase URL or publishable key is not set. */
export function AuthNotConfigured(): JSX.Element {
  return (
    <p role="status">
      Sign-in is not configured on this deployment. Company pages and search still work.
    </p>
  );
}
