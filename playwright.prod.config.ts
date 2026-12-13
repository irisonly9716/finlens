import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// The same E2E suite against a production build (next build + next start), as CI runs
// it (#33). `next dev` sends no prerendered shell first, so status codes that only
// break in production (redirects and 404s fixed at 200) pass there.
// Port 3100 and no server reuse: a `next dev` already running on :3000 is never
// tested by mistake.
const PORT = 3100;

export default defineConfig({
  ...base,
  use: { ...base.use, baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 300_000,
  },
});
