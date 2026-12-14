# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

FinLens (CS 6983 Project 3, solo): a Next.js app showing source-traceable financial
metrics for US public companies from SEC EDGAR XBRL data, industry peer percentiles, and
"recent developments" (categorized 8-K events and GDELT headlines). The AI summary is
backlog #37. The spec (feature IDs F1–F7 and acceptance-criteria IDs such as `F2-2`, written to map
directly onto tests):

@docs/PRD.md

Built: F1, F2, F3, F5 v1 (no AI summary) and F6; F4 has its domain functions only.

## Commands

```bash
npm run dev          # Next dev server (Turbopack) on :3000
npm run build
npm start            # serve the production build
npm run lint         # ESLint 9 flat config (next core-web-vitals + typescript)
npm run typecheck    # next typegen && tsc --noEmit (typegen needed for LayoutProps/PageProps globals)
npm test             # vitest run
npm run test:watch
npm run test:coverage   # vitest with v8 coverage of src/lib/domain; fails under 80% lines
npx vitest run src/lib/domain/metrics.test.ts   # single file
npx vitest run -t "F2-2"                         # tests matching a name
npm run test:e2e     # Playwright E2E (reuses the dev server on :3000, starts one if none)
npm run test:e2e:prod   # Playwright E2E against next build && next start on :3100 (what CI runs)
```

## Stack notes

- **Next.js 16.4 App Router, React 19.3, Tailwind 4, TypeScript strict.** APIs differ
  from older Next versions; the bundled docs at `node_modules/next/dist/docs/` match the
  installed version.
- `next.config.ts` enables `cacheComponents` and `partialPrefetching`, and wires
  Tailwind through `@tailwindcss/turbopack` (no PostCSS config).
- Path alias `@/*` → `src/*`.
- Vitest: tests live at `src/**/*.test.{ts,tsx}`; default environment is `node`.
  Component tests opt into the DOM with a `// @vitest-environment jsdom` comment at the
  top of the file.
- `.gitattributes` forces LF line endings (dev machine is Windows).
- Claude Code's sandbox is not available on native Windows, so permissions use
  allowlists in `.claude/settings.json` (shared; same rules for Bash and PowerShell).
  Allowed: tests, lint, typecheck, and git status/diff/log/show/add/commit — the routine
  loop. Asked: `git push` (publishing is the user's call) and `npm install` (every new
  dependency is reviewed — AI can hallucinate package names). Denied: reading `.env`
  files, `git push --force`, `git reset --hard`.

## Architecture (PRD §7)

- **`src/lib/domain/`** — pure TypeScript: XBRL concept resolution (ordered fallback
  concepts + admin overrides), fiscal periods from each fact's own `start`/`end`
  against the fiscal year-end (not the companyfacts `fy`/`fp` fields or the calendar),
  derived Q4 = FY − 9M YTD, restatement handling (latest filing wins), consistency
  checks, peer percentiles, and the AI citation checker.
- **`src/lib/sources/`** — thin adapters for SEC EDGAR, GDELT news and Supabase; no
  Claude API in v1.
- **External calls run in route handlers / server actions only:** SEC has no CORS and
  allows ≤ 10 req/s; GDELT is fetched only by a scheduled job (≥ 5 s spacing) and
  cached, never on page view.
- **Supabase** (Postgres + Auth, RLS on every user-owned table); Vercel deploy + Vercel
  Cron for the daily news job (`/api/cron/news`); GitHub Actions CI; Playwright for E2E.
- **The Supabase secret-key client** (`src/lib/sources/supabase-admin.ts`) is
  server-only and used only by the cron.
- **AI summary (F5, backlog #37):** not in v1; the F5-1/F5-2 checkers stay for it
  (PRD §7.2).

## Coding conventions

- TypeScript strict; no `any`.
- Explicit return types on exported functions.
- React component files PascalCase; all other files kebab-case.
- Domain code in `src/lib/domain/` is pure: no I/O, no `Date.now()` (pass time in as an
  argument). For missing data it returns `null` with a reason (`no_data`,
  `missing_input:<name>`) instead of throwing — never `0`.
- Validate every boundary with Zod: route inputs and external API responses.
- Conventional Commits that mention the acceptance-criteria id, e.g.
  `feat(f2): derive Q4 (F2-2)`.

## Testing strategy

- Strict TDD for `src/lib/domain/`:
  1. Write failing tests first and commit them as a red commit.
  2. Write the minimum code to pass (green commit).
  3. Refactor with tests green.
- Never edit a test to make it pass. If a test looks wrong, stop and ask me.
- Test names start with the AC id, e.g. `"F2-2: derives Q4 as FY minus 9M YTD"`.
- Fixtures are small real SEC JSON excerpts in `src/lib/domain/__fixtures__/`.
- Adapters in `src/lib/sources/` are mocked in unit tests.
- Playwright E2E lives in `e2e/` (`playwright.config.ts`): local Chrome
  (`channel: "chrome"`, no browser download), 1 worker because every search hits SEC.
  The specs follow the core flow (search → company page → drill-down → recent
  developments), plus the watchlist specs (`e2e/f6-*.spec.ts`).
- Target ≥ 80% line coverage for `src/lib/domain/`.

## Do / Don't

**Do**
- Call SEC and GDELT (and any model API later) only from the server; every SEC request
  sends the descriptive `User-Agent` with contact email.
- Show the "For informational purposes only. Not investment advice." disclaimer with
  the recent-developments section, and "News via the GDELT Project" (linked) wherever headlines appear.
- Read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code.

**Don't**
- Put secrets in client code or commit `.env` files.
- Store news article bodies — headline, publisher domain, URL and publish time only.
- Write price predictions or buy/sell language.
- Change the database schema or this CLAUDE.md without asking me first.

## Security (OWASP Top 10:2025)

One FinLens rule per risk; the `clear-reviewer` agent checks them.

- **A01 Broken Access Control:** RLS on every user-owned table, plus a user check on
  the server in every Server Action and route handler; never trust a user id from the
  client. Server fetches go only to fixed SEC and GDELT hosts (no SSRF).
- **A02 Security Misconfiguration:** only public values in `NEXT_PUBLIC_*`; no stack
  traces or debug output in responses.
- **A03 Software Supply Chain Failures:** no new dependency without my OK; CI runs
  `npm audit --audit-level=high`.
- **A04 Cryptographic Failures:** secrets live in server-only env vars (modules with
  `import "server-only"`), never in code, logs, fixtures or the client bundle.
- **A05 Injection:** Supabase query builder, no SQL from strings; no
  `dangerouslySetInnerHTML`; encode values that go into URLs.
- **A06 Insecure Design:** PRD limits are enforced on the server (watchlist ≤ 20, SEC
  ≤ 10 req/s, GDELT only from the cron).
- **A07 Authentication Failures:** Supabase Auth only; the cron route checks
  `CRON_SECRET`.
- **A08 Software or Data Integrity Failures:** Zod-validate SEC, GDELT and Supabase
  data before use; schema changes only through migration files.
- **A09 Security Logging and Alerting Failures:** log failures with context, never
  secrets, tokens or emails.
- **A10 Mishandling of Exceptional Conditions:** fail closed on auth errors; bad
  external data becomes `null` with a reason, not a crash or a wrong number.
- The AI summary (#37) also follows the
  [OWASP Top 10 for LLM Applications 2026](https://genai.owasp.org/top-10-for-llm-applications-2026/).

## Definition of Done

A PR is done when CI is green (including the `security` job), there are no secrets in
code or logs, new route inputs and external responses are validated with Zod, new
user-owned tables have RLS and server-side checks, `npm audit` has no high findings,
new dependencies are approved, the C.L.E.A.R. review is done (`/clear-review`), and I
reviewed it before merge. The checklist is in `.github/pull_request_template.md`.

## Extensions

- **`/tdd-ac <AC id>` skill** (`.claude/skills/tdd-ac/`): red → green → refactor for
  one acceptance criterion, from its GitHub issue to a PR. Why it changed:
  [CHANGELOG](.claude/skills/tdd-ac/CHANGELOG.md).
- **Playwright MCP server** (`.mcp.json`, project scope): drives the local Chrome
  against `http://localhost:3000`. Setup, approval and Windows fixes:
  [docs/mcp-setup.md](docs/mcp-setup.md).
- **protect-env hook** (`.claude/hooks/protect-env.mjs`, PreToolUse on
  Edit|Write|Bash|PowerShell): blocks editing, writing or naming any `.env*` file
  except `.env.example` (exit 2 with a reason). The Read tool is not hooked; the
  `deny` rules in `.claude/settings.json` still cover it.
- **`clear-reviewer` agent** (`.claude/agents/clear-reviewer.md`): read-only
  C.L.E.A.R. review of one PR; its Bash is limited to `git`/`gh` read commands by the
  `readonly-bash.mjs` hook in its frontmatter.
- **`/clear-review <PR#> [--dry-run]` skill** (`.claude/skills/clear-review/`): runs
  that agent and posts one review comment on the PR.
- **quality-gate hook** (`.claude/hooks/quality-gate.mjs`, Stop): when code files
  changed, runs `npm run lint` and `npx vitest run --changed`; a failure keeps Claude
  working (exit 2). Lets the stop through when `stop_hook_active` is true.
- **pre-commit hook** (`.githooks/pre-commit`; enable with
  `git config core.hooksPath .githooks`): gitleaks on the staged changes, skipped with
  a notice when gitleaks isn't installed.

## Context management

- One task per session; `/clear` between tasks.
- Before clearing, write findings to `docs/exploration/` and plans to `docs/plans/`.
- When a session gets long, `/compact` with a focus note.
- Resume the last session with `claude --continue`.
