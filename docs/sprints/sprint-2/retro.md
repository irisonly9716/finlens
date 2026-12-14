# Sprint 2 retro

<!-- Written on 2026-12-13, based on the repo history of Sprint 2 up to cb72f94. -->

|               |                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------ |
| Dates         | 2026-12-11 → 2026-12-15 (milestone "Sprint 2")                                                   |
| Product Owner | Arianna Ge                                                                                       |
| Scrum Master  | Arianna Ge                                                                                       |
| Team          | Solo project                                                                                     |
| Review        | [review.md](review.md)                                                                           |

## Went well

- I ran one Claude Code session per issue. Each session had its own git worktree,
  branch and PR, and several ran at the same time. 12 PRs were merged in two days.
- I set up CI first (#13). After that, every PR ran lint, typecheck, tests, build,
  E2E and the security checks before I merged it.
- E2E tests with JavaScript turned off caught real problems. On a production build,
  redirects and "not found" pages returned 200 with a blank page (#33). Now CI runs
  the E2E tests against a production build.
- Unit tests grew from 122 to 512, and domain line coverage stayed at 100%.
- I cut scope when time was short, but the core flow still works end to end on the
  live site.

## Didn't go well

- Cache Components surprised me. The page shell is sent first, so the status is
  already 200 before `redirect()` or `notFound()` runs. I needed redirects in
  `src/proxy.ts` and a `/go` route handler (#33). This took extra time.
- One red test had a wrong idea about the fixture. It expected a JPMorgan quarterly
  net margin, but the fixture has no quarterly revenue for JPMorgan. The rule is
  "never edit a test to make it pass", so the fix needed my OK. I said yes, and only
  that one line changed.
- I cut the AI summary (#37) because the course subscription doesn't cover API use,
  and I had no API budget. It was hard, because it was a big idea in my PRD. But the
  app is still useful without it.
- F4 was bigger than I thought. SEC has no API that lists the companies in one
  industry code, so I only shipped the domain functions.
- PR #41 had two issues in it (F6-2 and F5). A big PR is harder to review.

## Try next time

- Test a production build with JavaScript off from the start, not only `next dev`.
- Check API cost and access before I put an AI feature in the plan.
- Check that a data source really has the API I need before I plan a feature on it.
- Look at the fixture data before I write a red test, so the test expects what the
  data really has.
- Keep one issue per PR.
