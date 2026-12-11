# Sprint 1 planning

<!-- Recorded on 2026-12-10 and updated on 2026-12-11. The first plan comes from PRD §9 as written on 2026-11-23. Work before 2026-12-06 was committed straight to main, so issues #8–#12 were backfilled from the commit history. -->

|               |                                                  |
| ------------- | ------------------------------------------------ |
| Dates         | 2026-11-23 → 2026-12-10 (milestone "Sprint 1")   |
| Product Owner | Arianna Ge                                       |
| Scrum Master  | Arianna Ge                                       |
| Team          | Solo project                                     |

## Sprint goal

A user can search for a US public company by ticker or name, and the app can compute that company's key metrics from SEC XBRL data with tested domain logic. The first checks for the AI brief (8-K categories, cited source ids) are in place, and search is covered by an E2E test.

## Plan

The PRD's first plan (2026-11-23) had three sprints. Sprint 1 (Nov 23 – Dec 1) was F1, F2 and F3 for ~20 curated companies, Mom Test interviews and CI.

On 2026-12-11 the plan became two sprints. Sprint 1 now runs to Dec 10 and holds all the work done so far; everything still open is in Sprint 2 (see the [Sprint 2 plan](../sprint-2/planning.md)).

## Selected issues

| #   | Issue                                                                 | Estimate | Done                    |
| --- | --------------------------------------------------------------------- | -------- | ----------------------- |
| 8   | Write the PRD with feature and acceptance-criteria ids                | M        | Nov 23                  |
| 9   | Scaffold the Next.js app with TypeScript, Tailwind, ESLint and Vitest | S        | Nov 23                  |
| 10  | Add CLAUDE.md and Claude Code permission rules                        | S        | Nov 23                  |
| 11  | F1: Find a company by ticker or name                                  | M        | Nov 23                  |
| 12  | F2: Key-metrics domain logic (F2-1 to F2-6)                           | M        | Nov 23                  |
| 1   | F5-6: Map 8-K item codes to event categories                          | S        | Dec 6                   |
| 2   | F5-1: Every cited source id exists in the input bundle                | S        | Dec 6 (PR #5)           |
| 4   | F1: Browser check and Playwright E2E test for company search          | M        | Dec 6 (PR #6)           |
| 21  | Write the Sprint 1 and Sprint 2 planning docs                         | S        | Dec 10 (PR #26)         |

Estimates: S < 1 h, M 1–4 h, L > 4 h.

Not done in Sprint 1, moved to Sprint 2:

- **F3 and CI** (#15, #13).
- **The F2 company page:** the metrics are computed but not shown yet (#14).
- **F5-2, the citation checker** (#3): opened on Dec 6, not started.

The Mom Test interviews are not scheduled.

## Order and interfaces

- #9 and #10 came first, so every feature started with tests, conventions and permission rules in place.
- F1 and F2 followed the explore → plan → red → green → refactor loop in CLAUDE.md. `docs/exploration/` and `docs/plans/` hold the F1 notes.
- F2 stays pure domain code in `src/lib/domain/`, with fixtures from real SEC companyfacts excerpts (Apple, JPMorgan Chase), so the Sprint 2 company page only has to fetch and display.
- From Dec 6, each issue got its own branch and PR. F5-6 and F5-1 went through the `/tdd-ac` skill. The F1 E2E test was written with the Playwright MCP server, and it found a bug: search did not work without JavaScript. That bug was fixed in the same PR.

## Definition of done

- The issue's acceptance criteria are checked off
- For `src/lib/domain`, a failing test was committed before the implementation
- `npm test`, `npm run lint` and `npm run typecheck` pass
- From Dec 6: one branch per issue, and its PR says `Closes #N`
