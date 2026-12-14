import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { connection } from "next/server";
import { supabaseConfig } from "./supabase-env";

// Supabase client with the publishable key and no user session (#18), for public
// data that row-level security lets anyone read, such as `news_items`. Unlike
// createSupabaseServerClient it reads no cookies, so a page that only shows public
// data doesn't depend on who is signed in.

/** A new anonymous client for this request, or null when Supabase isn't configured. */
export async function createSupabasePublicClient(): Promise<SupabaseClient | null> {
  const config = supabaseConfig();
  if (config === null) return null;
  // supabase-js reads the clock; under Cache Components that must happen at request
  // time (see createSupabaseServerClient).
  await connection();
  return createClient(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
