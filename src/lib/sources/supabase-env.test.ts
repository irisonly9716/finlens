import { describe, expect, it } from "vitest";
import { supabaseConfig } from "./supabase-env";

// Fake values only; the real ones are never printed or logged.
const URL_OK = "https://abcdefghijklmnop.supabase.co";
const KEY_OK = "sb_publishable_test";

describe("F6-1 Supabase config (#16)", () => {
  it("F6-1: returns the URL and publishable key when both are valid", () => {
    expect(supabaseConfig({ url: URL_OK, publishableKey: KEY_OK })).toEqual({
      url: URL_OK,
      publishableKey: KEY_OK,
    });
  });

  it("F6-1: returns null when either value is missing or empty", () => {
    expect(supabaseConfig({ url: undefined, publishableKey: KEY_OK })).toBeNull();
    expect(supabaseConfig({ url: URL_OK, publishableKey: undefined })).toBeNull();
    expect(supabaseConfig({ url: URL_OK, publishableKey: "  " })).toBeNull();
  });

  it("F6-1: returns null for a URL that is not http(s)", () => {
    expect(supabaseConfig({ url: "not a url", publishableKey: KEY_OK })).toBeNull();
    expect(supabaseConfig({ url: "javascript:alert(1)", publishableKey: KEY_OK })).toBeNull();
  });

  it("F6-1: reads NEXT_PUBLIC_SUPABASE_* from the environment by default", () => {
    const before = { ...process.env };
    try {
      process.env.NEXT_PUBLIC_SUPABASE_URL = URL_OK;
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = KEY_OK;
      expect(supabaseConfig()).toEqual({ url: URL_OK, publishableKey: KEY_OK });
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      expect(supabaseConfig()).toBeNull();
    } finally {
      process.env = before;
    }
  });
});
