# Sprint 2 planning

<!-- Solo project. Started on 2026-12-02 with the PRD's Sprint 2 scope; re-planned on 2026-12-10 (see below). -->

|               |                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------ |
| Dates         | 2026-12-02 → 2026-12-15 (milestone "Sprint 2"); P3 is due in Finals Week (Dec 14–20, exact date on Canvas) |
| Product Owner | Arianna Ge                                                                                       |
| Scrum Master  | Arianna Ge                                                                                       |
| Team          | Solo project                                                                                     |

## Sprint goal

Every Must feature works end to end on the deployed app: search, the company page with key metrics and their sources, the recent-developments brief and a private watchlist. CI runs on every PR. F4 (Should) comes last, if there is time.

## Re-plan on 2026-12-10: three sprints → two

The PRD planned a third sprint (Dec 9–15) for F4, F7, a security audit, the AI eval and polish. With the deadline in Finals Week and one developer, that sprint is merged into this one and the scope is cut to the minimum:

- **F4 (Should)** stays, last in the sprint.
- **Could-have work goes to the backlog** as `enhancement` issues with no milestone: F7-1 (#23), F7-2 (#24) and the AI brief eval (#25).
- **The security audit** is the CI security job in #13.
- **The Mom Test interviews** are not scheduled.

## Selected issues

Done before the re-plan (from the PRD's Sprint 2 scope):

| #   | Issue                                                       | Estimate | Status on 2026-12-10 |
| --- | ----------------------------------------------------------- | -------- | -------------------- |
| 1   | F5-6: Map 8-K item codes to event categories                | S        | Done                 |
| 2   | F5-1: Every cited source id exists in the input bundle      | S        | Done (PR #5)         |
| 4   | F1: Browser check and Playwright E2E test for company search | M        | Done (PR #6)         |
| 3   | F5-2: Citation checker matches numbers to cited sources     | M        | Not started          |

Added on 2026-12-10:

| #   | Issue                                                        | Estimate | Priority |
| --- | ------------------------------------------------------------ | -------- | -------- |
| 13  | Set up CI with GitHub Actions                                | M        | High     |
| 14  | F2: Company page shows key metrics by fiscal year and quarter | M        | High     |
| 15  | F3: See where each number came from                          | M        | High     |
| 16  | F6: Sign in and keep a private watchlist                     | M        | High     |
| 17  | F5: Generate and cache the recent-developments brief         | M        | High     |
| 18  | F5: Fetch news headlines from GDELT on a schedule            | M        | Medium   |
| 19  | Deploy to Vercel with Supabase and per-environment variables | M        | High     |
| 20  | F4: Rank margins against industry peers                      | M        | Medium   |
| 21  | Write the Sprint 1 and Sprint 2 planning docs                | S        | High     |
| 22  | Write the README, sprint reviews and retros                  | M        | High     |

Estimates: S < 1 h, M 1–4 h, L > 4 h. High = Must; Medium = Should, or can slip without breaking the core flow.

## Order

1. **#21 and #13:** this plan, then CI, so every later PR runs the checks.
2. **#3:** F5-2 is pure domain logic, done with `/tdd-ac`.
3. **#14, then #15:** the company page and its source drill-down (F2 + F3), the core of the app.
4. **#19, then #16:** deploy and the Supabase project first, because the watchlist needs Supabase Auth.
5. **#17:** the brief. First decide whether it uses the Claude SDK (maybe): the course subscription doesn't cover API use. Without an API key, the brief shows the categorized 8-K events with their sources and no AI summary. **#18** news follows if there is time, since the brief works from 8-Ks alone.
6. **#20:** F4, if there is time.
7. **#22:** README, the sprint reviews and retros, and the demo.

## Definition of done

- The issue's acceptance criteria are checked off
- For `src/lib/domain`, a failing test was committed before the implementation
- One branch per issue, and its PR says `Closes #N`
- CI is green (once #13 is in)
