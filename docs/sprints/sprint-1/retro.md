# Sprint 1 retro

<!-- Written on 2026-12-13, based on the repo history of Sprint 1. -->

|               |                                                  |
| ------------- | ------------------------------------------------ |
| Dates         | 2026-11-23 → 2026-12-10 (milestone "Sprint 1")   |
| Product Owner | Arianna Ge                                       |
| Scrum Master  | Arianna Ge                                       |
| Team          | Solo project                                     |
| Review        | [review.md](review.md)                           |

## Went well

- I wrote the PRD first and gave every rule an id, like `F2-2`. Test names and commit
  messages use the same ids. So it is easy to see which test checks which rule.
- Strict TDD for the domain code worked for me. Every F2 rule has a red commit and
  then a green commit. Domain line coverage was 100% at the end of the sprint.
- Real SEC data taught me something. The `fy` and `fp` fields describe the filing,
  not the number, so the older numbers in a filing get the filing's year. I changed
  the PRD (F2-3) to use each fact's own dates.
- The Playwright MCP found a real bug. Without JavaScript, search was stuck on
  "Searching…". I fixed it in the same PR (#6).
- After the first run of my `/tdd-ac` skill, I made v2 from what went wrong. The
  [CHANGELOG](../../../.claude/skills/tdd-ac/CHANGELOG.md) explains each change.

## Didn't go well

- After Nov 23, I made no commits until Dec 6. The first plan (Sprint 1 ends Dec 1)
  did not match what really happened, so I had to re-plan on Dec 11.
- Before Dec 6, I committed straight to `main`, with no issues and no PRs. Later I had
  to create issues #8–#12 from the commit history.
- In the first `/tdd-ac` run, the red step failed at import ("Cannot find module"). So
  0 of 22 tests really ran, and the red step proved nothing.
- F3, the company page and CI were planned for Sprint 1, but I moved them to Sprint 2.
  At the end of the sprint, the company page only showed the name, ticker and CIK.
- I did not schedule the Mom Test interviews.

## Try next time

- Open an issue and a branch for each task from the first day.
- Set up CI first, so every change runs the checks.
- Show something on the page early, not only domain logic in tests.
- Plan by the real calendar, and check the plan every week.
- Always see each new test fail on its own before I write the code.
