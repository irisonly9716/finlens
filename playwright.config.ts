import { defineConfig } from "@playwright/test";

// E2E tests for the core flow (PRD §7: search → company page → drill-down → brief).
// Uses the locally installed Chrome (channel "chrome"); no Playwright browser download.
export default defineConfig({
  testDir: "e2e",
  // Every search goes to SEC through the dev server (≤ 10 req/s fair-access rule),
  // so tests run one at a time.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chrome",
      use: { channel: "chrome" },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
