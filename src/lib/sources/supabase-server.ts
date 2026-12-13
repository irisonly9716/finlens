import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { supabaseConfig } from "./supabase-env";

// Supabase client for Server Components and Server Actions (#16). It carries the
// user's session from the auth cookies, so every query runs through row-level
// security as that user. Only the publishable key is used: no secret key anywhere.

export interface CurrentUser {
  id: string;
  email: string | null;
}

/**
 * A new Supabase client for this request, or null when Supabase isn't configured.
 * Create one per request, never at module level (Fluid compute shares instances).
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  const config = supabaseConfig();
  if (config === null) return null;
  const cookieStore = await cookies();
  // The client reads the clock (Date.now()) to check token expiry. cookies() alone
  // still lets Cache Components treat the render as a prerender, which rejects
  // Date.now() ("blocking-prerender-current-time"); connection() moves everything
  // after it to request time (caching.md, "Random values and timestamps").
  await connection();

  return createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called from a Server Component, which can't set cookies. Safe to ignore:
          // src/proxy.ts refreshes the session before pages that read it render.
        }
      },
    },
  });
}

/**
 * The signed-in user, or null. Uses getClaims(), which verifies the JWT's signature
 * and expiry (Supabase: "Use getClaims to protect pages and user data"); getSession()
 * is never trusted on the server.
 */
export async function getCurrentUser(
  client: SupabaseClient | null,
): Promise<CurrentUser | null> {
  if (client === null) return null;
  const { data, error } = await client.auth.getClaims();
  if (error !== null || data === null) return null;
  const { sub, email } = data.claims;
  if (typeof sub !== "string" || sub === "") return null;
  return { id: sub, email: typeof email === "string" ? email : null };
}
