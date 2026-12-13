# #16 F6 — Sign in and keep a private watchlist: plan

Status: **approved 2026-12-13** with changes (folded in below). Branch
`feat/16-watchlist` (from `main` at 852a6e6, after PR #35).

Review decisions:
- Auth tests use `F6-1`: "Signed-in users can…" includes signing in.
- No PRD or CLAUDE.md edits in (a).
- The `signUp` return shape and the duplicate-email behavior stay "verify on the first
  manual sign-up", with the fallback in §5.
- The F6-2 questions wait for PR (b).
- The migration SQL is approved as written.

Sources read: issue #16; PRD §2–3 (roles), §5 F6, §6, §7; `docs/deploy.md`;
`src/proxy.ts`; Next.js bundled docs (`02-guides/forms.md`, `02-guides/server-actions.md`,
`02-guides/authentication-with-cache-components.md`, `03-api-reference/04-functions/redirect.md`,
`…/cookies.md`, `01-getting-started/07-mutating-data.md`, `01-getting-started/16-proxy.md`,
`02-guides/environment-variables.md`); Supabase docs checked 2026-12-13:
[Next.js server-side auth](https://supabase.com/docs/guides/auth/server-side/nextjs),
[Creating a client](https://supabase.com/docs/guides/auth/server-side/creating-a-client?queryGroups=framework&framework=nextjs),
[Advanced guide](https://supabase.com/docs/guides/auth/server-side/advanced-guide),
[Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp),
[Rate limits](https://supabase.com/docs/guides/auth/rate-limits),
[Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls),
[Passwords](https://supabase.com/docs/guides/auth/passwords),
[RLS](https://supabase.com/docs/guides/database/postgres/row-level-security),
[signUp reference](https://supabase.com/docs/reference/javascript/auth-signup).
The Next.js code blocks of the Supabase guide didn't come through the fetch. The code
pattern below is from the official
[`with-supabase` example](https://github.com/vercel/next.js/tree/canary/examples/with-supabase)
(`lib/supabase/server.ts`, `lib/supabase/proxy.ts`, `proxy.ts`), which uses the same
env var names as the guide.

---

## 1. Split: two PRs (agree)

| PR | Scope | Detail here |
| --- | --- | --- |
| **(a)** `feat/16-watchlist` | Sign up / sign in / sign out, `watchlists` table + RLS, add and remove (F6-1), `/watchlist` page, no-JS E2E, RLS privacy E2E, CI wiring | full |
| **(b)** `feat/16-watchlist-flags` | F6-2 change flags: SEC submissions adapter, margin baseline, flags on `/watchlist` | outline (§9) |

(a) is usable on its own: a private list of companies. (b) needs a second migration
(baseline columns), which I'll ask about separately when (b) starts.

## 2. Dependencies (agree): two packages, both checked on npm 2026-12-13

| Package | Latest (`dist-tags.latest`) | Published | Publisher evidence | Weekly downloads |
| --- | --- | --- | --- | --- |
| `@supabase/supabase-js` | **2.120.0** | 2026-11-30 | repo `github.com/supabase/supabase-js`; published by GitHub Actions (npm trusted publishing) with SLSA provenance; maintainers `etienne_supa`, `mandarini` (`@supabase.io` emails) | ~68.9 M |
| `@supabase/ssr` | **0.12.7** | 2026-09-08 | repo `github.com/supabase/ssr`; GitHub Actions trusted publishing with SLSA provenance; `npm access list collaborators` shows Supabase staff (`kiwicopple`, `awalias`, `inian`, …) | ~12.0 M |

- Both are MIT. `@supabase/ssr@0.12.7` has peer `@supabase/supabase-js ^2.114.0`
  (2.120.0 satisfies it) and one dependency, `cookie ^1.0.2`.
- `supabase-js` has an optional peer `@opentelemetry/api`. It's optional, so we don't
  install it.
- Commands, approved. npm's default save-prefix here is `^` and there's no `.npmrc`, so
  pin explicitly:
  ```bash
  npm install --save-exact @supabase/supabase-js@2.120.0 @supabase/ssr@0.12.7
  npm install --save-exact --save-dev @next/env@16.4.6
  ```
- **Not adding:** a Supabase browser client (`createBrowserClient`), because all auth runs
  on the server through forms. No `server-only` package either: Next already handles
  `import "server-only"`, and `resolve-company.ts` uses it today.
- **`@next/env@16.4.6` (devDependency):** `playwright.config.ts` calls its `loadEnvConfig`
  so the E2E tests see `.env.local` values locally. The Next env docs say to install it
  for test runners. It's the same version `next` already pulls in.

## 3. Schema: `supabase/migrations/20261213120000_watchlists.sql`

```sql
-- #16 F6-1: a private watchlist per user (PRD §5 F6, §7 Auth).
-- Rows are readable, insertable and deletable only by their owner (RLS).
-- No UPDATE grant or policy: (a) never updates a row. F6-2 adds that in its own migration.

create table public.watchlists (
  user_id    uuid        not null default auth.uid()
                         references auth.users (id) on delete cascade,
  cik        text        not null check (cik ~ '^[0-9]{10}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, cik)
);

comment on table public.watchlists is
  'F6: companies a signed-in user watches. Owner-only via RLS.';

alter table public.watchlists enable row level security;

-- Supabase grants new public tables to anon and authenticated by default; policies
-- don't remove grants (RLS docs). Keep only what the app uses.
revoke all on table public.watchlists from anon, authenticated;
grant select, insert, delete on table public.watchlists to authenticated;

create policy "watchlists_select_own" on public.watchlists
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "watchlists_insert_own" on public.watchlists
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "watchlists_delete_own" on public.watchlists
  for delete to authenticated
  using ((select auth.uid()) = user_id);
```

Where I differ from your bracket, and why:
- **`primary key (user_id, cik)` instead of only `unique (user_id, cik)`.** It's the same
  constraint plus `not null`, and it gives the table a primary key. Supabase's table
  editor and logical replication expect one, and a surrogate `id` would never be used.
  Its index starts with `user_id`, so it also covers the policies' `user_id` filter
  (the RLS docs say to index every column a policy filters on). No extra index needed.
- **`to authenticated` and `(select auth.uid())`.** The RLS docs say to always name the
  role, and wrapping `auth.uid()` in `select` lets Postgres run it once per statement
  (`initPlan`) instead of once per row.
- **`revoke` / `grant`.** The anon role (a signed-out request with the publishable key)
  gets no access at all, not just "no rows". No `update` grant.
- No secret key anywhere. The app uses only the publishable key plus the user's session,
  so every query goes through RLS.

App code still adds `.eq("user_id", userId)` on select and delete (defense in depth).
The privacy E2E (§7) therefore tests RLS directly through the API, not through app code.

## 4. Auth and the watchlist without JavaScript

### Pages and actions

| Route | Renders | Form actions (Server Actions, `"use server"`) |
| --- | --- | --- |
| `/sign-up` | email + password form; error from `?error=` | `signUp` |
| `/sign-in` | email + password form, hidden `next`; error from `?error=`; if already signed in: "Signed in as …" + links | `signIn` |
| `/watchlist` | signed in: rows (ticker, name, CIK, link, **Remove** form) + **Sign out** form; signed out: "Sign in to see your watchlist" link, rendered in place (200, `noindex`) | `removeFromWatchlist`, `signOut` |
| `/company/[ticker]` | new `WatchlistControl`: signed in → **Add to watchlist** or "In your watchlist" + **Remove**; signed out → link "Sign in to add AAPL to your watchlist" → `/sign-in?next=%2Fcompany%2FAAPL` | `addToWatchlist`, `removeFromWatchlist` |

- **All forms are Server Components with plain `<form action={serverAction}>`.** No
  `useActionState`, no client component. The docs say Server Component forms "support
  progressive enhancement by default". Status codes follow `redirect.md`: "For
  progressive enhancement form submissions, it serves a 303 HTTP redirect response"; with
  JavaScript it's a client-side navigation.
- **Post/redirect/get for every outcome:**
  - Success: `signIn` → `redirect(safeReturnPath(next))`; `signUp` → `/watchlist`;
    `signOut` → `/`; `add`/`remove` → back to the page the form came from (hidden
    `returnTo`, checked by `safeReturnPath`).
  - Failure: `redirect("/sign-in?error=<code>&next=…")`. The URL carries only an error
    code, never the email or password. The page maps the code to a message.
  - `redirect()` stays outside `try` (redirect.md).
- **Session expired between page and submit:** `addToWatchlist` re-checks the user
  (forms.md: "Always verify authentication … inside each Server Action") and redirects
  to `/sign-in?next=<returnTo>`.
- **Validation:** Zod on every action input (CLAUDE.md "Validate every boundary"):
  - email: trimmed, `z.email()`, ≤ 254.
  - password (sign-up): at least 8 characters and at most **72 bytes in UTF-8**,
    measured with `new TextEncoder().encode(p).length`, not `p.length`. 72 is bcrypt's
    input limit in bytes; the Supabase docs don't state a maximum. Sign-in only checks
    it's non-empty, so a later rule change can't lock anyone out.
  - `cik`: `^\d{10}$` **and** present in the cached SEC ticker index (`getCompanyIndex()`),
    so a tampered form can't insert junk.
  - `next` / `returnTo`: `safeReturnPath`.
- **Bound values:** `cik` and `returnTo` are hidden inputs. They're tamperable either way,
  so they're validated, never trusted.
- **Duplicates:** a plain `insert`, and Postgres `23505` (already in the list) counts as
  success. No upsert, so no update grant is needed.
- **Sign out:** `supabase.auth.signOut({ scope: "local" })` ends only this browser's
  session. The default `global` would also sign out other sessions of the same test user
  if two CI runs overlapped.
- **Signed-out `/watchlist` and signed-in `/sign-in` render in place, not `redirect()`:**
  with Cache Components a page's request-time redirect is fixed at 200 without
  JavaScript (#33). A link is the same pattern as F1-3 and `SourceNotFound`.
- **CSRF:** Server Actions compare `Origin` with `Host`/`X-Forwarded-Host` and reject a
  mismatch (server-actions.md). Browsers send `Origin` on a no-JS form POST, and Vercel
  sets the forwarded host, so no `allowedOrigins` is needed.

### Pure logic (strict TDD, `src/lib/domain/`)

| File | Function | Covers |
| --- | --- | --- |
| `return-path.ts` | `safeReturnPath(raw: unknown, fallback = "/watchlist"): string` | only same-site paths: must start with `/`; rejects `//x`, `/\x`, `http:`, `javascript:`, control characters, `%2F%2F` tricks, length > 512 → fallback |
| `auth-input.ts` | Zod schemas `signUpInput`, `signInInput`, `watchlistInput`; `authErrorCode(supabaseCode: string \| undefined): AuthErrorCode`; `authErrorMessage(code): string` | maps Supabase codes (`invalid_credentials`, `user_already_exists`, `weak_password`, `over_request_rate_limit`, `email_address_invalid`, unknown → `unexpected`) to our URL codes and messages |

Test names start with `F6-1:`, auth tests included (decided in review), for example
`"F6-1: safeReturnPath rejects protocol-relative //evil.example"`.

### Adapters (`src/lib/sources/`, unit tests mock `@supabase/ssr`)

- `supabase-env.ts`: `supabaseConfig(): { url, publishableKey } | null`, Zod-validated.
  Missing vars return `null`, so the build and anonymous pages keep working with no
  Supabase (CI without vars, a fork). Auth pages then show "Sign-in is not configured".
- `supabase-server.ts`: `createSupabaseServerClient()` (the `server.ts` pattern above:
  `cookies()` `getAll`/`setAll`, with `setAll` in `try/catch` for Server Components) and
  `getCurrentUser(): Promise<{ id: string; email: string } | null>` via
  `auth.getClaims()`. Supabase: "Use `getClaims` to protect pages and user data";
  `getSession()` "shouldn't be trusted" on the server. A new client per call, never at
  module level (Fluid compute warning).
- `supabase-proxy.ts`: `updateSession(request, response)` (§6).
- `watchlist.ts`: `listWatchlist(userId)`, `addToWatchlist(userId, cik)`,
  `removeFromWatchlist(userId, cik)`. Each takes the request's client and returns
  `{ ok: true } | { ok: false; reason }`.

## 5. Email confirmation: recommend **off** (agree)

From the Supabase docs (2026-12-13):
- **Built-in SMTP:** "Currently this value is set to **2 messages per hour**", on every
  plan. It also "will refuse to deliver messages to addresses that are not part of the
  project's team" ("Email address not authorized"). So with confirmation on, a grader
  could never confirm an account. The rate limit isn't even the main problem.
- "Confirm email" is on by default for hosted projects. You turn it off under
  **Authentication → Sign In / Providers → Email** (the docs call this the "Auth
  Providers page").
- With it off, `signUp` returns a session right away. **To verify** on the first manual
  sign-up: the docs fetched don't state the return shape. If it returns no session, the
  action falls back to `signInWithPassword` with the same credentials.
- With it off, signing up with an existing email returns an error
  (`user_already_exists`), which we show as "An account with this email already
  exists". **To verify** too: the signUp reference only says it "may" return an error
  that hides whether the account exists.

**Trade-off (goes into `docs/deploy.md`):**
- Anyone can register any address, including one they don't own.
- There's no password reset in v1, because that needs email. Forgotten password means a
  new account; for the test users, you reset them in the dashboard.
- Accepted for a class project, where the alternative is that nobody outside the team
  can sign up.
- To turn confirmation on later: custom SMTP (30 emails/hour by default) plus an
  `/auth/confirm` route (`verifyOtp` with `token_hash`).
- **Rate limits** (Supabase rate-limits table; the live values are under
  **Authentication → Rate Limits**):
  - sign-up (`/auth/v1/signup`): 30 requests per 5 minutes per IP;
  - password sign-in goes through `/auth/v1/token`, which shares 150 requests per
    5 minutes per IP with token refresh.
  - Our calls come from Vercel's servers (and from the proxy's session refresh), not
    from the user's browser, so all users share those budgets. That's fine at class
    scale; it's a known limitation.

## 6. Sessions and caching

**Proxy** (`src/proxy.ts`), in this order:
1. `/company/*` ticker-case redirect, unchanged and first. It's pure string work and
   returns early with its 307.
2. **Session refresh only when a Supabase auth cookie exists** (`sb-…-auth-token`, or
   its chunked `.0`/`.1` parts). Anonymous visitors, including every SEC-heavy page view
   by a non-user, skip the Supabase client entirely.
   - That's a deliberate deviation from the template, which always calls `getClaims()`.
     With no auth cookie there's nothing to refresh, and the Next proxy docs say to keep
     proxy checks fast.
3. `updateSession`, following the template:
   - `createServerClient` with `getAll` from `request.cookies`.
   - `setAll` writes the cookies to `request.cookies` and to a fresh
     `NextResponse.next({ request })`.
   - Then **immediately** `await supabase.auth.getClaims()`. Template: "Do not run code
     between createServerClient and supabase.auth.getClaims()".
   - Return that response as is.
   - No redirect for signed-out users: pages render their own signed-out state.
   - Cache headers: `@supabase/ssr` ≥ 0.10 passes `Cache-Control`/`Expires`/`Pragma`
     along with the cookies to `setAll` (advanced guide). We apply them to the response,
     so a response that sets an auth cookie is never cached by Vercel's CDN.

**Matcher**, extended only where auth is read or written:

```ts
matcher: ["/company/:path*", "/watchlist", "/sign-in", "/sign-up"]
```

- Server Action POSTs go to the page's own URL, so they're covered.
- `/`, `/search` and `/go` never touch auth and aren't matched.
- **Why `/company/:path*` refreshes too:** the company page reads the user for the
  Add/Remove control.

**Where `cookies()` is read:**
- Only the company page (`WatchlistControl`), `/watchlist`, `/sign-in`, `/sign-up`
  and the actions read cookies. **Never the root layout.**
- The root layout gets a static header with "FinLens" and a plain "Watchlist" link.
  The link doesn't depend on the user, so every public page keeps its static shell.
- The company page and `/watchlist` already render request-time data outside
  `<Suspense>` with `instant = false` (no-JS rule, PRD §7). `cookies()` follows the same
  rule: cookies.md says calling it outside a boundary "prevents the route from being
  prerendered", which `instant = false` accepts.
- `/sign-in`, `/sign-up` and `/watchlist` set `instant = false` and render without
  `<Suspense>`, like `/search`.

**No `"use cache"` for watchlist data:**
- Queries run per request with the user's JWT, so RLS applies.
- A plain `"use cache"` function can't read cookies.
- The list is small, so a per-request read is cheap.

**JWT signing keys:** `getClaims()` verifies the token locally, using cached JWKS, only
with asymmetric signing keys. With the legacy HS256 secret it falls back to a network
call to Supabase on each check. Your steps include checking which one the project uses.

## 7. Tests

**Unit (Vitest):**
- Domain: strict TDD, red commit then green commit, for `return-path.ts` and
  `auth-input.ts`.
- Adapters: `supabase-env`, `watchlist` (mocked client: `23505` → ok, user filter
  applied) and `proxy.test.ts`, extended to check:
  - the ticker 307 is unchanged;
  - no auth cookie → no Supabase client is created;
  - with a cookie → `updateSession` runs and its cookies are on the response;
  - `/watchlist` isn't ticker-normalized.
- Coverage of `src/lib/domain` stays ≥ 80%.

**E2E (Playwright, production build via `npm run test:e2e:prod`, JavaScript off unless stated):**

| Spec | Test (all names start `F6-1:`) |
| --- | --- |
| `e2e/f6-auth.spec.ts` | sign in as A: the POST is **303** with `Location: /watchlist`, and the page shows A's email |
| | wrong password: 303 to `/sign-in?error=invalid_credentials`, message visible, still signed out |
| | sign up with a 5-character password: error shown, no account created |
| | sign up with A's email: "already exists" message (exercises the real `signUp` path without creating users on every run) |
| | sign out: 303 to `/`; `/watchlist` then shows the signed-out state |
| | `/watchlist` signed out: status 200, `noindex`, sign-in link |
| `e2e/f6-watchlist.spec.ts` | signed-out `/company/AAPL` shows the sign-in link with `next=/company/AAPL`; after signing in, it lands back on `/company/AAPL` |
| | add AAPL: 303 back to `/company/AAPL`, shows "In your watchlist"; `/watchlist` lists AAPL |
| | remove from `/watchlist`: 303, row gone |
| | tampered `cik` (`0000000000`): rejected, nothing inserted |
| | same flow once with JavaScript **on** (client-side navigation path) |
| `e2e/f6-privacy.spec.ts` | **UI:** A adds MSFT; B signs in; B's `/watchlist` doesn't list MSFT |
| | **API** (supabase-js in the test process, publishable key, no browser): B `select *` returns no row of A's |
| | B `delete({ count: "exact" }).eq("user_id", A.id)` returns `count === 0`; then A still sees MSFT |
| | B `insert { user_id: A.id }` fails RLS (`42501`) |
| | the anon client (no session) gets `permission denied`, not rows |

- **Skips:** the auth, watchlist and privacy specs need the Supabase vars and the four
  test-user secrets. Without them they skip with
  `"E2E_USER_A_*/E2E_USER_B_* not set: Supabase E2E skipped"`, like the live sec.gov
  check in `f3-source-drill-down.spec.ts`. The signed-out company-page test only needs
  the Supabase vars.
- **Isolation:** each test first deletes its own user's rows through the API (owner
  delete, allowed by RLS), and uses its own ticker (AAPL in the watchlist spec, MSFT in
  privacy). Runs stay 1 worker. Two PRs' CI runs at the same moment could still race on
  the shared test users. That's accepted, with `retries: 1` in CI.
- **Which Supabase project:** CI E2E runs against the production project (there's only
  one) and touches only the two test users' own rows. This also goes into
  `docs/deploy.md`.
- **303 proof:** `page.waitForResponse(r => r.request().method() === "POST")`, then
  status and `Location`, as in `no-js-status.spec.ts`.

**CI names (proposal):**

| Name | Kind | Jobs | Why that kind |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | **repository variable** (`vars.`) | build, e2e | public by design: the publishable key can only do what RLS allows, and anything `NEXT_PUBLIC_` ends up in the bundle anyway. A variable is visible in settings, so you can check it |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | **repository variable** | build, e2e | same |
| `E2E_USER_A_EMAIL`, `E2E_USER_A_PASSWORD`, `E2E_USER_B_EMAIL`, `E2E_USER_B_PASSWORD` | **repository secrets** | e2e | real credentials; masked in logs |

- **Both jobs need the Supabase vars at build time.** `NEXT_PUBLIC_*` references are
  replaced at `next build`, in server code too (env docs: "replace all references … in
  the Node.js environment with the value from the environment in which you run `next
  build`"). `test:e2e:prod` builds inside the e2e job, so that job's env needs them
  before the build.
- **Same consequence for Vercel:** the "is a Secret var available at build time?"
  question in deploy.md matters for server code as well. (a) has no browser Supabase
  client, so the bundle check there becomes "sign in works on the preview".

## 8. Your steps (browser only; never paste keys or passwords into the chat)

Do 1–4 after approving the plan and before I start commit 8. Do 5–6 before the PR's CI
run.

1. **Run the migration:** Supabase → project `finlens` → **SQL Editor** → New query →
   paste the contents of `supabase/migrations/20261213120000_watchlists.sql` (from the
   repo, after commit 3) → **Run**. Check under **Table Editor** that `watchlists` shows
   "RLS enabled", and under **Authentication → Policies** that it has the three
   policies.
2. **Auth settings:**
   - **Authentication → Sign In / Providers → Email:** turn **Confirm email** off.
     Leave "Allow new users to sign up" on. Optional: set the minimum password length
     to 8, to match the form.
   - **Authentication → URL Configuration:**
     - **Site URL:** `https://finlens-mauve.vercel.app`.
     - **Redirect URLs:** add `https://finlens-mauve.vercel.app/**`,
       `http://localhost:3000/**`, `http://localhost:3100/**` (the prod-build E2E
       port).
     - With confirmation off and no OAuth, nothing redirects through Supabase yet.
       These keep future email links off `localhost`.
3. **JWT keys:** **Settings → JWT Keys**. Tell me only whether it says "ECC/RSA
   (asymmetric)" or "Legacy HS256 (shared secret)". If it's legacy, I'll note the extra
   network call; migrating is optional.
4. **Test users:**
   - **Authentication → Users → Add user → Create new user**, twice, with **Auto
     Confirm User** checked.
   - Use addresses you control, for example plus-addresses of your own mailbox. No
     email is sent.
   - Use long random passwords and keep them only in your password manager.
   - Put the same four values in your local `.env.local` as `E2E_USER_A_EMAIL`,
     `E2E_USER_A_PASSWORD`, `E2E_USER_B_EMAIL`, `E2E_USER_B_PASSWORD`. I won't read
     that file.
   - Make sure `.env.local` also has `NEXT_PUBLIC_SUPABASE_URL` and
     `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (same values as in Vercel).
5. **GitHub** → repo → **Settings → Secrets and variables → Actions:**
   - **Variables** tab: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
     (same values as in Vercel).
   - **Secrets** tab: the four `E2E_USER_*` values.
6. **Vercel:** nothing new. The two Supabase vars are already set for Production and
   Preview (#19). After the PR's preview deploys, sign in there once to confirm that
   build-time inlining of the Secret-type vars works (deploy.md open question).

## 9. PR (b) outline: F6-2 change flags

- **"Last visit" decision (to make in (b)):** updating a baseline while `/watchlist`
  renders would be a side effect of rendering, and prefetch could trigger it.
  - Recommendation: a **"Mark as seen"** form per row and a "Mark all as seen" form
    (Server Actions, which work without JS). Flags compare against the last
    "marked as seen".
  - Adding a company sets its first baseline.
  - This changes what "since the user's last visit" means in the PRD wording, so I'd
    ask before editing the PRD.
- **Second migration** (ask first):
  ```sql
  alter table public.watchlists
    add column seen_at      timestamptz not null default now(),
    add column seen_margins jsonb;  -- {"period":"Q3 FY2026","gross_margin":0.462,"operating_margin":0.31,"net_margin":0.25}
  grant update (seen_at, seen_margins) on public.watchlists to authenticated;
  create policy "watchlists_update_own" on public.watchlists for update to authenticated
    using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
  ```
- **SEC submissions adapter** (`src/lib/sources/submissions.ts`, shared with F5 #17):
  - Fetches `data.sec.gov/submissions/CIK##########.json` with `User-Agent`.
  - A Zod schema for `filings.recent`'s parallel arrays (`form`, `filingDate`,
    `acceptanceDateTime`, `accessionNumber`, `items`, `primaryDocument`).
  - `"use cache"` + `cacheLife("hours")`: filings are fresher than facts.
- **Domain (TDD, `F6-2:`):** `watchlistFlags({ seenAt, seenMargins }, { filings, latestMargins })`
  → `[{ kind: "new_filing", form, acceptedAt, accession } | { kind: "margin_move", metric, from, to }]`.
  - A filing counts when `acceptanceDateTime > seen_at` and its form is 10-K, 10-Q or
    8-K.
  - **Question:** should amendments and 10-KT count, as in F2-5?
  - A margin move is |Δ| > 0.03 for gross, operating or net margin of the latest
    period. Exactly 3 pp doesn't flag.
  - A `null` on either side means no flag. Margins come from `buildCompanyMetrics`.
- **UI:** flags with an icon and text ("New 8-K filed Dec 11", "Net margin ▲ 4.1 pp"),
  never color alone.
- **Cap:** 20 companies per watchlist. That way a `/watchlist` view costs at most 40
  SEC requests on a cold cache, all cached and spaced for the ≤ 10 req/s rule.

## 10. Commits for PR (a), in order

1. `docs(f6): watchlist plan (#16)`: this file.
2. `chore(deps): add @supabase/supabase-js, @supabase/ssr and @next/env (#16)`: exact
   pins (§2).
3. `feat(f6): watchlists table with owner-only RLS (F6-1)`: migration plus the
   "Database migrations" section in `docs/deploy.md` (your step 1, and that CI E2E uses
   the production project).
4. `test(f6): red — safe return path for sign-in redirects (F6-1)`.
5. `test(f6): red — auth and watchlist form inputs and error codes (F6-1)`.
   **Stop here for review.** Each failure must be a "not implemented" error from a stub,
   not an import or syntax error.
6. `feat(f6): safe return path (F6-1)`: green, then refactor if needed.
7. `feat(f6): Zod form inputs and auth error codes (F6-1)`: green.
8. `feat(f6): Supabase server client and session refresh in proxy (F6-1)`: env, server
   client, `updateSession`, matcher, plus `proxy.test.ts`.
9. `feat(f6): sign up, sign in and sign out with Server Action forms (F6-1)`:
   - pages, actions, the static header link;
   - `e2e/f6-auth.spec.ts`;
   - `loadEnvConfig` in `playwright.config.ts` (which the prod config imports), so the
     spec runs locally instead of skipping.

   This is the earliest point the no-JS 303 is proven (see risk 1).
10. `feat(f6): add and remove companies from the company page and /watchlist (F6-1)`:
    plus `e2e/f6-watchlist.spec.ts`.
11. `test(f6): E2E — user B can't read or delete user A's rows (F6-1)`:
    `e2e/f6-privacy.spec.ts`.
12. `ci: Supabase variables and E2E test-user secrets (#16)`.
13. `docs(f6): auth settings, env and CI secrets in deploy.md and .env.example (#16)`.

## 11. Risks and open questions

1. **No-JS Server Action → real 303 under Cache Components.** redirect.md says yes, and
   the action runs before any render. #33 showed docs and the prod build can disagree,
   so commit 9 proves it with the prod-build E2E before more is built on it.
   - Fallback if it's 200: route handlers (`POST /auth/sign-in` etc.) returning
     `NextResponse.redirect(url, 303)`, the same pattern as `/go`.
2. **`signUp` return shape with confirmation off:** to verify on the first manual
   sign-up. Fallback in §5.
3. **Shared test users across concurrent CI runs:** accepted (§7).
4. **F6-2 decisions** (§9), for PR (b): "Mark as seen" vs automatic last visit; whether
   amendments count.
