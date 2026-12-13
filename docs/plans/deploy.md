# Deploy to Vercel with Supabase — plan (#19)

## Context

PRD §7: Next.js 16 on Vercel, Supabase (Postgres + Auth, RLS), secrets only in
environment variables (`.env.example` lists names only), production deploys from
`main`, a preview deploy for every PR. CI (`.github/workflows/ci.yml`) already runs
lint → typecheck → test → build → e2e plus a security job on every PR, and `main`'s
branch protection requires all six checks (`lint`, `typecheck`, `test`, `build`,
`e2e`, `security`).

What the code needs today:

- One variable: `SEC_USER_AGENT`, read per request in `src/lib/sources/sec.ts`
  (`secUserAgent()` throws when it is missing). Nothing calls SEC at build time (the
  CI build job runs without it), so a missing value shows up as a broken company page,
  not a failed build.
- No Supabase code yet. The first table and the client library arrive with #16.
- No Anthropic code yet (#17).

Docs checked on 2026-12-12:

- Vercel Node.js versions: <https://vercel.com/docs/functions/runtimes/node-js/node-js-versions>
- Vercel function region: <https://vercel.com/docs/functions/configuring-functions/region>
- Vercel environment variables: <https://vercel.com/docs/environment-variables>
- Vercel deployment protection: <https://vercel.com/docs/deployment-protection>
- Vercel for GitHub: <https://vercel.com/docs/git/vercel-for-github>
- Vercel Hobby limits: <https://vercel.com/docs/limits>
- Supabase API keys: <https://supabase.com/docs/guides/api/api-keys>
- Supabase Next.js quickstart: <https://supabase.com/docs/guides/getting-started/quickstarts/nextjs>

## Decisions

### 1. Supabase scope: agree

#19 creates the Supabase project and puts its URL and publishable key into Vercel. It
adds no tables, no `@supabase/*` packages and no other dependencies. The first
migration (`watchlists` + RLS) stays in #16, which already says the table comes from a
migration file.

One change to your suggestion: **don't create or store the secret key yet.** A
`sb_secret_…` key bypasses RLS. Nothing planned in Sprint 2 needs it: #16's watchlist
uses the publishable key plus the signed-in user's session, so RLS applies. Only the
cron refresh and the F7 admin page would need it, and both are out of scope. Adding
it later takes one dashboard step. Until then, a key that isn't stored can't leak.

Proposed issue edits (I change GitHub only after you approve the text):

**#19, second checkbox**, from

> - [ ] A Supabase project for auth and data, with migrations applied

to

> - [ ] A Supabase project for auth and data (region near the Vercel functions); its URL and publishable key are set in Vercel. Tables and migrations come with #16.

**#16, new checkbox** after the `watchlists` one:

> - [ ] Migrations are applied to the Supabase project from #19 (production), and the steps are written in `docs/deploy.md`

The third #19 checkbox ("the Anthropic key if F5 uses it") stays as written: the
Anthropic row in `docs/deploy.md` will say "added in #17".

### 2. Environment variables: agree, with the new Supabase key names

The Supabase docs now use **publishable** (`sb_publishable_…`) and **secret**
(`sb_secret_…`) keys. `anon` and `service_role` are called "legacy" and are being
deprecated "in early 2027", so FinLens starts on the new keys. The Next.js quickstart
uses exactly two variables: `NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The API keys page uses `SUPABASE_SECRET_KEY`
for server code.

The table that goes into `docs/deploy.md`:

| Name | Production | Preview | Development | Exposure | Value comes from | Added in |
| --- | --- | --- | --- | --- | --- | --- |
| `SEC_USER_AGENT` | ✓ | ✓ | — (local `.env.local`) | server-only | You: `FinLens/0.1 (CS 6983 project; <your email>)` | #19 |
| `NEXT_PUBLIC_SUPABASE_URL` | ✓ | ✓ | — (local `.env.local`) | public (inlined into the client bundle at build time) | Supabase → project → **Connect** | #19 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | ✓ | ✓ | — (local `.env.local`) | public; RLS decides what it can read | Supabase → **Settings → API Keys** → Publishable key | #19 |
| `SUPABASE_SECRET_KEY` | — | — | — | server-only; bypasses RLS | Supabase → **Settings → API Keys** → Secret keys | when the cron or admin page needs it (out of scope) |
| `ANTHROPIC_API_KEY` | ✓ | ✓ | — | server-only | Anthropic Console | #17 |
| `ANTHROPIC_MODEL` | optional | optional | — | server-only | defaults to `claude-opus-5-5` | #17 |

Notes in the doc:

- Development is left empty in Vercel because local work reads `.env.local`, and
  filling Vercel's Development environment only helps `vercel env pull`, which needs
  a CLI login.
- Vercel applies variable changes only to new deployments, so after changing one you
  redeploy. `NEXT_PUBLIC_*` values are inlined at build time, so they need a fresh
  build, not only a restart.
- Mark `SEC_USER_AGENT` as type **Secret** (write-only after saving): it isn't a
  credential, but it holds your email. The two `NEXT_PUBLIC_*` values are public by
  design, so leave them as **Config**. The dashboard now uses **Secret**, not
  "Sensitive": "Choose **Config** or **Secret** under **Type**", and "Existing
  Sensitive environment variables are treated as **Secret** in the dashboard and API"
  (<https://vercel.com/docs/environment-variables/sensitive-environment-variables>).
  "Sensitive" survives only as the CLI alias `--sensitive` and an option on
  integration connections. Secrets are also allowed in Development now ("This
  reverses the earlier rule…"), but Development stays empty for the reason above.
- **Supabase pauses free projects** that "show low activity over a 7-day period", and
  only database requests count. Until #16 adds code that queries the database,
  FinLens sends none, so the project **will** pause about a week after it's created.
  Supabase emails the owner "roughly one week before the pause" and again once it's
  paused. To restore one: <https://supabase.com/dashboard/organizations> → the
  organization → the paused project → **Resume project** → confirm. "The project will
  return to its previous state, including data and configurations." You can restore
  "for up to 1 year after it was paused". After that, only a backup download is left.
  The URL and publishable key don't change, so Vercel needs no update. Source:
  <https://supabase.com/docs/guides/platform/free-project-pausing>.
- Previews share the production Supabase project (the free plan allows two
  projects). That's acceptable for a solo project with RLS on every user table. A
  second project for previews can come later if the shared data becomes a problem.

`.env.example` gets the three #19 names with placeholder values, plus commented-out
lines for the #17 Anthropic names, so the file lists everything the app will read.

### 3. Node version: agree, `26.x`

Vercel supports **26.x (default)**, 24.x and 22.x for both builds and functions.
`engines.node` in `package.json` overrides the dashboard setting, and the docs use
`"26.x"` as their example. CI's `NODE_VERSION: "26"` and local development (v26)
already match, so I set `"engines": { "node": "26.x" }`. I don't use `">=26"`:
Vercel resolves a `>=` range to the newest major it offers, so the version would
change silently whenever Vercel adds Node 28.

One mismatch I'm only noting here: `@types/node` is `^24`. The code uses nothing
that differs between 24 and 26, so bumping it would be an `npm install` for no gain.
I'm leaving it out of #19.

### 4. Production and previews: agree

The Vercel GitHub integration does both by default: the production branch defaults
to `main`, and "Vercel for GitHub will deploy every push by default", with a bot
comment on each PR that links its preview URL. `main` already requires the six CI
checks, so no extra gate (and no "Ignored Build Step") is needed. Vercel builds every
push, CI decides what merges, and only merged commits reach production.

Deployment protection, per the Vercel docs:

- **Standard Protection** "protects all domains except production domains". Previews
  need a Vercel login, so you can open them but an anonymous `curl` can't.
- With Standard Protection, the production deployment's *generated* URL
  (`finlens-<hash>-<team>.vercel.app`) is also restricted. Only the production domain
  (e.g. `finlens.vercel.app`) is public. **The URL you send back and the README link
  must be the production domain**, not a deployment URL.
- The docs don't say what an anonymous request to a protected preview returns. In the
  smoke check I'll record what I see; I expect a 401 or a redirect to the Vercel login.

Other relevant platform facts:

- Functions run in `iad1` (Washington, D.C.) by default. Hobby allows a single
  region, which is fine. SEC EDGAR is also on the US East Coast, so I keep `iad1` and
  don't add a `vercel.json`.
- Hobby keeps runtime logs for **1 hour**. If the smoke check fails, look at the logs
  right away.
- Hobby needs commits on `main` to be authored by the Hobby account owner. Your commits
  are authored by `irisonly9716`, so connect the Vercel account to that GitHub account.
  The `Co-Authored-By` trailer doesn't change the author.

### 5. Smoke check after deploy: agree

I run it with `curl` against the production domain, with no JavaScript and no login.
`$BASE` is the URL you send back.

| # | Request | Expect |
| --- | --- | --- |
| 1 | `curl -sS -o /dev/null -w "%{http_code}" $BASE/` | `200`, and the body has the search form (`<form`, label) |
| 2 | `curl -sS $BASE/search?q=apple` | `200`, and the body lists Apple Inc. with a link to `/company/AAPL` |
| 3 | `curl -sS -o /dev/null -w "%{http_code} %{redirect_url}" $BASE/company/aapl` | `307 …/company/AAPL` |
| 4 | `curl -sS $BASE/company/AAPL` | `200`; both tables (annual and quarterly) are in the HTML, and they hold **real numbers** (e.g. the latest FY revenue in USD millions), not "—" with a reason |
| 5 | `curl -sS $BASE/company/AAPL/FY2025/net_margin` | `200`; "Where this number comes from", the formula, and `https://www.sec.gov/Archives/edgar/data/320193/…-index.htm` links |
| 6 | `curl -sS -o /dev/null -w "%{http_code}" $BASE/company/AAPL/FY1990/revenue` | `404`; the body has "Source page not found" |
| 7 | the same as #1 against the PR's preview URL | not `200` (protected); record the actual status |
| 8 | `/company/AAPL` **5 times, about 10 s apart**, each with `-w "%{http_code} %{time_total}"` | record all 5 times; target from PRD §4: cached < 1 s, first fetch < 5 s |
| 9 | `/company/AAPL/FY2025/net_margin` **3 times, about 10 s apart**, timed the same way | record all 3 times |

Rows 8 and 9 measure whether `"use cache"` survives between requests on Vercel
(decision 8). The first request after a deploy is always a cold one, because cache
keys include the build id.

Check #4 is the real test that `SEC_USER_AGENT` reached production: without it,
`secUserAgent()` throws and the page has no numbers. Known risk: SEC sometimes
answers datacenter IPs with 403. If that happens, I'll stop and report the response,
not work around it (the PRD's backoff-on-403 is a separate task).

The results (status, key line found, timing) go into the PR body as a table.

### 6. README: agree

Add a "Live: <production URL>" line at the top of `README.md`, above the
create-next-app text. The rest of the README is #22.

### 7. Out of scope: agree

(The issue edits in decision 1 are approved. I make them with `gh issue edit` after
the PR is open.)

### 8. `"use cache"` on Vercel: measure, then maybe `"use cache: remote"`

Today `getCompanyIndex()` (`src/lib/sources/company-index.ts`) and `getCompanyFacts()`
(`src/lib/sources/company-facts.ts`) use plain `"use cache"` + `cacheLife("days")`.

What the docs say:

- Next.js (`node_modules/next/dist/docs/01-app/03-api-reference/01-directives/use-cache.md`):
  on serverless, "Cache entries typically don't persist across requests (each request
  can be a different instance)". `use-cache-remote.md` names "Rate-limited APIs" as a
  reason to use `'use cache: remote'`, and says that "hosting providers should
  typically provide" the handler automatically.
- Vercel Runtime Cache (<https://vercel.com/docs/runtime-cache>):
  - Plain `use cache` "is in-memory by default … ephemeral, and disappears when the
    instance that served the request is shut down."
  - `use cache: remote` stores the output "in a remote cache such Vercel runtime
    cache". The only setup the page shows is `cacheComponents: true`, which FinLens
    already has. It doesn't mention `cacheHandlers`.
  - "Runtime Cache is available on all plans." Hobby includes **1M reads and 200K
    writes a month**, counted in 8 KB units. Going over is **not charged**: "runtime
    cache is paused for the rest of the period".
  - **Item size limit: 2 MB.** The cache is regional, LRU-evicted, shared by every
    project on a Hobby team, and emptied by each deploy (keys include the build id).
- Fluid compute reuses warm instances, so plain `"use cache"` may still hit sometimes.
  That's why we measure before changing anything.

Rule (your rule, unchanged): if repeat requests in rows 8–9 take over 1 s, switch both
functions to `"use cache: remote"` in a separate commit. The remote cache is on Hobby
at no cost. Then I deploy again and rerun rows 8–9. Otherwise, I write up the
in-memory behavior as a known limitation in `docs/deploy.md` and the PR body. The PR
body shows the before and after timings either way.

Two checks before that commit, because of the 2 MB limit:

1. **Size.** The ticker index (~10k entries) and a filtered companyfacts list for a
   big filer may each be near 2 MB. The docs don't say what happens to a write that's
   too big, and a write that's silently dropped would look like "remote didn't help".
   Before switching, I measure `JSON.stringify(...).length` of both values for AAPL,
   JPM and MSFT. I can't read `.env.local`, so you run one script
   (`! node --env-file=.env.local <scratchpad script>`). It only prints byte sizes.
   If a value is over 2 MB, I stop and propose a fix (e.g. caching smaller pieces) in
   place of the switch.
2. **Budget.** At ~1 MB a value, one company-page view reads ~2 MB ≈ 250 read units,
   so 1M units ≈ 4,000 page views a month. That's plenty for a class demo, and
   running out pauses the cache without charging.

`company-facts.test.ts` and `sec.test.ts` mock `next/cache`. The directive string
doesn't change their behavior, so no test edits are needed.

Vercel Cron daily refresh, database tables and migrations (#16), auth (#16), any
`@supabase/*` package, the secret key, the Anthropic key value (#17), a custom domain,
and a separate Supabase project for previews.

## Your steps (in the browser)

Do Supabase first, so you have the values ready when Vercel asks for them.

### Supabase

- [ ] Sign in at <https://supabase.com/dashboard> (GitHub sign-in is fine).
- [ ] **New project**. Organization: your personal one (Free plan).
- [ ] Name: `finlens`. Database password: **Generate a password** and save it in your
      password manager. FinLens doesn't use it now, but #16's migrations might.
- [ ] Region: **East US (North Virginia)** (`us-east-1`). It is closest to Vercel's
      default `iad1` (Washington, D.C.).
- [ ] Leave the other options at their defaults and click **Create new project**. Wait
      until the status turns healthy (about 1–2 minutes).
- [ ] Open the project's **Connect** button (top of the project page) → **Frameworks**
      → **Next.js**. Copy the **Project URL** (`https://<ref>.supabase.co`).
- [ ] Go to **Project Settings → API Keys**. Copy the **Publishable key**
      (`sb_publishable_…`). If the page shows only legacy `anon`/`service_role` keys,
      create a publishable key there. **Don't** copy or create a secret key.

### Vercel

- [ ] Sign in at <https://vercel.com> with GitHub as `irisonly9716` (Hobby plan).
- [ ] **Add New… → Project → Import Git Repository**. Grant the Vercel GitHub app
      access to **only** `irisonly9716/finlens`, then **Import**.
- [ ] Configure Project: Framework Preset **Next.js** (auto-detected); leave Root
      Directory, Build and Output settings at their defaults.
- [ ] Still on that screen, open **Environment Variables** and add these. The import
      screen applies them to all environments, so you correct that in the next step:
  - `SEC_USER_AGENT` = `FinLens/0.1 (CS 6983 project; <your email>)`
  - `NEXT_PUBLIC_SUPABASE_URL` = the Project URL
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = the publishable key
- [ ] Click **Deploy**. Wait for the first production build.
- [ ] **Project → Settings → Environment Variables**: edit each of the three so it is
      checked for **Production** and **Preview** only (uncheck Development). Set
      `SEC_USER_AGENT`'s type to **Secret**.
- [ ] **Settings → Environments → Production → Branch Tracking**: confirm the branch
      is `main`.
- [ ] **Settings → Build and Deployment → Node.js Version**: set **26.x**. My
      `engines` change overrides it anyway; this keeps the dashboard truthful.
- [ ] **Settings → Functions → Function Regions**: confirm **Washington, D.C., USA
      (iad1)**.
- [ ] **Settings → Deployment Protection**: confirm **Vercel Authentication** is on
      with **Standard Protection**.
- [ ] **Deployments → latest → ⋯ → Redeploy**, so the build gets the per-environment
      values.
- [ ] Open the production domain shown on the project overview (e.g.
      `https://finlens.vercel.app`, **not** the long `finlens-<hash>-…` URL) and check
      that `/company/AAPL` shows numbers.

### Send back to me

- [ ] The **production domain** URL.
- [ ] Nothing else. Never paste the publishable key, the secret key, the database
      password or your `SEC_USER_AGENT` value into the chat. I only need to know
      which variable names you set and for which environments ("all three, Production
      + Preview").

## My steps (code)

Branch `chore/19-deploy` (created from `main` after #31 merged). Commits in order:

1. `docs(deploy): plan for Vercel and Supabase deploy (#19)`. Adds
   `docs/plans/deploy.md` (this file, after your review).
2. `chore(deploy): pin Node 26.x for Vercel and CI (#19)`. `package.json`
   `"engines": { "node": "26.x" }` and the matching `packages[""].engines` entry in
   `package-lock.json`, edited by hand (no `npm install`). Check: `npm run lint`,
   `npm run typecheck`, `npm test`, `npm run build` pass locally on v26.
3. `docs(deploy): list Supabase and Anthropic variable names in .env.example (#19)`.
   `.env.example`: `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` with placeholders and a one-line comment
   each (public, RLS), plus commented-out `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL`
   marked "added in #17". The protect-env hook allows `.env.example`.
4. `docs(deploy): environment table and deploy steps (#19)`. New `docs/deploy.md`:
   the variable table from decision 2, how production and previews work, deployment
   protection, region, Node version, how to redeploy after a variable change, and the
   smoke-check commands.
   Also covers Supabase pausing and restore, and the cache section from decision 8
   (Runtime Cache limits; the outcome is filled in after the smoke check).

**Stop here.** You do the browser steps and send the production URL. Then:

5. `docs(readme): link the live production URL (#19)`. One line at the top of
   `README.md`.
6. Run the smoke check (rows 1–9) against production.
7. *(only if repeat requests are over 1 s and every cached value is ≤ 2 MB)*
   `perf(sec): keep SEC responses in Vercel's runtime cache (#19)`. Switches
   `getCompanyIndex` and `getCompanyFacts` to `"use cache: remote"`. After it's merged
   to production, or on the preview with a login (see below), rerun rows 8–9.
   Otherwise: `docs(deploy): note in-memory "use cache" limitation (#19)` in
   `docs/deploy.md`.
8. Push the branch and open the PR (you confirm the `git push`). The PR body has the
   smoke-check table, the before/after timings and "Closes #19". The PR's preview
   deploy gives row 7.
9. Edit the #19 and #16 issue bodies (text from decision 1, already approved).

Timing the remote-cache commit: production deploys only from `main`, and previews are
protected, so an anonymous `curl` can't time the preview. Two options are open; I'll
ask when we get there. (a) You open the preview logged in and read the timings from
the browser's Network tab. (b) Merge, then I rerun rows 8–9 on production and post the
"after" numbers as a PR comment.

Nothing in `src/` changes, and nothing goes into `next.config.ts` or
`.github/workflows/ci.yml`. CI already pins Node 26 and passes `SEC_USER_AGENT` to
E2E from a repo secret.
