# Sprint 1 standups

<!-- At least 3 per partner per sprint. Always name issue numbers. -->

Solo project, so no Slack channel. I wrote the entries marked (written later) on Dec 13, 2026 from the git history, PRs and issues. Times are US Eastern. Sprint 1 ran from 2026-11-23 to 2026-12-10.

## 2026-11-23 · Arianna (written later)

- **Done:**
  - #8: the PRD, with an id for every acceptance criterion. GDELT for news, after a license check.
  - #9: the Next.js scaffold with TypeScript, Tailwind, ESLint and Vitest.
  - #10: CLAUDE.md and the Claude Code allow/ask/deny rules.
  - #11: F1 search by ticker or name, red then green for F1-1 to F1-3.
  - #12: F2-1 to F2-6, test first with real Apple and JPMorgan SEC data. F2-3 now uses each fact's own dates, not `fy`/`fp`.
- **Next:** F3, CI and the Mom Test interviews, to finish Sprint 1 by Dec 1 as first planned.
- **Blockers:** None noted.

## 2026-12-06 · Arianna (written later)

- **Done:**
  - Opened #1–#4.
  - #1: wrote the `/tdd-ac` skill and used it for F5-6. The red step failed at import, so no test really ran. Fixed that in skill v2.
  - #2: F5-1 with v2, on its own branch (PR #5).
  - #4: Playwright E2E for search (PR #6). It found that search didn't work without JavaScript, and I fixed it in the same PR.
  - PR #7: the protect-env hook and the Playwright MCP setup doc.
- **Next:** #3 (F5-2). F3 and CI are not started yet.
- **Blockers:** None noted.

## 2026-12-10 · Arianna (written later)

- **Done:**
  - #21: the Sprint 1 and Sprint 2 plans (PR #26). Three sprints became two, because the deadline is in Finals Week and I work alone.
  - Opened #13–#20 and #22 for Sprint 2, and #23–#25 for the backlog. Backfilled #8–#12 for the early work I committed straight to `main`.
- **Next:** Sprint 2 starts tomorrow: CI (#13) first, then #3, #14 and #15.
- **Blockers:** None noted. Open question for #17: the course subscription doesn't cover API use, so can the brief use a model API?
