# Sprint 2 planning

<!-- Solo project. Planned on 2026-12-10 and updated on 2026-12-11, when the work done through Dec 10 moved into Sprint 1. -->

|               |                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------ |
| Dates         | 2026-12-11 → 2026-12-15 (milestone "Sprint 2"); P3 is due in Finals Week (Dec 14–20, exact date on Canvas) |
| Product Owner | Arianna Ge                                                                                       |
| Scrum Master  | Arianna Ge                                                                                       |
| Team          | Solo project                                                                                     |

## Sprint goal

Every Must feature works end to end on the deployed app: search, the company page with key metrics and their sources, the recent-developments brief and a private watchlist. CI runs on every PR. F4 (Should) comes last, if there is time.

## Re-plan: three sprints → two

The PRD planned three sprints: Nov 23 – Dec 1, Dec 2 – 8 (F5, F6) and Dec 9 – 15 (F4, F7, security audit, AI eval, polish). With the deadline in Finals Week and one developer, they become two:

- **Sprint 1 (Nov 23 – Dec 10)** holds all the work done so far: #1, #2, #4, #8–#12 and #21.
- **Sprint 2 (Dec 11 – Dec 15)** holds everything still open, with the scope cut to the minimum:
  - **F4 (Should)** stays, last in the sprint.
  - **Could-have work goes to the backlog** as `enhancement` issues with no milestone: F7-1 (#23), F7-2 (#24) and the AI brief eval (#25).
  - **The security audit** is the CI security job in #13.
  - **The Mom Test interviews** are not scheduled.

## Selected issues

Carried over from Sprint 1:

| #   | Issue                                                   | Estimate | Priority |
| --- | ------------------------------------------------------- | -------- | -------- |
| 3   | F5-2: Citation checker matches numbers to cited sources | M        | High     |

New in Sprint 2:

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
| 22  | Write the README, sprint reviews and retros                  | M        | High     |

Estimates: S < 1 h, M 1–4 h, L > 4 h. High = Must; Medium = Should, or can slip without breaking the core flow.

## Order

1. **#13:** CI first, so every later PR runs the checks.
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
- The card is in Done on the [project board](https://github.com/users/irisonly9716/projects/2)
