# Sprint 1 planning

<!-- Recorded on 2026-12-10. The plan comes from PRD §9 as written on 2026-11-23. Sprint 1 work was committed straight to main, so its issues (#8–#12) were backfilled from the commit history. -->

|               |                                                  |
| ------------- | ------------------------------------------------ |
| Dates         | 2026-11-23 → 2026-12-01 (milestone "Sprint 1")   |
| Product Owner | Arianna Ge                                       |
| Scrum Master  | Arianna Ge                                       |
| Team          | Solo project                                     |

## Sprint goal

A user can search for a US public company by ticker or name, and the app can compute that company's key metrics from SEC XBRL data with tested domain logic.

## Plan (PRD §9, 2026-11-23)

F1, F2 and F3 for ~20 curated companies; Mom Test interviews; CI.

## Selected issues

| #   | Issue                                                                | Estimate | Status |
| --- | -------------------------------------------------------------------- | -------- | ------ |
| 8   | Write the PRD with feature and acceptance-criteria ids               | M        | Done   |
| 9   | Scaffold the Next.js app with TypeScript, Tailwind, ESLint and Vitest | S        | Done   |
| 10  | Add CLAUDE.md and Claude Code permission rules                       | S        | Done   |
| 11  | F1: Find a company by ticker or name                                 | M        | Done   |
| 12  | F2: Key-metrics domain logic (F2-1 to F2-6)                          | M        | Done   |

Estimates: S < 1 h, M 1–4 h, L > 4 h.

Planned but not started:

- **F3 and CI** moved to Sprint 2 (#15, #13).
- **The F2 company page:** the metrics are computed but not shown yet, so the page moved to Sprint 2 (#14).
- **The Mom Test interviews** are not scheduled.

## Order and interfaces

- #9 and #10 came first, so every feature started with tests, conventions and permission rules in place.
- F1 and F2 followed the explore → plan → red → green → refactor loop in CLAUDE.md. `docs/exploration/` and `docs/plans/` hold the F1 notes.
- F2 stays pure domain code in `src/lib/domain/`, with fixtures from real SEC companyfacts excerpts (Apple, JPMorgan Chase), so the Sprint 2 company page only has to fetch and display.

## Definition of done

- The issue's acceptance criteria are checked off
- For `src/lib/domain`, a failing test was committed before the implementation
- `npm test`, `npm run lint` and `npm run typecheck` pass
