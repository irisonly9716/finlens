# Sprint 2 standups

<!-- At least 3 per partner per sprint. Always name issue numbers. -->

Solo project, so no Slack channel. I wrote the entries marked (written later) on Dec 13, 2026 from the git history, PRs and issues. The Dec 13 entry was written on the day. Times are US Eastern. Sprint 2 runs from 2026-12-11 to 2026-12-15.

## 2026-12-11 · Arianna (written later)

- **Done:** Moved the work done through Dec 10 into Sprint 1. #3 (F5-2) carries over to Sprint 2.
- **Next:** CI (#13) first, so every later PR runs the checks. Then #3, #14 and #15, then #19 and #16.
- **Blockers:** None noted. #17 still needs a decision on a model API.

## 2026-12-12 · Arianna (written later)

- **Done:**
  - #13: CI with lint, typecheck, tests, build, E2E and a security job (PR #27). npm audit found two advisories, and I fixed them in the same PR.
  - #3: the F5-2 citation checker, test first (PR #28).
  - #14: the company page with key metrics, also without JavaScript (PR #30).
  - #15: a source page for every number, with its sec.gov filing (PR #31).
  - #19: started the Vercel and Supabase deploy.
  - Opened bugs #29 (F5-2 skips a number after a month name) and #32 (company and source pages share one title).
- **Next:** Finish #19, then #16 (watchlist), which needs Supabase Auth.
- **Blockers:** None noted.

## 2026-12-13 · Arianna

- **Done:**
  - #19: live at <https://finlens-mauve.vercel.app> (PR #34).
  - #33: no-JS redirects returned 200 in production. Fixed in PR #35; CI now tests a production build.
  - #16, #17: watchlist with change flags, 8-K events on the company page (PRs #36, #41). The AI summary moved to backlog #37: no API budget.
  - #18: GDELT headlines from a daily cron (PRs #42, #44, #45).
  - #20: F4 domain only (PR #40). Fixed #29, #32. README and retros (#22, PR #43).
- **Next:** Tonight: review kit (#48, PR #52), AI review in CI (#49, PR #50), these standups (#47, PR #51), a Prettier check in CI, PR #46 after the video. Then blog, reflection, video.
- **Blockers:** GDELT often refuses Vercel's IPs, so headlines may be empty; PR #45 retries once.
