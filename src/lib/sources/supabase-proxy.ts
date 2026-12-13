import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseConfig } from "./supabase-env";

// Session refresh in Proxy (#16), following Supabase's Next.js SSR pattern
// (vercel/next.js examples/with-supabase, lib/supabase/proxy.ts). Server Components
// can't write cookies, so an expired access token is refreshed here, before the page
// renders, and the new cookies go both to the page (request) and to the browser
// (response).

/**
 * True when the request carries a Supabase auth cookie (`sb-<ref>-auth-token`, its
 * chunks `.0`, `.1`, …, or the PKCE code verifier). Without one there is no session
 * to refresh, so anonymous visitors never reach Supabase.
 */
export function hasAuthCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some(({ name }) => name.startsWith("sb-") && name.includes("-auth-token"));
}

/** Refresh the session and return the response that carries any new auth cookies. */
export async function updateSession(
  request: NextRequest,
  config: SupabaseConfig,
): Promise<NextResponse> {
  let response = NextResponse.next({ request });

  // A new client per request (never module-level: Fluid compute shares instances).
  const supabase = createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        // Cache-Control / Expires / Pragma: a response that sets auth cookies must
        // never be cached by Vercel's CDN.
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // Nothing between createServerClient and getClaims() (Supabase: otherwise users
  // can be signed out at random). getClaims() refreshes an expired token through
  // setAll; the project's ECC (P-256) signing key lets it verify the JWT locally.
  await supabase.auth.getClaims();

  // Return this response as is: replacing it would drop the refreshed cookies.
  return response;
}
