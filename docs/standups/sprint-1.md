# Sprint 1 standups

Sprint 1: Nov 23 – Dec 10, 2026 ([plan](../sprints/sprint-1/planning.md),
[review](../sprints/sprint-1/review.md), [retro](../sprints/sprint-1/retro.md)).
Solo project. The format and how these entries were written: [README](README.md).

## Nov 23, 2026 (written later from the record)

**Done since the start of the sprint** (from about 11:45 p.m. on Nov 22 to about
2 a.m. on Nov 23)

- I wrote the PRD draft with feature and acceptance-criteria ids
  ([#8](https://github.com/irisonly9716/finlens/issues/8)). I picked GDELT for news
  after checking the licenses of the news APIs.
- I scaffolded the Next.js app with TypeScript, Tailwind, ESLint and Vitest
  ([#9](https://github.com/irisonly9716/finlens/issues/9)).
- I added CLAUDE.md and the Claude Code permission rules (allow, ask, deny)
  ([#10](https://github.com/irisonly9716/finlens/issues/10)).
- F1, find a company ([#11](https://github.com/irisonly9716/finlens/issues/11)): I
  wrote exploration notes and a plan first. Then F1-1, F1-2 and F1-3, each with a red
  commit and then a green commit. There is a search form, a results page and a
  company stub page.
- F2, key-metrics domain logic ([#12](https://github.com/irisonly9716/finlens/issues/12)):
  F2-1 to F2-6, each red and then green, with real SEC excerpts for Apple and
  JPMorgan Chase.
- Real data changed the PRD. The `fy` and `fp` fields describe the filing, not the
  number, so F2-3 now uses each fact's own dates.
- I added `npm run test:coverage` with an 80% line threshold for `src/lib/domain`.

**Next**

- The first plan (PRD §9) ends Sprint 1 on Dec 1. Still to do in it: F3 for ~20
  curated companies, the Mom Test interviews and CI.

**Blockers**

- None written down.

**Based on:** commits
[b8b3aaf](https://github.com/irisonly9716/finlens/commit/b8b3aaf) (PRD draft),
[c06ff53](https://github.com/irisonly9716/finlens/commit/c06ff53) (news source),
[db300f8](https://github.com/irisonly9716/finlens/commit/db300f8) (scaffold),
[2055ef2](https://github.com/irisonly9716/finlens/commit/2055ef2) (permission rules),
[6fe10c2](https://github.com/irisonly9716/finlens/commit/6fe10c2) (F1 plan),
[1f74ad2](https://github.com/irisonly9716/finlens/commit/1f74ad2) /
[a7758da](https://github.com/irisonly9716/finlens/commit/a7758da) (F1-1 red / green),
[3aa3353](https://github.com/irisonly9716/finlens/commit/3aa3353) (PRD change for F2-3),
[8cc3cec](https://github.com/irisonly9716/finlens/commit/8cc3cec) /
[3dd3aef](https://github.com/irisonly9716/finlens/commit/3dd3aef) (F2-3 red / green),
[4c9f2b5](https://github.com/irisonly9716/finlens/commit/4c9f2b5) (coverage);
issues #8–#12 (backfilled later from these commits);
[the PRD milestones as of Nov 23](https://github.com/irisonly9716/finlens/blob/f358e2f/docs/PRD.md#L205-L211).

## Dec 1, 2026 (written later from the record)

**Done since Nov 23**

- Nothing. There are no commits between Nov 23 and Dec 6.

**Next**

- In the first plan, today is the last day of Sprint 1. F3, CI and the Mom Test
  interviews are not started.
- In the first plan, Sprint 2 (Dec 2 – Dec 8) is F5 (brief and checker) and F6 (auth
  and watchlist).

**Blockers**

- None written down. The record does not say why I made no commits. My Sprint 1
  retro says the first plan did not match what really happened.

**Based on:** the git log (the last commit before this date is
[f358e2f](https://github.com/irisonly9716/finlens/commit/f358e2f) on Nov 23, and the
next one is [5c2bc53](https://github.com/irisonly9716/finlens/commit/5c2bc53) on
Dec 6);
[the PRD milestones as of Nov 23](https://github.com/irisonly9716/finlens/blob/f358e2f/docs/PRD.md#L205-L211);
[Sprint 1 retro](../sprints/sprint-1/retro.md).

## Dec 6, 2026 (written later from the record)

**Done since Dec 1**

- I opened issues #1–#4 for F5-6, F5-1, F5-2 and an E2E test for search.
- I wrote my `/tdd-ac` skill (v1) and ran it for F5-6, 8-K item codes to event
  categories ([#1](https://github.com/irisonly9716/finlens/issues/1)): red
  [51692c8](https://github.com/irisonly9716/finlens/commit/51692c8), green
  [673adc1](https://github.com/irisonly9716/finlens/commit/673adc1).
- The first run had problems, so I made v2 of the skill
  ([6aa3720](https://github.com/irisonly9716/finlens/commit/6aa3720)). The red step
  failed at import ("Cannot find module"), so 0 of 22 tests really ran. The commits
  also went straight to `main` and did not name the issue. The
  [CHANGELOG](../../.claude/skills/tdd-ac/CHANGELOG.md) lists every change.
- F5-1, every cited source id must exist
  ([#2](https://github.com/irisonly9716/finlens/issues/2)), with v2 and on its own
  branch: red [f762623](https://github.com/irisonly9716/finlens/commit/f762623), green
  [cb8e7c7](https://github.com/irisonly9716/finlens/commit/cb8e7c7),
  [PR #5](https://github.com/irisonly9716/finlens/pull/5).
- The F1 E2E test for search, written with the Playwright MCP server
  ([#4](https://github.com/irisonly9716/finlens/issues/4),
  [PR #6](https://github.com/irisonly9716/finlens/pull/6)). It found a bug: without
  JavaScript, search was stuck on "Searching…". I fixed it in the same PR
  ([0e2afac](https://github.com/irisonly9716/finlens/commit/0e2afac)).
- [PR #7](https://github.com/irisonly9716/finlens/pull/7): the protect-env hook, the
  Playwright MCP setup doc and the extensions section in CLAUDE.md.

**Next**

- F5-2, the citation checker ([#3](https://github.com/irisonly9716/finlens/issues/3)),
  is open and not started.
- F3 and CI from the first plan are still not started.

**Blockers**

- None written down.

**Based on:** issues [#1](https://github.com/irisonly9716/finlens/issues/1),
[#2](https://github.com/irisonly9716/finlens/issues/2),
[#3](https://github.com/irisonly9716/finlens/issues/3) and
[#4](https://github.com/irisonly9716/finlens/issues/4); PRs
[#5](https://github.com/irisonly9716/finlens/pull/5),
[#6](https://github.com/irisonly9716/finlens/pull/6) and
[#7](https://github.com/irisonly9716/finlens/pull/7); the commits above;
[the `/tdd-ac` CHANGELOG](../../.claude/skills/tdd-ac/CHANGELOG.md).

## Dec 10, 2026 (written later from the record)

**Done since Dec 6**

- No commits from Dec 7 to Dec 9.
- Tonight I wrote the Sprint 1 and Sprint 2 planning docs and updated the PRD
  milestones ([#21](https://github.com/irisonly9716/finlens/issues/21),
  [PR #26](https://github.com/irisonly9716/finlens/pull/26)). I re-planned three
  sprints into two, because the deadline is in Finals Week and I am one developer.
- I opened the Sprint 2 issues #13–#20 and #22, and #23–#25 as backlog
  `enhancement` issues (F7-1, F7-2 and the AI brief eval). I also backfilled #8–#12
  from the commit history, for the work I committed straight to `main` before Dec 6.

**Next**

- Sprint 2 starts tomorrow. CI ([#13](https://github.com/irisonly9716/finlens/issues/13))
  goes first, so every later PR runs the checks. Then F5-2
  ([#3](https://github.com/irisonly9716/finlens/issues/3)), the company page
  ([#14](https://github.com/irisonly9716/finlens/issues/14)) and F3
  ([#15](https://github.com/irisonly9716/finlens/issues/15)).

**Blockers**

- None written down.
- One open question for the brief
  ([#17](https://github.com/irisonly9716/finlens/issues/17)): the course subscription
  doesn't cover API use, so I still have to decide if the brief can use a model API.

**Based on:** [PR #26](https://github.com/irisonly9716/finlens/pull/26)
([33a6bd6](https://github.com/irisonly9716/finlens/commit/33a6bd6)); the issue list
(#8–#25 were all opened tonight);
[the Sprint 2 plan as of PR #26](https://github.com/irisonly9716/finlens/blob/33a6bd6/docs/sprints/sprint-2/planning.md).
