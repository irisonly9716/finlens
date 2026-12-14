# FinLens

Source-traceable financial numbers for US public companies.
CS 6983 Project 3 · Arianna Ge (solo: P3 is a pair project, and the professor approved
doing it alone, so one person did every role in the process docs)

- **Live:** <https://finlens-mauve.vercel.app>
- **Demo video:** <https://youtu.be/v3wQIFQ-lxk>
- **Spec:** [docs/PRD.md](docs/PRD.md) (feature ids F1–F7, acceptance-criteria ids such as `F2-2`)

## What FinLens does

FinLens shows a US public company's key financial numbers on one page, taken from its
SEC EDGAR XBRL filings. Every number opens a page that shows the filing, fiscal period
and us-gaap line item it came from, with a link to the filing on sec.gov; derived
numbers show their formula and the source of each input. The same page lists the
company's recent material events from its 8-K filings, sorted into categories. FinLens
explains companies. It never predicts prices or gives investment advice.

### Features in v1

| PRD id | Feature | What works | Issues / PRs |
| --- | --- | --- | --- |
| F1 | Find a company | Search by ticker (any case) or name prefix (up to 10 matches); an unknown ticker gets suggestions. Works without JavaScript. | [#11](https://github.com/irisonly9716/finlens/issues/11), [#4](https://github.com/irisonly9716/finlens/issues/4), [#33](https://github.com/irisonly9716/finlens/issues/33) |
| F2 | Company page | 12 canonical metrics for the last 5 fiscal years and 4 quarters, with fiscal labels (`FY2025`, `Q2 FY2025`), derived Q4, restatements (latest filing wins), consistency flags, and "—" with a reason instead of `0` for missing data. | [#12](https://github.com/irisonly9716/finlens/issues/12), [#14](https://github.com/irisonly9716/finlens/issues/14) |
| F3 | Source drill-down | A server-rendered page for every number: form, fiscal period, filing date, concept, accession number and the sec.gov filing link, or the formula and each input's source. | [#15](https://github.com/irisonly9716/finlens/issues/15) |
| F5 | Recent developments | The company's 8-K and 8-K/A filings from the last 90 days with their F5-6 categories and severity and a sec.gov link, then up to 10 news headlines from the last 30 days via the [GDELT Project](https://www.gdeltproject.org/), plus the disclaimer. A Vercel Cron job fetches the headlines once a day; page views never call GDELT. | [#17](https://github.com/irisonly9716/finlens/issues/17), [#18](https://github.com/irisonly9716/finlens/issues/18) |
| F6 | Sign-in and watchlist | Email and password sign-in (Supabase Auth); a private watchlist of up to 20 companies (row-level security); change flags since "Mark as seen": new 10-K, 10-Q or 8-K filings, and margins that moved more than 3 percentage points. | [#16](https://github.com/irisonly9716/finlens/issues/16) |

Not in v1:

- **F4 Compare with peers:** only the domain functions are in (peer selection, peer
  margins and percentile rank, [PR #40](https://github.com/irisonly9716/finlens/pull/40)).
  The SIC index, the SEC frames adapter and the UI are backlog
  [#20](https://github.com/irisonly9716/finlens/issues/20).
- **AI summary of recent developments:** backlog
  [#37](https://github.com/irisonly9716/finlens/issues/37). Its citation checkers
  (F5-1, F5-2) are already in `src/lib/domain/`.
- **F7 Fix data quality (admin):** backlog
  [#23](https://github.com/irisonly9716/finlens/issues/23) and
  [#24](https://github.com/irisonly9716/finlens/issues/24).

## Stack

Next.js 16.4 (App Router, Cache Components) · React 19.3 · TypeScript (strict) ·
Tailwind CSS 4 · Zod 4 · Supabase (Postgres, Auth, row-level security) · Vercel
(hosting, Cron) · Vitest 5 and Testing Library · Playwright with the local Chrome ·
GitHub Actions.

## Architecture

```mermaid
graph LR
  U["Browser (works without JavaScript)"] --> PX["src/proxy.ts: ticker case 307"]
  PX --> APP["Next.js App Router: pages, Server Actions, /go"]
  APP --> DOM["src/lib/domain: pure TypeScript"]
  APP --> SRC["src/lib/sources: adapters"]
  SRC --> SEC["SEC EDGAR: tickers, companyfacts, submissions"]
  SRC --> DB[("Supabase: Auth + Postgres with RLS")]
  CRON["Vercel Cron, daily 09:00 UTC"] --> JOB["/api/cron/news"]
  JOB --> GDELT["GDELT DOC 2.0 API"]
  JOB --> DB
  CI["GitHub Actions: lint, typecheck, test, build, e2e, security"] --> VC["Vercel: preview per PR, production on main"]
```

- **`src/lib/domain/`:** pure TypeScript with no I/O and no clock: XBRL concept
  resolution, fiscal periods, derived Q4, restatements, consistency checks, 8-K
  categories, citation checks, watchlist flags and peer percentiles. Missing data is
  `null` with a reason, never `0`.
- **`src/lib/sources/`:** thin adapters for SEC EDGAR (descriptive `User-Agent`, at
  most 10 requests a second, cached with `"use cache"`), GDELT and Supabase. Every
  external call runs on the server.
- **Daily news job:** Vercel Cron calls `/api/cron/news` once a day. It fetches GDELT
  headlines at least 5 seconds apart and stores only the headline, publisher domain,
  URL and time in Supabase. Pages read that table.
- **`src/app/`:** pages, Server Actions and route handlers. Search, the company page
  and the source page render in one response, so they work without JavaScript.
  Redirects happen before rendering, in `src/proxy.ts` and the `/go` route handler,
  because Cache Components fixes the status at `200` once the shell is sent
  ([#33](https://github.com/irisonly9716/finlens/issues/33)).

The full design (data sources, caching, auth, security, CI/CD) is in
[PRD §7](docs/PRD.md#7-technical-requirements).

## Local setup

You need Node.js 26 (`"engines": { "node": "26.x" }` in `package.json`; the repo has
no `.nvmrc`), npm, Google Chrome for the E2E tests, and a Supabase project (the free
plan works).

1. Install the dependencies:

   ```bash
   npm ci
   ```

2. Copy `.env.example` to `.env.local` and fill in your own values. `.env.example`
   lists the names only, with a comment for each. Never commit `.env.local`.
   - `SEC_USER_AGENT` (server-only): a descriptive name and a contact email, as SEC's
     fair-access rules require.
   - `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: from your
     Supabase project.
   - Optional: the `E2E_USER_*` names, for the F6 E2E tests. Without them those tests
     skip.
   - Optional: `SUPABASE_SECRET_KEY` and `CRON_SECRET` (server-only), only to run the
     news job locally. Production keeps them in Vercel.
3. Create a Supabase project. In its SQL editor, run the files in
   [`supabase/migrations/`](supabase/migrations/) in order (oldest file name first).
   The auth settings are in [docs/deploy.md](docs/deploy.md#auth-settings-16).
4. Start the app and open <http://localhost:3000>:

   ```bash
   npm run dev
   ```

5. Turn on the pre-commit secrets check, once per clone:

   ```bash
   git config core.hooksPath .githooks
   ```

   [`.githooks/pre-commit`](.githooks/pre-commit) runs
   [gitleaks](https://github.com/gitleaks/gitleaks) on the staged changes when
   `gitleaks` is on your `PATH`. Without it, the commit goes through with a notice, and
   the gitleaks job in CI still checks every PR.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Next dev server on <http://localhost:3000> |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm test` | Unit and component tests (Vitest) |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:coverage` | Tests with line coverage of `src/lib/domain/`; fails under 80% |
| `npm run typecheck` | `next typegen && tsc --noEmit` |
| `npm run lint` | ESLint 9 |
| `npm run format` | Prettier: format the code (`.prettierrc.json`; Markdown and the SEC JSON fixtures are skipped) |
| `npm run format:check` | Prettier: check only, as CI does |
| `npm run test:e2e` | Playwright E2E against `next dev` on port 3000 (reuses a running dev server) |
| `npm run test:e2e:prod` | Playwright E2E against `next build && next start` on port 3100 |

## Tests and CI

- **Unit tests** (`src/**/*.test.{ts,tsx}`): Vitest. `src/lib/domain/` is written
  test-first (a red commit before every green commit), with fixtures from real SEC
  JSON excerpts in `src/lib/domain/__fixtures__/`. Adapters are mocked.
- **E2E tests** (`e2e/`): Playwright with the local Chrome and 1 worker, because the
  tests call SEC. They cover search, the company page, the source pages, recent
  developments, sign-in, the watchlist and its privacy, page titles, and status codes
  without JavaScript. The watchlist specs sign in as two shared test users, so don't run
  them locally while the CI `e2e` job runs: the runs would delete each other's rows.
- **Coverage:** `src/lib/domain/` has 100% line coverage (the CI gate is 80%). Across
  all of `src`, line coverage is 75.12% (measured Dec 13, 2026, with
  `npx vitest run --coverage --coverage.include="src/**/*.{ts,tsx}"`, test files and
  fixtures excluded; that run then fails the 80% gate, which is meant for the domain only).
- **CI** ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs on every PR and
  on every push to `main`, on Node 26. The checks are required on `main`.

  | Job | What it does |
  | --- | --- |
  | `lint` | `npm run lint` (ESLint), then `npm run format:check` (Prettier; Markdown docs and the SEC JSON fixtures are skipped) |
  | `typecheck` | `npm run typecheck` (after `lint`) |
  | `test` | `npm run test:coverage`, uploads the coverage report (after `typecheck`) |
  | `build` | `npm run build` (after `test`) |
  | `e2e` | `npm run test:e2e:prod`: the full E2E suite against a production build, with the SEC `User-Agent`, the Supabase settings and two test users from GitHub secrets and variables; uploads the Playwright report when it fails (after `build`). Only one `e2e` job runs at a time across all PRs and pushes to `main`, because they share the test users. GitHub keeps one waiting job: a third run cancels the one already waiting, and that cancelled required check needs a re-run |
  | `security` | `npm audit --audit-level=high`, CodeQL for JavaScript and TypeScript, and gitleaks over the full history (runs in parallel) |
  | `claude-review` | Advisory AI review in its own workflow ([`.github/workflows/claude-review.yml`](.github/workflows/claude-review.yml)), not a required check. On each non-draft PR from this repository, Claude Code reads the diff, CLAUDE.md, the PRD and the linked issue with read-only tools and writes a C.L.E.A.R. review (Context, Logic, Evidence, Architecture, Risk). A second job without AI posts it as one PR comment and updates that comment on every push |

  To turn on `claude-review`, add one repository secret (Settings → Secrets and variables
  → Actions): `CLAUDE_CODE_OAUTH_TOKEN` from `claude setup-token` (needs a paid Claude
  plan), or `ANTHROPIC_API_KEY` from the Claude Console. Without either secret the job
  writes a notice to its summary and passes. No GitHub App is needed: the workflow's own
  `GITHUB_TOKEN` posts the comment.

The numbers at the end of each sprint are in the
[Sprint 1 review](docs/sprints/sprint-1/review.md) and the
[Sprint 2 review](docs/sprints/sprint-2/review.md).

## Deploy

Vercel deploys `main` to production and builds a preview for every PR. Supabase hosts
the database and Auth. Environment variables per environment, migrations, caching and
a smoke check: [docs/deploy.md](docs/deploy.md).

## How AI tools were used

I built FinLens with Claude Code. The setup is in the repo:

- **[CLAUDE.md](CLAUDE.md):** commands, coding conventions, strict TDD for
  `src/lib/domain/`, and a do/don't list. It imports the PRD, so every session starts
  from the spec.
- **[`/tdd-ac` skill](.claude/skills/tdd-ac/):** red → green → refactor for one
  acceptance criterion, from its GitHub issue to a PR. The
  [CHANGELOG](.claude/skills/tdd-ac/CHANGELOG.md) says why v2 changed after the first
  run.
- **[protect-env hook](.claude/hooks/protect-env.mjs):** blocks editing, writing or
  naming any `.env*` file except `.env.example`. Permission rules in
  [`.claude/settings.json`](.claude/settings.json) allow the routine loop (tests, lint,
  typecheck, commits) and ask before `git push` and `npm install`.
- **Writer/reviewer loop with C.L.E.A.R.:** after a session opens a PR, the
  [`/clear-review` skill](.claude/skills/clear-review/) hands it to the read-only
  [`clear-reviewer` agent](.claude/agents/clear-reviewer.md). The agent reviews it for
  Context, Logic, Evidence, Architecture and Risk (OWASP Top 10 and AI pitfalls such as
  happy-path-only logic or invented APIs) and the skill posts one PR comment. The
  writer fixes the findings and replies on the PR; I review before merging. The
  agent's Bash is limited to `git`/`gh` read commands by
  [a hook](.claude/hooks/readonly-bash.mjs).
- **AI PR review in CI:** the [`claude-review` workflow](.github/workflows/claude-review.yml)
  runs claude-code-action on every PR and posts one C.L.E.A.R. review comment, updated
  on each push. It is advisory: the required checks and my review decide merges.
- **[quality-gate Stop hook](.claude/hooks/quality-gate.mjs):** before Claude ends a
  turn with uncommitted code changes, it runs `npm run lint` and the related Vitest
  tests. If one fails, Claude gets one more turn to fix it (without editing tests). CI
  checks the committed code.
- **[pre-commit hook](.githooks/pre-commit):** gitleaks on the staged changes
  (Local setup, step 5).
- **[PR template](.github/pull_request_template.md):** the AI Disclosure block
  (% AI-generated, AI tool, human review, security check), a C.L.E.A.R. checklist and
  the Definition of Done.
- **[Playwright MCP](docs/mcp-setup.md):** Claude drove the local Chrome against the
  dev server to check pages before writing E2E tests. That is how the no-JavaScript
  search bug was found ([PR #6](https://github.com/irisonly9716/finlens/pull/6)).
- **One session per issue:** from Dec 6, each issue got its own Claude Code session,
  branch and PR. In Sprint 2, several sessions ran at the same time in separate git
  worktrees. I made the product decisions (scope cuts, spec changes, test
  corrections) and merged every PR myself.

### Security gates

AI review is one layer on top of deterministic checks, not a replacement for them.

- **Secrets:** gitleaks before each commit (pre-commit hook), gitleaks over the full
  history in CI, and GitHub secret scanning with push protection.
- **Dependencies:** `npm audit --audit-level=high` in CI; every new package needs my OK.
- **Static analysis (SAST):** CodeQL for JavaScript and TypeScript in CI.
- **AI security review:** the Risk part of the `clear-reviewer` agent, and the
  advisory `claude-review` job in CI, which reviews every PR with read-only tools
  ([Tests and CI](#tests-and-ci)).
- **Definition of Done:** security criteria in the PR template and CLAUDE.md (Zod on
  every input, RLS on user-owned tables, no secrets, CI green, human review).
- **Rules:** CLAUDE.md lists the OWASP Top 10:2025 with one FinLens rule each.

## Known limitations and backlog

- Open backlog: [all open enhancement issues](https://github.com/irisonly9716/finlens/issues?q=is%3Aissue+is%3Aopen+label%3Aenhancement)
  - [#37](https://github.com/irisonly9716/finlens/issues/37) AI summary of recent developments (OpenAI SDK)
  - [#25](https://github.com/irisonly9716/finlens/issues/25) Eval of the AI summary on ~20 saved company bundles
  - [#23](https://github.com/irisonly9716/finlens/issues/23) F7-1 admin page for data-quality flags
  - [#24](https://github.com/irisonly9716/finlens/issues/24) F7-2 concept overrides
  - [#20](https://github.com/irisonly9716/finlens/issues/20) F4 peers: the SIC index, frames adapter and UI
    ([plan](docs/plans/f4-peers.md))
- The company page has no peer ranking yet (F4, above).
- SEC responses are cached in memory per server instance (`"use cache"`), so a cold
  instance fetches from SEC again. The daily SEC refresh job in the PRD is not built.
- **News headlines are often empty.** The job runs once a day (the Vercel Hobby plan
  allows one cron run a day). GDELT's free API is busy: on 2026-12-13, 3 of 4 test
  requests from a home connection, at least 6 s apart, got HTTP 429, and requests from
  Vercel got 429s and dropped connections. The job retries a throttled request once
  after 30 s ([PR #45](https://github.com/irisonly9716/finlens/pull/45)). GDELT also
  matches the name anywhere in an article, and FinLens shows only headlines whose
  title names the company, so few results are left. A news source with a ticker
  filter and redistribution rights would fix this (PRD §7.1 lists the options checked).
- Companies that don't file XBRL statements with the SEC are not covered (PRD §8).
- The Mom Test interviews and the usability test in the PRD were not done.
