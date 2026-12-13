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
| `NEXT_PUBLIC_SUPABASE_URL` | ✓ | ✓ | — (`.env.local`) | public: inlined into the client bundle at build time | Config | Supabase → project → **Connect** | #19 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | ✓ | ✓ | — (`.env.local`) | public: RLS decides what it can read | Config | Supabase → **Settings → API Keys** → Publishable key (`sb_publishable_…`) | #19 |
| `SUPABASE_SECRET_KEY` | — | — | — | server-only: bypasses RLS | Secret | Supabase → **Settings → API Keys** → Secret keys (`sb_secret_…`) | when the cron refresh or admin page needs it (not yet) |
| `ANTHROPIC_API_KEY` | ✓ | ✓ | — | server-only | Secret | Anthropic Console | #17 |
| `ANTHROPIC_MODEL` | optional | optional | — | server-only | Config | defaults to `claude-opus-5-5` | #17 |

- **Types:** the dashboard offers **Config** (readable) or **Secret** (write-only
  after saving). Older docs call Secret "Sensitive".
  ([Sensitive environment variables](https://vercel.com/docs/environment-variables/sensitive-environment-variables))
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
- No tables yet: the first migration (`watchlists` + RLS) comes with #16. Previews
  share the production project, and RLS on every user-owned table keeps user data
  separate.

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

Measured on production: *pending (filled in by the #19 smoke check).*

## Smoke check (no JavaScript, no login)

```bash
BASE=https://<production domain>
curl -sS -o /dev/null -w "%{http_code}\n" "$BASE/"                                  # 200
curl -sS "$BASE/search?q=apple" | grep -o 'href="/company/AAPL"' | head -1           # link found
curl -sS -o /dev/null -w "%{http_code} %{redirect_url}\n" "$BASE/company/aapl"       # 307 …/company/AAPL
curl -sS "$BASE/company/AAPL" | grep -c 'sec.gov\|/company/AAPL/FY'                  # real numbers + links
curl -sS "$BASE/company/AAPL/FY2025/net_margin" | grep -o 'Where this number comes from'
curl -sS -o /dev/null -w "%{http_code}\n" "$BASE/company/AAPL/FY1990/revenue"        # 404
# cache timing: 5 company-page and 3 source-page requests, ~10 s apart
for i in 1 2 3 4 5; do curl -sS -o /dev/null -w "%{http_code} %{time_total}\n" "$BASE/company/AAPL"; sleep 10; done
for i in 1 2 3; do curl -sS -o /dev/null -w "%{http_code} %{time_total}\n" "$BASE/company/AAPL/FY2025/net_margin"; sleep 10; done
```

Targets (PRD §4): a cached company page in under 1 s, and a company's first fetch in
under 5 s.
