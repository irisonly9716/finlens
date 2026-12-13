import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { getCurrentUser } from "./supabase-server";

function clientWith(result: { data: unknown; error: unknown }): SupabaseClient {
  return { auth: { getClaims: async () => result } } as unknown as SupabaseClient;
}

describe("F6-1 current user from verified claims (#16)", () => {
  it("F6-1: returns the user id (sub) and email from getClaims()", async () => {
    const client = clientWith({
      data: { claims: { sub: "user-a", email: "a@example.com" } },
      error: null,
    });
    expect(await getCurrentUser(client)).toEqual({ id: "user-a", email: "a@example.com" });
  });

  it("F6-1: email is null when the claims have none", async () => {
    const client = clientWith({ data: { claims: { sub: "user-a" } }, error: null });
    expect(await getCurrentUser(client)).toEqual({ id: "user-a", email: null });
  });

  it("F6-1: signed out (no claims), an invalid token or no sub means no user", async () => {
    expect(await getCurrentUser(clientWith({ data: null, error: null }))).toBeNull();
    expect(
      await getCurrentUser(clientWith({ data: null, error: new Error("invalid JWT") })),
    ).toBeNull();
    expect(
      await getCurrentUser(clientWith({ data: { claims: { sub: "" } }, error: null })),
    ).toBeNull();
  });

  it("F6-1: no client (Supabase not configured) means no user", async () => {
    expect(await getCurrentUser(null)).toBeNull();
  });
});
