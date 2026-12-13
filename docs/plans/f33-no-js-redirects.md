# #33 No-JS redirects and 404s return 200 — implementation plan

## Context

With Cache Components, a production build sends the prerendered shell first, and that
fixes the status at `200` (loading.md, "Status codes"):

> With Cache Components, an interrupt can preserve its status when it runs during
> prerendering, before the response begins. A request-time check inside the page runs
> after the shell is sent, even when the shell is empty and the route sets
> `instant = false`, so the status remains `200`.

So every `redirect()` / `notFound()` that depends on `params` or `searchParams` only works
with JavaScript. `next dev` sends no shell first, which is why the no-JS E2E tests pass
locally and in CI. Anything that must work without JavaScript (PRD §6) has to happen
**before page rendering** (in Proxy or a Route Handler), or be rendered in place.

Today's request-time interrupts:

| Where | Call | #33 case |
| --- | --- | --- |
| `search/page.tsx:47` | `redirect(companyHref)` on an exact ticker | `/search?q=AAPL` |
| `resolve-company.ts:35` | `redirect("/search?q=…")` on an unknown ticker | `/company/ZZZQQQ` (and its source pages) |
| `resolve-company.ts:37` | `redirect(canonicalPath)` on a non-canonical spelling | `/company/aapl`, `/company/aapl/FY2025/net_margin`, `/company/BRK.B` |
| `[metric]/page.tsx:37, 64` | `notFound()` on a bad period/metric or no data | `/company/AAPL/FY1990/revenue` |

What the docs allow:
- **Proxy** runs before routes render and can redirect, rewrite or return a response.
  But it "is _not_ intended for slow data fetching", `"use cache"` has no effect there,
  and `fetch` caching doesn't work (getting-started/proxy, "Limitations"). So Proxy
  cannot reuse `getCompanyIndex()`; any ticker *lookup* in Proxy would refetch the SEC
  ticker file (several MB) per request. Proxy must stay pure string work.
- **Route Handlers** can read the query, call the cached `getCompanyIndex()` and return
  `NextResponse.redirect()` (307) with a real status.
- **`next/form`** with a string action does a client-side navigation and **prefetches the
  action path** when visible (form.md). Its docs only describe pages as targets; a
  Route Handler target is undocumented, and the prefetch would hit the handler. So
  search uses a plain `<form method="get">`.

## Decisions

### 1. Ticker case → `proxy.ts` — agree, with one addition

`src/proxy.ts`, `matcher: "/company/:path*"`. It takes the ticker segment (the first
segment after `/company/`), decodes it, normalizes it, and when the result differs from
the decoded segment returns `NextResponse.redirect(url, 307)` to the same path with only
that segment replaced (re-encoded with `encodeURIComponent`), the rest of the path and
the query string kept. Otherwise `NextResponse.next()` (no ticker segment, e.g.
`/company`, also passes through). No SEC fetch.

Normalizer in `src/lib/domain/ticker-path.ts` (strict TDD, red commit → stop for your OK
→ green):

```ts
/** SEC spelling of a typed ticker: uppercase, "." "/" and spaces → "-". Pure string work. */
export function normalizeTickerSegment(segment: string): string;
```

It takes the raw (still percent-encoded) segment and returns the **decoded** canonical
ticker; the proxy compares decoded to decoded, so `^GSPC` vs `%5EGSPC` can't loop.
Planned tests (`F1-1: …`):
- `aapl`, `Aapl` → `AAPL`; `AAPL` → `AAPL`
- `brk.b`, `BRK.B`, `brk%2Fb`, `brk%20b` → `BRK-B`; `BRK-B` unchanged
- percent-encoded letters: `aap%6C` → `AAPL`
- a malformed escape (`%E0%A4%A`) is normalized as typed, no throw
- empty segment → `""`
- idempotent: `f(encode(f(x))) === f(x)` for every case above (no redirect loops)

**Addition — what Proxy can't fix.** Proxy can't know where SEC puts a hyphen, so
`/company/BRKB` (no separator) stays `BRKB`, and the page still finds BRK-B through
`tickerKey`. Today that is a `redirect()` (broken in production). Plan: render the
company page in place with `<link rel="canonical" href="/company/BRK-B">` (via
`generateMetadata` → `alternates.canonical`). All links on the page already use
`company.ticker`, so drill-downs go to canonical URLs. `resolveCompany` loses both
redirects.

Also a small unit test of `proxy()` itself (`src/proxy.test.ts`, `new NextRequest(…)`,
assert the `Location` header and pass-through), not strict TDD; it is glue, and E2E
covers it too.

Cost: Proxy runs on every `/company/*` request, including RSC prefetches. It is a few
string operations; on Vercel it adds a function invocation per company-page request.

### 2. Exact-ticker search → Route Handler `/go` — agree; plain `<form>`

- `src/app/go/route.ts`, `GET /go?q=…`. Validates `q` with the existing Zod
  `parseSearchQuery` (first value, trimmed, cut to 100), looks up the cached
  `getCompanyIndex()`, returns `NextResponse.redirect(…, 307)`:
  exact ticker → `/company/TICKER`; anything else, an empty query, or SEC down →
  `/search?q=…` (the search page already shows the empty state / `SecUnavailable`).
- The decision itself is pure: `searchDestination(result, query): string` in
  `src/lib/domain/company-search.ts` (or `ticker-path.ts`), tested in the same red commit
  as decision 1 (`F1-1: an exact ticker goes to /company/TICKER`, `F1-1: anything else
  goes to /search?q=…, encoded`). This is my addition; it keeps the handler thin.
- `SearchForm` becomes a plain `<form action="/go" method="get" role="search">` (with or
  without JavaScript). Cost: a full page load on submit instead of a client navigation;
  acceptable for one submit. (If you'd rather keep `next/form`, I can try it against a
  production build first, but it would rely on undocumented behavior.)
- `/search` no longer redirects. A direct `/search?q=AAPL` shows the exact match as a
  one-row list (`SearchResults` already handles `kind: "exact"`), with a heading
  "Ticker match for “AAPL”". `searchCompanies` stays unchanged (no prefix matches after
  the exact one).

### 3. Unknown ticker → render the F1-3 empty state in place — agree

`resolveCompany` returns a union instead of redirecting:
`{ kind: "found", company } | { kind: "not_found", query, result } | { kind: "sec_unavailable" }`.
Both `/company/[ticker]` and its source pages render a shared `UnknownCompany` component
for `not_found`: the search form prefilled with the ticker plus `SearchResults` (no-match
suggestions, or prefix matches for e.g. `/company/APP`). Status `200`; `generateMetadata`
returns `robots: { index: false }` and a title "Unknown ticker · FinLens". This matches
F1-3 ("an empty state with suggestions, not an error page").

To verify early in the build: `generateMetadata` reading `params` on an `instant = false`
route under Cache Components; it calls the same cached index, so no extra SEC request.

### 4. Source page not found → keep 200 + noindex — agree; a Proxy 404 isn't worth it

> **Found during implementation:** on a production build, `notFound()` keeps the 200
> but puts the not-found UI only in the page data that JavaScript reads, so without
> JavaScript the page is blank (the `noindex` tag is there). The issue's "the message
> is shown" held only with JavaScript. So the agreed outcome (200 + message +
> `noindex`) is reached the same way as decision 3: the page renders `SourceNotFound`
> in place, and `generateMetadata` sets `noindex`. A shared `loadSourcePage` serves
> both; the ticker index and companyfacts are cached, so it adds no SEC request.
> `not-found.tsx` became the `SourceNotFound` component.

Keep `notFound()` and `not-found.tsx`: production shows the message with `200`, and
loading.md says Next.js adds `<meta name="robots" content="noindex">` to a streamed 404;
the E2E test checks the tag is there. PRD gets a sentence in §6 citing loading.md.

Why not a real 404 via Proxy: Proxy could check the *format* (bad period, bad metric)
with the pure `parseSourceParams`, but not FY1990, which needs companyfacts (no fetching
in Proxy). That would give two statuses for "not found" depending on why, plus duplicated
routing logic, for no user-visible gain. Revisit only if analytics ever needs real 404s.

### 5. CI and E2E against a production build — agree, with a separate config

- `playwright.prod.config.ts` imports the base config and overrides `webServer`:
  `npm run build && npm run start -- -p 3100`, `baseURL` `http://localhost:3100`,
  `reuseExistingServer: false`, `timeout: 300_000`. A **different port and no reuse**
  so a running `next dev` on :3000 can never be silently tested instead. No env-var
  switch, so no `cross-env` dependency on Windows.
- `package.json`: `"test:e2e:prod": "playwright test -c playwright.prod.config.ts"`.
  `npm run test:e2e` stays on `next dev`.
- `ci.yml`: the `e2e` job runs `npm run test:e2e:prod` (it builds inside the
  web-server command; `SEC_USER_AGENT` is inherited by `next start`). The `build` job
  stays as the earlier gate; the duplicate build costs about a minute, simpler than
  passing `.next` between jobs as an artifact.
- New `e2e/no-js-status.spec.ts`: every case below gets a request-level test
  (`request.get(path, { maxRedirects: 0 })` → status and `Location`) and a page-level
  test with `javaScriptEnabled: false` (final URL and visible content).

| Case | Status | Then |
| --- | --- | --- |
| `/company/aapl` | 307 → `/company/AAPL` | company page with tables |
| `/company/brk.b` | 307 → `/company/BRK-B` | Berkshire page |
| `/company/BRKB` | 200 | Berkshire page, canonical link to `/company/BRK-B` |
| `/company/aapl/FY2025/net_margin` | 307 → `/company/AAPL/FY2025/net_margin` | source page |
| `/company/ZZZQQQ` | 200 | F1-3 empty state, `noindex` |
| `/company/ZZZQQQ/FY2025/revenue` | 200 | F1-3 empty state, `noindex` |
| `/go?q=AAPL`, `/go?q=aapl` | 307 → `/company/AAPL` | company page |
| `/go?q=apple` | 307 → `/search?q=apple` | name matches |
| home form "AAPL", no JS | 307 via `/go` | company page |
| `/search?q=AAPL` | 200 | AAPL listed first |
| `/company/AAPL/FY1990/revenue`, `/company/AAPL/FY2025/bogus` | 200 | "Source page not found", `noindex` |

**Existing test that changes (approved):** `e2e/f3-source-drill-down.spec.ts:164`
expects `404` for not-found source pages. Under decision 4 the spec becomes `200` +
the not-found message + the `noindex` meta tag. The other no-JS tests (F1 `/search?q=micro`, F2 search
"AAPL" and `/company/aapl`) keep their assertions; they now run against production.

### 6. Fix the wrong statements — agree

- PRD §7 Architecture row: pages that must work without JavaScript render their data in
  the first response without `<Suspense>` (`instant = false`), but status codes and
  redirects that must work without JavaScript happen before rendering (Proxy for ticker
  case, a Route Handler for search); request-time `redirect()` / `notFound()` in a page
  only work with JavaScript (loading.md, "Status codes").
- PRD §6: unknown tickers and missing source pages show their message with status `200`
  and `noindex`.
- Comments: `search/page.tsx` (12–17), `company/[ticker]/page.tsx` (10–15),
  `[metric]/page.tsx` (15–17), `resolve-company.ts` (14–19).
- `docs/deploy.md`: replace "Known issue (#33)" with a short note on how it was fixed,
  and update the smoke-check block's expected codes.
- Older plans in `docs/plans/` stay as written (history).

### 7. Production smoke check after merge — agree

After Vercel deploys `main`, run against `https://finlens-mauve.vercel.app`:

```bash
BASE=https://finlens-mauve.vercel.app
st() { curl -sS -o /dev/null -w "%{http_code} %{redirect_url}\n" "$BASE$1"; }
st /company/aapl                        # 307 …/company/AAPL
st /company/brk.b                       # 307 …/company/BRK-B
st /company/aapl/FY2025/net_margin      # 307 …/company/AAPL/FY2025/net_margin
st "/go?q=AAPL"                         # 307 …/company/AAPL
st "/go?q=apple"                        # 307 …/search?q=apple
curl -sS "$BASE/" | grep -o 'action="/go"'
curl -sS "$BASE/search?q=AAPL" | grep -o 'href="/company/AAPL"' | head -1
curl -sS -w "%{http_code}\n" "$BASE/company/ZZZQQQ" | grep -o 'No company matches\|noindex\|^200$'
curl -sS -w "%{http_code}\n" "$BASE/company/BRKB" | grep -o 'rel="canonical"[^>]*\|^200$'
curl -sS -w "%{http_code}\n" "$BASE/company/AAPL/FY1990/revenue" | grep -o 'Source page not found\|noindex\|^200$'
```

Results are posted as a comment on #33 (no separate docs PR). The `docs/deploy.md`
results line waits for the #22 README PR. The PR for this branch says "Closes #33".

## Commits, in order

1. `docs(plan): no-JS redirects plan (#33)` — this file, after your review.
2. `ci(e2e): run Playwright against a production build (#33)` — prod config, script,
   CI job. Done first so every later commit is checked against `next start` locally
   (the existing no-JS tests go red here, which shows the bug).
3. `test(f1): ticker segment normalizer and search destination (F1-1)` — **red**;
   stop for your OK.
4. `feat(f1): normalize ticker segment and search destination (F1-1)` — green
   (+ refactor commit if needed).
5. `feat(f1): proxy redirects non-SEC ticker spelling with a real 307 (F1-1)` —
   `proxy.ts`, its unit test, `resolveCompany` drops the case redirect, `BRKB`
   canonical link, E2E rows for case.
6. `feat(f1): search form submits to /go for a real exact-ticker 307 (F1-1)` —
   route handler, plain form, `/search` stops redirecting, E2E rows for search.
7. `feat(f1): unknown ticker shows the F1-3 empty state in place (F1-3)` — union
   result, `UnknownCompany`, `noindex`, on both company routes, E2E rows.
8. `test(f3): not-found source pages are 200 + noindex (#33)` — the approved F3
   test change.
9. `docs(prd): status codes without JavaScript under Cache Components (#33)` — PRD §6
   and §7, code comments, `docs/deploy.md`.
10. After merge and the Vercel deploy: run the production smoke check (decision 7) and
    post the results as a comment on #33. No commit.

## Review decisions (approved 2026-12-13)

- The F3 E2E `404` assertion changes to `200` + the not-found message + the `noindex`
  meta tag. The `404` expectation was written against `next dev`; decision 4 changes
  the spec.
- Both additions approved: `searchDestination` in the domain red commit, and the
  in-place canonical link for `/company/BRKB`.
- `/search?q=AAPL` shows the exact match alone; F1 search logic (`searchCompanies`)
  stays unchanged.
- No separate docs PR after merge: smoke-check results go in a comment on #33.
