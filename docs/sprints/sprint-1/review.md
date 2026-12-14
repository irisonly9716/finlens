# Sprint 1 review

<!-- Written on 2026-12-13, after Sprint 2's last feature PR (#41). The numbers are measured on 2a7bc83, the last commit of Sprint 1 (docs only; the code is the same as on Dec 10). Issues #8–#12 were backfilled from the commit history on 2026-12-11. -->

|               |                                                  |
| ------------- | ------------------------------------------------ |
| Dates         | 2026-11-23 → 2026-12-10 (milestone "Sprint 1")   |
| Product Owner | Arianna Ge                                       |
| Scrum Master  | Arianna Ge                                       |
| Team          | Solo project                                     |
| Plan          | [planning.md](planning.md)                       |
| Standups      | [standups.md](standups.md)                       |

## Sprint goal

> A user can search for a US public company by ticker or name, and the app can compute
> that company's key metrics from SEC XBRL data with tested domain logic. The first
> checks for the AI brief (8-K categories, cited source ids) are in place, and search
> is covered by an E2E test.

**Met.** Search by ticker or name works, also without JavaScript. The F2 domain logic
(F2-1 to F2-6) is done test-first with real SEC fixtures. The F5-6 and F5-1 checks are
in, and search has a Playwright E2E test. The company page was only a stub (name,
ticker, CIK): showing the metrics was planned for Sprint 2 (#14).

## Issues and PRs

| #                                                         | Issue                                                                 | PR                                                       | Status | Done      |
| --------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------- | ------ | --------- |
| [8](https://github.com/irisonly9716/finlens/issues/8)     | Write the PRD with feature and acceptance-criteria ids                | — (committed to `main`)                                  | Closed | Nov 22–23 |
| [9](https://github.com/irisonly9716/finlens/issues/9)     | Scaffold the Next.js app with TypeScript, Tailwind, ESLint and Vitest | — (committed to `main`)                                  | Closed | Nov 22    |
| [10](https://github.com/irisonly9716/finlens/issues/10)   | Add CLAUDE.md and Claude Code permission rules                        | — (committed to `main`)                                  | Closed | Nov 23    |
| [11](https://github.com/irisonly9716/finlens/issues/11)   | F1: Find a company by ticker or name                                  | — (committed to `main`)                                  | Closed | Nov 23    |
| [12](https://github.com/irisonly9716/finlens/issues/12)   | F2: Key-metrics domain logic (F2-1 to F2-6)                           | — (committed to `main`)                                  | Closed | Nov 23    |
| [1](https://github.com/irisonly9716/finlens/issues/1)     | F5-6: Map 8-K item codes to event categories                          | — (committed to `main`, first `/tdd-ac` run)             | Closed | Dec 6     |
| [2](https://github.com/irisonly9716/finlens/issues/2)     | F5-1: Every cited source id exists in the input bundle                | [#5](https://github.com/irisonly9716/finlens/pull/5)     | Merged | Dec 6     |
| [4](https://github.com/irisonly9716/finlens/issues/4)     | F1: Browser check and Playwright E2E test for company search          | [#6](https://github.com/irisonly9716/finlens/pull/6)     | Merged | Dec 6     |
| —                                                         | protect-env hook, Playwright MCP setup doc, CLAUDE.md extensions      | [#7](https://github.com/irisonly9716/finlens/pull/7)     | Merged | Dec 6     |
| [21](https://github.com/irisonly9716/finlens/issues/21)   | Write the Sprint 1 and Sprint 2 planning docs                         | [#26](https://github.com/irisonly9716/finlens/pull/26)   | Merged | Dec 10    |

Dates are US Eastern time. Board: [FinLens project](https://github.com/users/irisonly9716/projects/2).

## Cut or moved

- **Three sprints became two** (re-plan on 2026-12-11). With the deadline in Finals
  Week and one developer, Sprint 1 grew to Dec 10 and took all the work done so far.
  Everything still open moved to Sprint 2.
- **Moved to Sprint 2:** F3 (#15), CI (#13), the F2 company page (#14) and the F5-2
  citation checker (#3). The first plan had F3 and CI in Sprint 1.
- **Not scheduled:** the Mom Test interviews (PRD §2). The ~20 curated companies are
  still an open question in the PRD; the tests use Apple and JPMorgan Chase.

## Numbers at the end of the sprint

Measured on commit `2a7bc83`.

| What                              | Value                                                                                   |
| --------------------------------- | --------------------------------------------------------------------------------------- |
| Unit tests (`npm test`)           | 122 passed, 12 files                                                                    |
| `src/lib/domain` line coverage    | 100% (217 / 217 lines; `npm run test:coverage`)                                         |
| E2E tests                         | 7, all in `e2e/f1-search.spec.ts`, 7 / 7 passed locally (PR #6). No CI run: CI came in Sprint 2 (#13). |
| CI jobs                           | None yet                                                                                |

## Demo at the end of the sprint

1. Search "aapl" (lowercase) and land on Apple's page with its SEC CIK `0000320193`.
2. Search "micro": at most 10 companies whose name starts with it.
3. Search "MSFX": "Did you mean:" with a link to MSFT. "ZZZZQ": an empty state, not an
   error page.
4. Search with JavaScript turned off: it still works (the bug the E2E test found,
   fixed in PR #6).
5. `npm test` and `npm run test:coverage`: the F2 rules (concept fallbacks, derived
   Q4, fiscal periods, missing inputs, restatements, consistency) all pass with real
   SEC excerpts.
