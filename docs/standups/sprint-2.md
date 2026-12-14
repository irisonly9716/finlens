# Sprint 2 standups

Sprint 2: Dec 11 – Dec 15, 2026 ([plan](../sprints/sprint-2/planning.md),
[review](../sprints/sprint-2/review.md), [retro](../sprints/sprint-2/retro.md)).
Solo project. The format and how these entries were written: [README](README.md).

## Dec 11, 2026 (written later from the record)

**Done since Dec 10**

- Just after midnight, I moved all the work done through Dec 10 into Sprint 1
  ([2a7bc83](https://github.com/irisonly9716/finlens/commit/2a7bc83)). Sprint 1 now
  runs Nov 23 – Dec 10 and holds the nine done issues. Sprint 2 runs Dec 11 – Dec 15
  with the ten open issues, and F5-2
  ([#3](https://github.com/irisonly9716/finlens/issues/3)) is carried over.
- No other commits on Dec 11.

**Next**

- The order in the Sprint 2 plan: CI
  ([#13](https://github.com/irisonly9716/finlens/issues/13)), F5-2
  ([#3](https://github.com/irisonly9716/finlens/issues/3)), the company page
  ([#14](https://github.com/irisonly9716/finlens/issues/14)) and F3
  ([#15](https://github.com/irisonly9716/finlens/issues/15)). Then the deploy
  ([#19](https://github.com/irisonly9716/finlens/issues/19)) and the watchlist
  ([#16](https://github.com/irisonly9716/finlens/issues/16)), the brief
  ([#17](https://github.com/irisonly9716/finlens/issues/17)) and news
  ([#18](https://github.com/irisonly9716/finlens/issues/18)). F4
  ([#20](https://github.com/irisonly9716/finlens/issues/20)) comes last, if there is
  time, and then the README and retros
  ([#22](https://github.com/irisonly9716/finlens/issues/22)).

**Blockers**

- None written down.
- Still open: can the brief (#17) use a model API? The course subscription doesn't
  cover API use.

**Based on:** [2a7bc83](https://github.com/irisonly9716/finlens/commit/2a7bc83);
[the Sprint 2 plan](../sprints/sprint-2/planning.md); the git log (the next commit is
on Dec 12).

## Dec 12, 2026 (written later from the record)

This entry covers Dec 12 until midnight. The deploy work went on after midnight, so
its PR is in the Dec 13 entry.

**Done since Dec 11**

- CI ([#13](https://github.com/irisonly9716/finlens/issues/13),
  [PR #27](https://github.com/irisonly9716/finlens/pull/27)): lint → typecheck → test
  → build → e2e, plus a security job (npm audit, CodeQL, gitleaks). npm audit found
  advisories in cross-spawn and minimatch, so I updated them in the same PR
  ([c2cfb7b](https://github.com/irisonly9716/finlens/commit/c2cfb7b)).
- F5-2, the citation checker
  ([#3](https://github.com/irisonly9716/finlens/issues/3),
  [PR #28](https://github.com/irisonly9716/finlens/pull/28)): red
  [be860e5](https://github.com/irisonly9716/finlens/commit/be860e5), green
  [c643de4](https://github.com/irisonly9716/finlens/commit/c643de4).
- The company page with key metrics by fiscal year and quarter, also without
  JavaScript ([#14](https://github.com/irisonly9716/finlens/issues/14),
  [PR #30](https://github.com/irisonly9716/finlens/pull/30)): red
  [d7bd9d5](https://github.com/irisonly9716/finlens/commit/d7bd9d5), green
  [8a15724](https://github.com/irisonly9716/finlens/commit/8a15724).
- F3, a source page for every number with its filing on sec.gov
  ([#15](https://github.com/irisonly9716/finlens/issues/15),
  [PR #31](https://github.com/irisonly9716/finlens/pull/31)): red
  [8cd999e](https://github.com/irisonly9716/finlens/commit/8cd999e), green
  [826426e](https://github.com/irisonly9716/finlens/commit/826426e). The E2E test
  opens the source page of every number for 3 companies.
- The deploy ([#19](https://github.com/irisonly9716/finlens/issues/19)): I wrote the
  plan and the deploy docs, and added the live production URL to the README on the
  deploy branch ([a8843fd](https://github.com/irisonly9716/finlens/commit/a8843fd)).
- I opened two bugs:
  [#29](https://github.com/irisonly9716/finlens/issues/29) (F5-2 skips a summary
  number after a month name, as if it were a date) and
  [#32](https://github.com/irisonly9716/finlens/issues/32) (the company and source
  pages all share one title, WCAG 2.4.2).

**Next**

- Finish the deploy PR (#19). Then the watchlist (#16), because it needs Supabase
  Auth.
- Fix the bugs #29 and #32.

**Blockers**

- None written down.

**Based on:** PRs [#27](https://github.com/irisonly9716/finlens/pull/27),
[#28](https://github.com/irisonly9716/finlens/pull/28),
[#30](https://github.com/irisonly9716/finlens/pull/30) and
[#31](https://github.com/irisonly9716/finlens/pull/31); issues
[#29](https://github.com/irisonly9716/finlens/issues/29) and
[#32](https://github.com/irisonly9716/finlens/issues/32); the commits above;
[the Sprint 2 plan](../sprints/sprint-2/planning.md).

## Dec 13, 2026 (written on the day, at about 9 p.m.)

**Done since Dec 12**

- The deploy ([#19](https://github.com/irisonly9716/finlens/issues/19),
  [PR #34](https://github.com/irisonly9716/finlens/pull/34)): FinLens is live at
  <https://finlens-mauve.vercel.app>. Production deploys from `main`, and every PR
  gets a preview.
- The production smoke check found a bug
  ([#33](https://github.com/irisonly9716/finlens/issues/33)): without JavaScript,
  redirects and "not found" pages returned 200 with a blank page. With Cache
  Components, the page shell is sent first. I moved the redirects into
  `src/proxy.ts` and a `/go` route handler, and CI now runs the E2E tests against a
  production build ([PR #35](https://github.com/irisonly9716/finlens/pull/35)).
- F6-1 ([#16](https://github.com/irisonly9716/finlens/issues/16),
  [PR #36](https://github.com/irisonly9716/finlens/pull/36)): sign up, sign in and a
  private watchlist with row-level security. An E2E test checks that user B can't
  read or delete user A's rows.
- I fixed the bugs #29 ([PR #38](https://github.com/irisonly9716/finlens/pull/38))
  and #32 ([PR #39](https://github.com/irisonly9716/finlens/pull/39)).
- F4 ([#20](https://github.com/irisonly9716/finlens/issues/20),
  [PR #40](https://github.com/irisonly9716/finlens/pull/40)): only the domain
  functions (peer selection, peer margins and the percentile rank). SEC has no API
  that lists the companies with one SIC code, so the rest stays in #20.
- F6-2 and F5 ([#16](https://github.com/irisonly9716/finlens/issues/16),
  [#17](https://github.com/irisonly9716/finlens/issues/17),
  [PR #41](https://github.com/irisonly9716/finlens/pull/41)): watchlist change flags
  with "Mark as seen", and "Recent developments" with the 8-K filings of the last 90
  days. One of my red tests expected a JPMorgan quarterly net margin, but the fixture
  has no quarterly revenue for JPMorgan. I said OK to change only that one line
  ([086079e](https://github.com/irisonly9716/finlens/commit/086079e)).
- F5-7, GDELT news ([#18](https://github.com/irisonly9716/finlens/issues/18),
  [PR #42](https://github.com/irisonly9716/finlens/pull/42)): a daily cron stores
  the headlines, and the company page shows them. After the first production runs I
  made two fixes: table grants for the cron
  ([PR #44](https://github.com/irisonly9716/finlens/pull/44)) and one retry when
  GDELT is busy ([PR #45](https://github.com/irisonly9716/finlens/pull/45)).
- The README, the sprint reviews and the retros
  ([#22](https://github.com/irisonly9716/finlens/issues/22),
  [PR #43](https://github.com/irisonly9716/finlens/pull/43)).
- A decision: no AI summary in v1. The course subscription doesn't cover API use, so
  the summary moved to the backlog
  ([#37](https://github.com/irisonly9716/finlens/issues/37)).
- `npm test`: 520 passed after PR #45 (122 at the end of Sprint 1).

**Next** (tonight)

- A PR with the Claude Code review kit, quality hooks and security docs.
- A PR with an AI PR review in CI (claude-code-action).
- A PR with these standups ([#47](https://github.com/irisonly9716/finlens/issues/47)).
- The closing touches for the README
  ([PR #46](https://github.com/irisonly9716/finlens/pull/46)). It waits for the demo
  video link.
- The blog post, the reflection and the demo video.

**Blockers**

- GDELT is often busy. The first cron run after PR #44 stored no headlines: one 429
  and two dropped connections, because Vercel's outbound IPs are shared. PR #45
  retries once. If GDELT keeps refusing Vercel's IPs, the headlines stay empty. Then
  the next step would be a scheduled GitHub Actions job (other IPs), but that is not
  planned yet.

**Based on:** PRs [#34](https://github.com/irisonly9716/finlens/pull/34),
[#35](https://github.com/irisonly9716/finlens/pull/35),
[#36](https://github.com/irisonly9716/finlens/pull/36),
[#38](https://github.com/irisonly9716/finlens/pull/38),
[#39](https://github.com/irisonly9716/finlens/pull/39),
[#40](https://github.com/irisonly9716/finlens/pull/40),
[#41](https://github.com/irisonly9716/finlens/pull/41),
[#42](https://github.com/irisonly9716/finlens/pull/42),
[#43](https://github.com/irisonly9716/finlens/pull/43),
[#44](https://github.com/irisonly9716/finlens/pull/44),
[#45](https://github.com/irisonly9716/finlens/pull/45) and
[#46](https://github.com/irisonly9716/finlens/pull/46); issues
[#33](https://github.com/irisonly9716/finlens/issues/33),
[#37](https://github.com/irisonly9716/finlens/issues/37) and
[#47](https://github.com/irisonly9716/finlens/issues/47);
[the Sprint 2 review](../sprints/sprint-2/review.md) and
[retro](../sprints/sprint-2/retro.md).
