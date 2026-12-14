# Deploying FinLens

FinLens runs on **Vercel** (Hobby plan, Next.js preset) and uses **Supabase**
(Postgres + Auth) for user data. The plan and its reasons are in
[`docs/plans/deploy.md`](plans/deploy.md). Docs were checked on 2026-12-12.

## How deploys work

- **Production** deploys from `main` through the Vercel GitHub integration
  (Settings → Environments → Production → Branch Tracking).
- **Every PR** gets a preview deployment, and the Vercel bot comments its URL on
  the PR. Merges are gated by the required CI checks on `main` (lint, typecheck,
  test, build, e2e, security), not by Vercel.
- **Deployment protection:** Standard Protection with Vercel Authentication. Preview
  URLs and production's generated `finlens-<hash>-….vercel.app` URL need a Vercel
  login. Only the production domain is public, so share and test that one.
- **Node.js:** `26.x`, set by `engines.node` in `package.json`. This overrides the
  dashboard setting and matches CI's `NODE_VERSION`.
  ([Vercel Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions))
- **Function region:** `iad1` (Washington, D.C.), Vercel's default. Hobby allows one
  region. SEC EDGAR and the Supabase project (East US, North Virginia) are nearby.
  ([Function regions](https://vercel.com/docs/functions/configuring-functions/region))
- **Logs:** Hobby keeps runtime logs for 1 hour, so check them right after a failure.

## Environment variables

Set them in Vercel → Project → Settings → Environment Variables. Local development
reads `.env.local` (copy `.env.example`), so Vercel's Development environment is left
empty.

| Name | Production | Preview | Development | Exposure | Vercel type | Value comes from | Added in |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `SEC_USER_AGENT` | ✓ | ✓ | — (`.env.local`) | server-only | Secret | `FinLens/0.1 (CS 6983 project; <contact email>)` | #19 |
| `NEXT_PUBLIC_SUPABASE_URL` | ✓ | ✓ | — (`.env.local`) | public: inlined into the client bundle at build time | Secret (Vercel's default; Config would also be fine) | Supabase → project → **Connect** | #19 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | ✓ | ✓ | — (`.env.local`) | public: RLS decides what it can read | Secret (Vercel's default; Config would also be fine) | Supabase → **Settings → API Keys** → Publishable key (`sb_publishable_…`) | #19 |
| `SUPABASE_SECRET_KEY` | ✓ | — | — | server-only: bypasses RLS; read only by `src/lib/sources/supabase-admin.ts` | Secret | Supabase → **Settings → API Keys** → Secret keys: a dedicated key named `finlens_cron` (`sb_secret_…`) | #18 (news cron) |
| `CRON_SECRET` | ✓ | — | — | server-only; Vercel Cron sends it as `Authorization: Bearer …` | Secret | a random string of at least 16 characters, e.g. `openssl rand -hex 32` | #18 (news cron) |
| `ANTHROPIC_API_KEY` | ✓ | ✓ | — | server-only | Secret | Anthropic Console | not used in v1: the AI summary is backlog #37, which plans the OpenAI SDK |
| `ANTHROPIC_MODEL` | optional | optional | — | server-only | Config | defaults to `claude-opus-5-5` | not used in v1 (backlog #37) |

- **Types:** the dashboard offers **Config** (readable) or **Secret** (write-only
  after saving). Older docs call Secret "Sensitive".
  ([Sensitive environment variables](https://vercel.com/docs/environment-variables/sensitive-environment-variables))
- **All three variables are Secret on this project.** Secret is Vercel's default type
  for Production and Preview (Development defaults to Config), per the type table in
  the [CLI `env` docs](https://vercel.com/docs/cli/env). That's a platform default,
  not a team policy: the old "Enforce Sensitive Environment Variables" team policy is
  deprecated. The two `NEXT_PUBLIC_SUPABASE_*` values are public anyway, so Config
  would also be fine. It only makes them readable in the dashboard. A saved Secret
  "cannot [be converted] to Config in place": you delete it, add it again as
  Config, and redeploy.
- **Secret and build time (`NEXT_PUBLIC_*`):** Vercel's docs don't say outright that
  Secret values are available during the build. Next.js needs that for #16 to inline
  the Supabase URL and key into the client bundle. The docs imply it: "During builds,
  if a Secret environment variable value is 32 characters or longer and appears in
  build logs, Vercel replaces the value with `[REDACTED]`"
  ([Sensitive environment variables → Build log redaction](https://vercel.com/docs/environment-variables/sensitive-environment-variables)).
  Since #16 the server reads them (sign-in, the watchlist, the proxy's session
  refresh); there is no browser Supabase client, so they don't appear in
  `/_next/static/chunks/*.js`. They are still inlined at build time, in server code
  too, so **check on each new deployment that sign-in works** (#16 checks it on its
  preview). If sign-in says "Sign-in is not configured", the build didn't see the
  values: switch the two variables to Config and redeploy.
- **Changes need a redeploy.** A variable change applies only to new deployments:
  Deployments → latest → ⋯ → **Redeploy**. `NEXT_PUBLIC_*` values are inlined at
  build time, so they need a fresh build.
  ([Environment variables](https://vercel.com/docs/environment-variables))
- **Supabase keys:** FinLens uses the publishable and secret keys. The legacy `anon`
  and `service_role` JWT keys are being deprecated in early 2027.
  ([Supabase API keys](https://supabase.com/docs/guides/api/api-keys))
- **Missing `SEC_USER_AGENT`:** the build still succeeds, because nothing calls SEC at
  build time. But every company page fails at request time (`secUserAgent()` in
  `src/lib/sources/sec.ts` throws).
- **CI** (GitHub → Settings → Secrets and variables → Actions):

  | Name | Kind | Used by | Why |
  | --- | --- | --- | --- |
  | `SEC_USER_AGENT` | secret | e2e | contact email inside |
  | `NEXT_PUBLIC_SUPABASE_URL` | variable | build, e2e | public by design; inlined at build time (`test:e2e:prod` builds inside the e2e job) |
  | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | variable | build, e2e | same |
  | `E2E_USER_A_EMAIL`, `E2E_USER_A_PASSWORD`, `E2E_USER_B_EMAIL`, `E2E_USER_B_PASSWORD` | secrets | e2e | the two test users' credentials (#16) |

  Without the Supabase variables or the test-user secrets, the F6 E2E specs skip
  with a reason. Locally, `playwright.config.ts` loads the same names from the local
  env files with `@next/env`.

## Supabase

- Project `finlens`, Free plan, region **East US (North Virginia)**.
- Tables: `watchlists` (#16), owner-only through row-level security; `news_items`
  (#18), public headlines that anyone may read and only the news cron writes. Previews share
  the production project, and RLS on every user-owned table keeps user data separate.
- **CI uses the production project too:** there's only one. The E2E job signs in as
  two dedicated test users and touches only those users' own rows.

### Auth settings (#16)

Sign-in is Supabase Auth with email and password, all on the server (Server Action
forms that work without JavaScript). Settings in the Supabase dashboard, checked
2026-12-13:

- **Confirm email: off** (Authentication → Sign In / Providers → Email). Supabase's
  built-in email service sends **2 emails per hour** and only to the project team's
  own addresses ("Email address not authorized" otherwise), so with confirmation on
  nobody outside the team could finish signing up
  ([Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)). Trade-off,
  accepted for a class project:
  - anyone can sign up with an address they don't own;
  - there is no password reset (it needs email). A forgotten password means a new
    account; the test users are reset in the dashboard.
  - To turn confirmation on later: custom SMTP plus an `/auth/confirm` route
    (`verifyOtp` with `token_hash`).
- **Password length:** the sign-up form requires at least 8 characters and at most
  72 UTF-8 bytes (bcrypt's limit). Supabase's own minimum stays at its default, so
  only someone calling the Auth API directly could choose a shorter password, and
  only for their own account.
- **URL Configuration** (Authentication → URL Configuration):
  - Site URL: `https://finlens-mauve.vercel.app`.
  - Redirect URLs: `https://finlens-mauve.vercel.app/**`, `http://localhost:3000/**`,
    `http://localhost:3100/**` (the production-build E2E port). Nothing redirects
    through Supabase yet (no email links, no OAuth); these keep future links off
    `localhost`.
- **JWT signing key: ECC (P-256)** (Settings → JWT Keys), an asymmetric key. So
  `getClaims()` verifies the session token locally against the cached public keys,
  without a call to Supabase per check (only an expired token is refreshed).
- **Rate limits** (live values: Authentication → Rate Limits;
  [docs](https://supabase.com/docs/guides/auth/rate-limits)):
  - sign-up: 30 requests per 5 minutes per IP;
  - password sign-in goes through `/auth/v1/token`, which shares 150 requests per
    5 minutes per IP with token refresh.
  - FinLens calls Supabase from Vercel's servers, not from the browser, so all users
    share those budgets. Fine at class scale; a known limitation.
- **Sessions:** `src/proxy.ts` refreshes the session on `/company/*`, `/watchlist`,
  `/sign-in` and `/sign-up`, only when a Supabase auth cookie is present, and
  responses that set auth cookies carry `Cache-Control: private, no-store`. The root
  layout never reads cookies, so public pages keep their static shells. Sign-out ends
  only the current browser's session (`scope: "local"`).
- **Test users:** two, created in Authentication → Users → Add user with **Auto
  Confirm User**, using the owner's own mailbox. Their credentials live only in the
  owner's password manager, the local env file and the GitHub secrets above.

### Database migrations

Schema changes live only in `supabase/migrations/<YYYYMMDDHHmmss>_<name>.sql`, one
file per change, and are never edited after they're applied. There's no Supabase CLI
in this repo, so the project owner applies each one by hand in the dashboard:

1. Open Supabase → project `finlens` → **SQL Editor** → **New query**.
2. Paste the whole migration file from the repo (for #16:
   `supabase/migrations/20261213120000_watchlists.sql`) and click **Run**. If it
   reports an error, don't run it again as is: check in the Table Editor what was
   created, and ask before changing anything.
3. Check the result:
   - **Table Editor** → `watchlists` shows **RLS enabled**.
   - **Authentication → Policies** lists `watchlists_select_own`,
     `watchlists_insert_own` and `watchlists_delete_own`, and after the F6-2
     migration also `watchlists_update_own`.
4. Record it in the PR description: the file name and the date it was applied.

Apply a migration before deploying the code that needs it. Merging to `main` deploys
production, which reads the same database.

| Migration | What it does | Applied |
| --- | --- | --- |
| `20261213120000_watchlists.sql` | `watchlists (user_id, cik, created_at)`, primary key `(user_id, cik)`, RLS with select / insert / delete for the owner; no access for `anon` | 2026-12-13 (#16) |
| `20261213230000_watchlist_seen.sql` | F6-2 baseline columns `seen_at` (default `now()`) and `seen_margins` (jsonb); the owner may update only those two columns (column grant + policy `watchlists_update_own`) | 2026-12-13 (#16, F6-2) |
| `20261214010000_news_items.sql` | `news_items (cik, url, title, domain, published_at, fetched_at)`, primary key `(cik, url)`, index on `(cik, published_at desc)`; RLS with select for everyone (`anon`, `authenticated`); no write grants: only the news cron writes, with the secret key | 2026-12-13 (#18) |
| `20261214020000_service_role_grants.sql` | Table privileges for `service_role`, which the secret key acts as: select on `watchlists`; select / insert / update / delete on `news_items`. RLS bypass alone isn't enough: without grants the first cron run failed with 42501 | 2026-12-13 (#18, PR #44) |

### When the free project is paused

Supabase pauses Free projects that "show low activity over a 7-day period". Only
database requests count. Since #16, watchlist reads and writes count, and so does
every CI E2E run (the F6 specs query the database). A week with no sign-ins and no
CI runs can still pause it. Supabase emails the owner about a week before the pause,
and again once it's paused.

To restore a paused project:

1. Open <https://supabase.com/dashboard/organizations>.
2. Select the organization, then the paused project.
3. Click **Resume project** and confirm.

The project "will return to its previous state, including data and configurations".
Its URL and keys stay the same, so Vercel needs no change. A paused project can be
restored for up to **1 year**. After that, only its backup can be downloaded.
([Pausing and restoring free projects](https://supabase.com/docs/guides/platform/free-project-pausing))

## News cron (#18)

`GET /api/cron/news` (`src/app/api/cron/news/route.ts`) refreshes the GDELT headlines
behind F5-7. Page views only read `news_items`; they never call GDELT, which allows
about one request per 5 s and answers `429` when busy.

- **Schedule:** `vercel.json` runs it once a day at `0 9 * * *` (UTC). Hobby allows
  one run a day, and it may start any time within that hour. Cron jobs run on
  **production only**, Vercel doesn't retry a failed run, and a run can occasionally
  be delivered twice. The job is idempotent: it upserts on `(cik, url)`.
  ([Cron jobs](https://vercel.com/docs/cron-jobs),
  [Managing cron jobs](https://vercel.com/docs/cron-jobs/manage-cron-jobs),
  [Usage and pricing](https://vercel.com/docs/cron-jobs/usage-and-pricing))
- **What one run does:**
  1. Lists the companies: the curated AAPL, JPM and MSFT, then every distinct CIK
     in `watchlists`, at most 20. It selects only `cik`, never user ids.
  2. For each company, takes the short name from the SEC ticker file (F5-7) and
     asks GDELT for `"<name>" sourcelang:english` over the last 30 days.
  3. Requests run one at a time, at least 5.5 s apart. A company is started only
     if it can finish within 270 s: `maxDuration` is 300 s, Hobby's maximum with
     Fluid compute
     ([Configuring maximum duration](https://vercel.com/docs/functions/configuring-functions/duration)).
  4. Keeps the titles that name the company, upserts them into `news_items`, and
     deletes rows published more than 30 days ago.
  5. Returns a JSON count summary: `companies`, `stored`, `failed`, `skipped`,
     `headlines`, `deleted`, and one outcome per CIK.
  6. GDELT failures (`429`, timeouts, non-JSON bodies) fail only that company. The
     status is `502` when every company it tried failed, otherwise `200`.
- **Auth:** without `CRON_SECRET` or `SUPABASE_SECRET_KEY` (or the Supabase URL) it
  answers `503`. Without `Authorization: Bearer <CRON_SECRET>` it answers `401`; the
  compare is constant-time. Responses are `Cache-Control: no-store`.
- **Environment variables:** `SUPABASE_SECRET_KEY` and `CRON_SECRET`, both
  **Secret** type, in Vercel **Production only**. They don't go in Preview, where
  cron jobs never run, and they don't go in GitHub: CI doesn't run the job, and the
  E2E check expects `503` there. A change applies only after a redeploy.
- **Run it by hand** (it can take a few minutes; the secret is never typed on the
  command line or printed):

  ```bash
  read -rs CRON_SECRET   # paste the value from your password manager, then Enter
  curl -sS --max-time 300 -H "Authorization: Bearer $CRON_SECRET" \
    https://finlens-mauve.vercel.app/api/cron/news | head -c 2000; echo
  unset CRON_SECRET
  ```

  Or open Vercel → Project → Settings → **Cron Jobs** → **Run**. Runtime logs are
  kept for 1 hour on Hobby, so check them right after a run.
- **Check the result:** Supabase → Table Editor → `news_items` has rows for
  `0000320193` (Apple), `0000019617` (JPMorgan Chase) and `0000789019` (Microsoft),
  with titles that name the company.

## Caching of SEC responses

`getCompanyIndex()` and `getCompanyFacts()` (`src/lib/sources/`) cache SEC responses
with `"use cache"` + `cacheLife("days")`.

- On Vercel, plain `"use cache"` is in memory. It "disappears when the instance that
  served the request is shut down", so a later request may fetch from SEC again.
- `"use cache: remote"` stores entries in Vercel's **Runtime Cache**, which is shared
  across instances in a region. It's available on all plans. Hobby includes 1M reads
  and 200K writes a month, in 8 KB units. Going over is not charged; the cache just
  pauses until the next period.
- Limits: **2 MB per item**, LRU eviction, one cache shared by all projects on a
  Hobby team. Entries don't survive a new deploy, because keys include the build id.
  ([Runtime Cache](https://vercel.com/docs/runtime-cache))

### Measured on production (2026-12-12, #19)

These are `curl` total times from a single client. Every response's first byte came
in about 0.08–0.16 s: Vercel's CDN serves the prerendered shell
(`X-Vercel-Cache: HIT`), and the request-time part follows. Compressed, the company
page is about 10 KB, so the download is not where the time goes.

| Request (≈ 10 s apart) | Total time |
| --- | --- |
| `/company/AAPL` × 5 | 0.84, 1.15, 1.19, 0.91, 1.01 s |
| `/company/AAPL/FY2025/net_margin` × 3 | 0.71, 0.91, 0.84 s |
| `/company/KO`: first request ever, then × 2 | **1.07**, then 0.87, 1.12 s |
| `/company/JPM`: first request ever, then × 1 | **1.71**, then 1.13 s |

**Known limitation: we stay on plain `"use cache"`.**
- Repeat views take 0.9–1.2 s, around the PRD's 1 s target for a cached page.
- A company's first view (a guaranteed SEC fetch) costs about the same as a repeat.
  For KO, the first view was 1.07 s and repeats were 0.87–1.12 s. So refetching from
  SEC isn't the main cost, and `"use cache: remote"` is unlikely to make repeats
  faster.
- The remote cache would also add a network lookup and the 2 MB item limit to every
  view.
- The remaining ~1 s is request-time server work, which these measurements can't
  split up further. Vercel's runtime logs show whether SEC is called on a given
  request.
- Revisit this with server timings when the daily refresh (Vercel Cron) persists SEC
  data in Supabase.

## Status codes without JavaScript (#33)

With Cache Components, the prerendered shell is sent first, which fixes the status at
200, so a page's request-time `redirect()` or `notFound()` only works with JavaScript.
Redirects therefore happen before rendering: `src/proxy.ts` sends `/company/aapl` to
`/company/AAPL` (307), and the search form submits to `/go`, which sends an exact
ticker to its company page (307). Unknown tickers and missing source pages render in
place with 200 and `noindex` (PRD §6). CI runs the E2E suite against a production
build (`npm run test:e2e:prod`), because `next dev` doesn't show this.

## Smoke check (no JavaScript, no login)

```bash
BASE=https://<production domain>
curl -sS -o /dev/null -w "%{http_code}\n" "$BASE/"                                  # 200
curl -sS "$BASE/search?q=apple" | grep -o 'href="/company/AAPL"' | head -1           # link found
curl -sS -o /dev/null -w "%{http_code} %{redirect_url}\n" "$BASE/company/aapl"       # 307 …/company/AAPL
curl -sS -o /dev/null -w "%{http_code} %{redirect_url}\n" "$BASE/go?q=AAPL"          # 307 …/company/AAPL
curl -sS "$BASE/company/AAPL" | grep -c 'sec.gov\|/company/AAPL/FY'                  # real numbers + links
curl -sS "$BASE/company/AAPL/FY2025/net_margin" | grep -o 'Where this number comes from'
curl -sS "$BASE/company/AAPL/FY1990/revenue" | grep -o 'Source page not found\|content="noindex"'  # 200 + message + noindex
curl -sS "$BASE/watchlist" | grep -o 'Sign in to see it\|content="noindex"'          # signed out: 200 + link + noindex
# cache timing: 5 company-page and 3 source-page requests, ~10 s apart
for i in 1 2 3 4 5; do curl -sS -o /dev/null -w "%{http_code} %{time_total}\n" "$BASE/company/AAPL"; sleep 10; done
for i in 1 2 3; do curl -sS -o /dev/null -w "%{http_code} %{time_total}\n" "$BASE/company/AAPL/FY2025/net_margin"; sleep 10; done
```

Targets (PRD §4): a cached company page in under 1 s, and a company's first fetch in
under 5 s.
