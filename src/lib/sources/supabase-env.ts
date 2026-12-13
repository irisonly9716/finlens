import { z } from "zod";

// Supabase project URL and publishable key (#16). Both are public by design: the
// publishable key can only do what row-level security allows. Missing or invalid
// values return null, so the build and every anonymous page keep working without
// Supabase (CI without the variables, a fork); auth pages then say sign-in is not
// configured. Values are never logged.

export interface SupabaseConfig {
  url: string;
  publishableKey: string;
}

const configSchema = z.object({
  url: z.url({ protocol: /^https?$/ }),
  publishableKey: z.string().trim().min(1),
});

/**
 * The Supabase config from NEXT_PUBLIC_SUPABASE_URL and
 * NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, or null when either is missing or invalid.
 * The default argument spells out each `process.env.NEXT_PUBLIC_*` name so Next can
 * inline it at build time.
 */
export function supabaseConfig(
  env: { url: string | undefined; publishableKey: string | undefined } = {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  },
): SupabaseConfig | null {
  const parsed = configSchema.safeParse(env);
  return parsed.success ? parsed.data : null;
}
