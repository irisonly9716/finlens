import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseConfig } from "./supabase-env";

// Supabase client with the secret key (#18). The secret key bypasses row-level
// security, so only server jobs use it: today the news cron, which writes
// `news_items` and reads the distinct CIKs in `watchlists`. `import "server-only"`
// makes the build fail if a Client Component imports this file (Next.js handles the
// import in its compiler; the npm package is optional and not installed).
// SUPABASE_SECRET_KEY must never be prefixed with NEXT_PUBLIC_. It's never logged.

/**
 * A new secret-key client, or null when the Supabase URL or SUPABASE_SECRET_KEY is
 * missing. No session: the key alone authorizes every request.
 */
export function createSupabaseAdminClient(
  secretKey: string | undefined = process.env.SUPABASE_SECRET_KEY,
): SupabaseClient | null {
  const config = supabaseConfig();
  const key = secretKey?.trim();
  if (config === null || key === undefined || key === "") return null;
  return createClient(config.url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
