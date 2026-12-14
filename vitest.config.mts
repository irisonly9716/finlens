import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

// Setup follows node_modules/next/dist/docs/01-app/02-guides/testing/vitest.md.
// Pure domain logic runs in the default "node" environment; a component test
// opts into the DOM with a `// @vitest-environment jsdom` comment at the top.
export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  resolve: {
    // Next.js handles `import "server-only"` in its compiler; Vitest does not, so
    // point it at an empty module (the npm package is intentionally not installed).
    alias: {
      "server-only": fileURLToPath(
        new URL("./src/test/server-only-stub.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    // Plus the tests of the Claude Code hooks' pure rules (#48).
    include: ["src/**/*.test.{ts,tsx}", ".claude/hooks/**/*.test.mjs"],
    // Used by `npm run test:coverage` (CLAUDE.md: ≥ 80% line coverage for the domain).
    coverage: {
      provider: "v8",
      include: ["src/lib/domain/**/*.ts"],
      exclude: ["src/lib/domain/**/*.test.ts", "src/lib/domain/__fixtures__/**"],
      // html writes coverage/ for the CI artifact; text reporters print to the log.
      reporter: ["text", "text-summary", "html"],
      thresholds: { lines: 80 },
    },
  },
});
