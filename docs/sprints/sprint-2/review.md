# Sprint 2 review

<!-- Written on 2026-12-13 at commit cb72f94 (main after PR #42), before the sprint ends on Dec 15. This docs PR (#43) was still open. -->

|               |                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------ |
| Dates         | 2026-12-11 → 2026-12-15 (milestone "Sprint 2"); P3 is due in Finals Week (Dec 14–20, exact date on Canvas) |
| Product Owner | Arianna Ge                                                                                       |
| Scrum Master  | Arianna Ge                                                                                       |
| Team          | Solo project                                                                                     |
| Plan          | [planning.md](planning.md)                                                                       |
| Standups      | [sprint-2.md](../../standups/sprint-2.md)                                                        |

## Sprint goal

> Every Must feature works end to end on the deployed app: search, the company page
> with key metrics and their sources, the recent-developments brief and a private
> watchlist. CI runs on every PR. F4 (Should) comes last, if there is time.

**Met, with one scope change.** On <https://finlens-mauve.vercel.app>, search, the
company page, the source drill-down, recent developments (8-K events and GDELT
headlines) and the private watchlist with change flags all work, also without
JavaScript. CI runs six jobs on every PR.
The scope change: recent developments ships without the AI summary (decided Dec 13,
see below). F4 got only its domain functions.

## Issues and PRs

| #                                                         | Issue                                                        | PR                                                                                                       | Status                                   | Done   |
| --------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------ |
| [13](https://github.com/irisonly9716/finlens/issues/13)   | Set up CI with GitHub Actions                                | [#27](https://github.com/irisonly9716/finlens/pull/27)                                                   | Closed                                   | Dec 12 |
| [3](https://github.com/irisonly9716/finlens/issues/3)     | F5-2: Citation checker matches numbers to cited sources      | [#28](https://github.com/irisonly9716/finlens/pull/28)                                                   | Closed                                   | Dec 12 |
| [14](https://github.com/irisonly9716/finlens/issues/14)   | F2: Company page shows key metrics by fiscal year and quarter | [#30](https://github.com/irisonly9716/finlens/pull/30)                                                  | Closed                                   | Dec 12 |
| [15](https://github.com/irisonly9716/finlens/issues/15)   | F3: See where each number came from                          | [#31](https://github.com/irisonly9716/finlens/pull/31)                                                   | Closed                                   | Dec 12 |
| [19](https://github.com/irisonly9716/finlens/issues/19)   | Deploy to Vercel with Supabase and per-environment variables | [#34](https://github.com/irisonly9716/finlens/pull/34)                                                   | Closed                                   | Dec 13 |
| [33](https://github.com/irisonly9716/finlens/issues/33)   | No-JS redirects and 404s return 200 in production builds (bug found in this sprint) | [#35](https://github.com/irisonly9716/finlens/pull/35)                            | Closed                                   | Dec 13 |
| [16](https://github.com/irisonly9716/finlens/issues/16)   | F6: Sign in and keep a private watchlist                     | [#36](https://github.com/irisonly9716/finlens/pull/36) (F6-1), [#41](https://github.com/irisonly9716/finlens/pull/41) (F6-2) | Closed                | Dec 13 |
| [17](https://github.com/irisonly9716/finlens/issues/17)   | F5: Recent developments (without the AI summary)             | [#41](https://github.com/irisonly9716/finlens/pull/41)                                                   | Closed                                   | Dec 13 |
| [29](https://github.com/irisonly9716/finlens/issues/29)   | Bug: a summary number after a month name is skipped (F5-2)   | [#38](https://github.com/irisonly9716/finlens/pull/38)                                                   | Closed (no milestone)                    | Dec 13 |
| [32](https://github.com/irisonly9716/finlens/issues/32)   | Bug: company and source pages share one title (WCAG 2.4.2)   | [#39](https://github.com/irisonly9716/finlens/pull/39)                                                   | Closed (no milestone)                    | Dec 13 |
| [20](https://github.com/irisonly9716/finlens/issues/20)   | F4: Rank margins against industry peers                      | [#40](https://github.com/irisonly9716/finlens/pull/40) (domain only, part of #20)                        | Open: the rest is backlog                | —      |
| [18](https://github.com/irisonly9716/finlens/issues/18)   | F5: Fetch news headlines from GDELT on a schedule            | [#42](https://github.com/irisonly9716/finlens/pull/42)                                                   | Closed                                   | Dec 13 |
| [22](https://github.com/irisonly9716/finlens/issues/22)   | Write the README, sprint reviews and retros                  | [#43](https://github.com/irisonly9716/finlens/pull/43) (part of #22)                                     | Open: the demo video link comes later    | —      |

Dates are US Eastern time. 12 PRs were merged on Dec 12 and 13. Board:
[FinLens project](https://github.com/users/irisonly9716/projects/2).

## Cut or moved to the backlog

- **AI summary of recent developments → backlog
  [#37](https://github.com/irisonly9716/finlens/issues/37)** (decided Dec 13). The
  course subscription doesn't cover API use, so there is no budget for model calls.
  v1 "Recent developments" shows the company's 8-K and 8-K/A filings from the last 90
  days with their F5-6 categories, severity and sec.gov links, then its GDELT
  headlines from the last 30 days, plus the disclaimer (F5-4 to F5-7). F5-1, F5-2, F5-3 and PRD §7.2 now describe the backlog summary.
  The F5-1 and F5-2 checkers stay in the code for it. #37 plans the OpenAI SDK.
- **F4 → domain functions only** (decided Dec 13). SEC has no API that lists the
  companies with a given SIC code. A correct peer list needs an SIC index built from
  SEC's bulk data sets, an XBRL frames adapter and shared caching: about a day of
  work. PR #40 ships peer selection, peer margins and the percentile rank (F4-1 to
  F4-3) as tested pure functions. The rest stays in
  [#20](https://github.com/irisonly9716/finlens/issues/20) with its plan,
  [docs/plans/f4-peers.md](../../plans/f4-peers.md).
- **F7 and the AI eval → backlog**, as planned: F7-1
  ([#23](https://github.com/irisonly9716/finlens/issues/23)), F7-2
  ([#24](https://github.com/irisonly9716/finlens/issues/24)) and the eval
  ([#25](https://github.com/irisonly9716/finlens/issues/25)), all `enhancement` issues
  with no milestone.
- **Not done:** the Mom Test interviews and the usability test (PRD §2, §4), and the
  daily job that would store SEC data in Supabase (PRD §7). SEC responses are cached
  with `"use cache"` only.

## Numbers at the time of writing

Measured on commit `cb72f94` (`main` after PR #42, 2026-12-13).

| What                              | Value                                                                                   |
| --------------------------------- | --------------------------------------------------------------------------------------- |
| Unit tests (`npm test`)           | 512 passed, 43 files (122 at the end of Sprint 1)                                       |
| `src/lib/domain` line coverage    | 100% (503 / 503 lines); statements 99.67%, branches 97.66%, functions 100% (`npm run test:coverage`) |
| E2E tests                         | 87 passed, against a production build, in the `e2e` job of [CI run 49189011134](https://github.com/irisonly9716/finlens/actions/runs/49189011134) for `cb72f94` (7 at the end of Sprint 1) |
| CI jobs                           | `lint` → `typecheck` → `test` → `build` → `e2e`, plus `security` (npm audit, CodeQL, gitleaks) in parallel. All six passed on that run. |

## What the demo shows

The demo video is recorded separately, and its link goes in the README. It is planned
to show the core flow on the live site:

1. Search "aapl" and land on `/company/AAPL`, also with JavaScript turned off.
2. The company page: name, ticker, CIK and the latest fiscal year's numbers at the
   top, then 5 fiscal years and 4 quarters, a derived Q4 marked "derived", and "—"
   with a reason for a missing value (for example JPMorgan's gross margin).
3. Click a number: its source page shows the form, fiscal period, filing date,
   us-gaap concept and accession number, and opens the filing on sec.gov. A margin
   shows its formula and a link to each input's source.
4. Recent developments: the 8-Ks of the last 90 days with their categories,
   severity and sec.gov links, the news headlines with "News via the GDELT Project",
   and the disclaimer.
5. Sign up, add companies to the watchlist, see the change flags and use "Mark as
   seen". A second user can't see or change the first user's list.
6. The CI run on GitHub with all six jobs green.
