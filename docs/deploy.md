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
| `SUPABASE_SECRET_KEY` | — | — | — | server-only: bypasses RLS | Secret | Supabase → **Settings → API Keys** → Secret keys (`sb_secret_…`) | when the cron refresh or admin page needs it (not yet) |
| `ANTHROPIC_API_KEY` | ✓ | ✓ | — | server-only | Secret | Anthropic Console | #17 |
| `ANTHROPIC_MODEL` | optional | optional | — | server-only | Config | defaults to `claude-opus-5-5` | #17 |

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
  Nothing reads these variables yet, so it can't be checked on this deploy. **#16
  should confirm it** on its preview: the Supabase URL appears in a
  `/_next/static/chunks/*.js` file. If it doesn't, switch the two variables to Config.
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
- **CI** gets `SEC_USER_AGENT` from the GitHub repo secret of the same name, used by
  the E2E job.

## Supabase

- Project `finlens`, Free plan, region **East US (North Virginia)**.
- Tables: `watchlists` (#16), owner-only through row-level security. Previews share
  the production project, and RLS on every user-owned table keeps user data separate.
- **CI uses the production project too:** there's only one. The E2E job signs in as
  two dedicated test users and touches only those users' own rows.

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
     `watchlists_insert_own` and `watchlists_delete_own`.
4. Record it in the PR description: the file name and the date it was applied.

Apply a migration before deploying the code that needs it. Merging to `main` deploys
production, which reads the same database.

| Migration | What it does | Applied |
| --- | --- | --- |
| `20261213120000_watchlists.sql` | `watchlists (user_id, cik, created_at)`, primary key `(user_id, cik)`, RLS with select / insert / delete for the owner; no access for `anon` | 2026-12-13 (#16) |

### When the free project is paused

Supabase pauses Free projects that "show low activity over a 7-day period". Only
database requests count. Until #16 adds code that queries the database, the project
will pause about a week after creation. Supabase emails the owner about a week
before the pause, and again once it's paused.

To restore a paused project:

1. Open <https://supabase.com/dashboard/organizations>.
2. Select the organization, then the paused project.
3. Click **Resume project** and confirm.

The project "will return to its previous state, including data and configurations".
Its URL and keys stay the same, so Vercel needs no change. A paused project can be
restored for up to **1 year**. After that, only its backup can be downloaded.
([Pausing and restoring free projects](https://supabase.com/docs/guides/platform/free-project-pausing))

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
# cache timing: 5 company-page and 3 source-page requests, ~10 s apart
for i in 1 2 3 4 5; do curl -sS -o /dev/null -w "%{http_code} %{time_total}\n" "$BASE/company/AAPL"; sleep 10; done
for i in 1 2 3; do curl -sS -o /dev/null -w "%{http_code} %{time_total}\n" "$BASE/company/AAPL/FY2025/net_margin"; sleep 10; done
```

Targets (PRD §4): a cached company page in under 1 s, and a company's first fetch in
under 5 s.
