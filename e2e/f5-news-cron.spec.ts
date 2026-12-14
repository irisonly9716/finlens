import { expect, test } from "@playwright/test";

// F5-7 (#18): the news cron route never runs for a caller without the cron secret.
// Request-level only (no browser, so no JavaScript). CI has no CRON_SECRET, so the
// route answers 503 (not configured) there; with the secret set it answers 401.
// Either way it must not run the job, redirect, or be cached.

test.describe("F5-7: /api/cron/news needs the cron secret", () => {
  for (const [label, headers] of [
    ["no Authorization header", {}],
    ["a wrong bearer token", { Authorization: "Bearer not-the-cron-secret" }],
  ] as const) {
    test(`F5-7: ${label} is refused`, async ({ request }) => {
      const response = await request.get("/api/cron/news", { headers, maxRedirects: 0 });
      expect([401, 503]).toContain(response.status());
      expect(response.headers()["cache-control"]).toContain("no-store");
      const body: unknown = await response.json();
      expect(body).toEqual({
        error: response.status() === 401 ? "unauthorized" : "not_configured",
      });
    });
  }
});
