# F2 Company page — implementation plan (#14)

## Context
The F2 domain chain is done (#12) and stays unchanged:

```
XbrlFact[] ─ buildFiscalCalendar (F2-3) ─ latestByPeriod (F2-5) → PeriodValue[]
PeriodValue[] + key ─ computeMetrics (F2-4; uses resolveMetric F2-1, deriveQ4 F2-2)
                    → Record<CanonicalMetric, MetricResult>   (value | null + reason, formula, inputs)
PeriodValue[] ─ checkGrossProfit / dataQualityFlags (F2-6) → ConsistencyCheck
```

What is missing: fetching companyfacts, choosing which periods to show, and the UI.
`/company/[ticker]` today resolves the ticker and shows name + CIK inside `<Suspense>`.

What the fixtures give (checked with a throwaway script, not committed):

| | Fiscal years (latest 5) | Quarters (latest 4) | F2-6 flags |
| --- | --- | --- | --- |
| Apple (FY ends late Sep) | FY2026 … FY2022 | Q4 FY2026 (derived), Q3, Q2, Q1 FY2026 | none |
| JPMorgan (FY = calendar) | FY2025 … FY2021 | Q3, Q2, Q1 FY2026, Q4 FY2025 (derived) | none |

No `FY…Q4` key exists in `PeriodValue[]`: Q4 only appears through `computeMetrics`
(derived flows, year-end balances). So period selection must add Q4 for every fiscal
year that has an FY value.

## Finding: the company page is broken without JavaScript today
`curl http://localhost:3000/company/AAPL` (dev server, today): the company heading is
sent inside `<div hidden id="S:0">`, and the only visible text is "Loading company…".
React reveals it with an inline script, so without JS it stays hidden — the same bug as
/search before 0e2afac. Also, `/company/aapl` answers **200** (redirect streamed inside
the boundary), while `/search?q=aapl`, which has no Suspense, answers a real **307**.

Docs read (`node_modules/next/dist/docs/01-app/`):
- `03-api-reference/03-file-conventions/02-route-segment-config/instant.md`:
  `instant = false` opts the segment out of instant-navigation and static-shell
  validation; the route still prerenders and streams.
- `03-api-reference/03-file-conventions/loading.md` (Status codes): with Cache
  Components the shell is sent first; anything behind a Suspense boundary streams later.
- `02-guides/incremental-static-regeneration-cache-components.md`: with Partial
  Prefetching, awaiting `params` inside `<Suspense>` serves the shared App Shell
  (fallback) for unlisted params — exactly what a no-JS browser gets stuck on.
- `03-api-reference/01-directives/use-cache.md`: arguments and return values must be
  serializable; arguments are part of the cache key.

**Decision: same pattern as /search.** The page awaits `params` and its data itself, with
no `<Suspense>` and no `loading.tsx`, and exports `instant = false`, so the whole page
(and any redirect, as a real 307) is in the first response. Data stays cached per
company with `"use cache"`, so after the first visit the page is fast anyway.
Trade-off: no "Loading…" fallback on the first, uncached fetch (a few seconds), and this
departs from PRD §7 "pages load data per request inside `<Suspense>`" — PRD §6 (works
without JS) wins, as it did for /search. Rejected: `generateStaticParams` for curated
tickers — any other ticker still gets the hidden-fallback shell.

## Design

### 1. SEC companyfacts adapter — `src/lib/sources/`
- `sec.ts` (uncached, testable): `companyFactsUrl(cik)` →
  `https://data.sec.gov/api/xbrl/companyfacts/CIK##########.json`, and
  `fetchCompanyFacts(cik, fetchImpl = fetch): Promise<XbrlFact[]>` using the existing
  `secFetchJson` (same User-Agent, `SecFetchError`, 403/429 rate-limit flag).
- Zod in two layers, so we don't strictly parse megabytes of unused facts:
  a loose outer schema (`facts["us-gaap"]` is a record of `{ units: record(unknown[]) }`),
  then a strict row schema (`start?`, `end`, `val`, `accn`, `fy` nullable, `fp`
  nullable, `form`, `filed`, `frame?`) applied only to the `USD` rows of the concepts in
  `CONCEPT_LISTS`. Output: `XbrlFact[]` (plain objects, serializable).
- HTTP 404 (SEC has no XBRL facts for this CIK, e.g. some funds) → `[]`, so the page
  shows an empty state; every other error throws as today.
- `company-facts.ts`: `getCompanyFacts(cik: string)` with `"use cache"` +
  `cacheLife("days")` wrapping `fetchCompanyFacts`. The cache holds only the filtered
  `XbrlFact[]` (Apple: ~1.5k facts), not the raw JSON. Errors are not cached.
- Tests `src/lib/sources/company-facts.test.ts` (new file; `sec.test.ts` untouched),
  mocked fetch built from the Apple fixture: URL + User-Agent; keeps only
  `CONCEPT_LISTS` concepts and USD rows; maps `start` absent → `null`, `frame` absent →
  `null`; malformed row in a wanted concept → Zod error; a malformed unwanted concept
  is ignored; 404 → `[]`; 429 → `SecFetchError`; `getCompanyFacts` passes through.

### 2. Assembly — `src/lib/domain/company-metrics.ts` (strict TDD)
```ts
export interface MetricsPeriod {
  key: string;            // "FY2025", "FY2025Q2"
  fy: number;
  fp: "FY" | "Q1" | "Q2" | "Q3" | "Q4";
  label: string;          // "FY2025", "Q2 FY2025"
  metrics: Record<CanonicalMetric, MetricResult>;   // full results, for F3 (#15)
  qualityCheck: ConsistencyCheck;                   // F2-6 for this key (flagged or not)
}
export interface CompanyMetrics { years: MetricsPeriod[]; quarters: MetricsPeriod[] }

export function buildCompanyMetrics(
  facts: readonly XbrlFact[], overrides: ConceptOverrides = {},
  options = { years: 5, quarters: 4 },
): CompanyMetrics
```
- Chain: `buildFiscalCalendar` → `latestByPeriod` → for each chosen key
  `computeMetrics` and `checkGrossProfit`. No I/O, no clock (the "latest" period is the
  latest in the data, not relative to today).
- Years: fiscal years with an annual (non-instant `FY`) value, newest first, max 5.
- Quarters: keys `FY{n}Q1–Q3` from quarter values (duration or instant), plus
  `FY{n}Q4` for each `n` with an annual value; newest first, max 4.
- Newest first because PRD §6 wants the latest numbers visible without scrolling.
- No facts / no calendar → `{ years: [], quarters: [] }`.

Red tests, `src/lib/domain/company-metrics.test.ts` (Apple + JPMorgan fixtures):
- `F2-3: shows the last five fiscal years, newest first (Apple FY2026…FY2022)`
- `F2-3: shows the last four quarters, newest first, with Q4 when its fiscal year is reported (Apple Q4 FY2026…Q1 FY2026)`
- `F2-3: quarters end at the latest reported quarter (JPMorgan Q3 FY2026…Q4 FY2025)`
- `F2-3: labels periods FY2025 and Q2 FY2025`
- `F2-2: a Q4 flow is derived and keeps its FY and 9M inputs (Apple Q4 FY2026 revenue)`
- `F2-4: each cell is the full MetricResult from computeMetrics for that key`
- `F2-4: missing values keep their reasons (JPMorgan FY2025 gross margin missing_input:gross_profit)`
- `F2-6: a period that fails the gross-profit check carries the flag` (Apple copy with
  one gross profit edited, the way `metrics.test.ts` edits revenue)
- `F2-1: concept overrides reach every cell`
- `F2-4: no facts → no periods, never zeros`
Red commit → **I stop and wait for your OK** → green → refactor if worthwhile.

### 3. Formatting — `src/components/metric-format.ts` (+ unit tests)
Presentation only, so not under `src/lib/domain/`:
- Amounts: USD millions, thousands separators, no decimals (`391,035`); negatives with
  a minus sign (`−1,234`). A non-zero amount that would round to 0 never shows "0": it
  gets as many decimals as it needs (`$400,000` → `0.4`), with a test.
- Margins: percent, one decimal (`46.2%`). Debt-to-equity: ratio, two decimals (`1.87`).
- Reasons in words: `no_data` → "no data"; `missing_input:cost_of_revenue` → "missing
  cost of revenue" (names from a small label map: capex → "capital expenditures",
  stockholders_equity → "stockholders' equity", …, fallback: underscores → spaces);
  `zero_denominator:revenue` → "revenue is 0".
- Derived Q4: a reported metric (`formula === null`) whose input has `derived: true`.

### 4. UI
- `src/components/MetricsTable.tsx` (server component, no client JS):
  - `<caption>`: "Fiscal years" / "Quarters", plus the unit line "USD millions; margins in
    %; debt-to-equity as a ratio".
  - `<th scope="col">` per period, `<th scope="row">` per metric with its unit in the
    label ("Revenue ($M)", "Gross margin (%)", "Debt-to-equity (×)").
  - Missing: "—" plus the reason in small text (both read by screen readers, never 0).
  - Derived Q4: value plus a "derived" tag.
  - F2-6: a flagged period's column header gets "⚠ Data-quality flag" (icon
    `aria-hidden`, text visible), and a note under the table explains it: "revenue −
    cost of revenue − gross profit differs by $X M, more than 0.5% of revenue".
  - Wrapped in `<div class="overflow-x-auto">` (with a `tabIndex=0` + `aria-label` region
    so keyboard users can scroll it); the page's `<main>` gets `min-w-0`, so only the
    table scrolls on phones.
- `src/app/company/[ticker]/page.tsx`: no Suspense, `export const instant = false`;
  awaits params → `getCompanyIndex` → `getCompanyFacts(company.cik)` →
  `buildCompanyMetrics` → two tables. `main` widened to `max-w-5xl`. SEC facts failure →
  heading + CIK + a notice ("Financial data from SEC is temporarily unavailable"); no
  periods → "SEC has no XBRL financial data for this company."
- Component test `src/components/MetricsTable.test.tsx` (jsdom): caption and `scope`;
  "—" + "no data"; "derived" on Q4; flag icon + text; no "0" for a null cell.

### 5. E2E — `e2e/f2-company-page.spec.ts` (live SEC, so structural assertions)
- `F2: search "AAPL" → company page shows both tables`: captions, 5 `FY\d{4}` column
  headers, 4 `Q[1-4] FY\d{4}` headers, Revenue row cells look like `\d{1,3}(,\d{3})+`,
  the unit line is visible, a Q4 column says "derived".
- `F2-4: JPMorgan shows "—" with "no data" for gross profit` (a bank never reports it).
- `PRD §6: on a phone viewport only the table scrolls` (`documentElement.scrollWidth
  <= clientWidth`; the table container's `scrollWidth > clientWidth`).
- Without JavaScript: `/company/AAPL` shows both tables with values; `/company/aapl`
  lands on `/company/AAPL`.

## Steps (small Conventional Commits mentioning #14)
1. `docs(plan): F2 company page (#14)` — this file.
2. `feat(f2): SEC companyfacts adapter cached per company (#14)` — adapter + tests.
3. `test(f2): assemble company metrics by fiscal year and quarter (F2-3) (red)` —
   **stop for your OK**.
4. `feat(f2): assemble company metrics by fiscal year and quarter (F2-3) (green)`;
   optional `refactor(f2): …`.
5. `feat(f2): metric formatting and reasons in words (#14)` — format + tests.
6. `feat(f2): metrics tables with units, derived and flags (#14)` — component + test.
7. `fix(f2): render the company page in one response so it works without JavaScript (#14)`
   — Suspense removal + `instant = false` (kept separate: it's the bug fix).
8. `feat(f2): show key metrics on the company page (#14)` — wire data into the page.
9. `test(f2): E2E company page metrics, phone and no-JS (#14)`.
Each step: `npm test`, `npm run lint`, `npm run typecheck` green (except the red
commit); `npm run build` and `npm run test:e2e` before pushing. Then push, PR with
`Closes #14`, wait for CI.

No new dependencies, no database or CLAUDE.md change, existing tests untouched.

## Decisions (approved 2026-12-12)
1. Column order newest → oldest ("latest visible without scrolling").
2. Quarters: the latest four fiscal quarters, which may cross a fiscal year (JPMorgan:
   Q4 FY2025–Q3 FY2026).
3. 404 from companyfacts cached as "no XBRL data" for a day.
4. PRD §7 Architecture row updated in its own commit (`docs(prd): … (#14)`): pages that
   must work without JavaScript render their data in the first response, without
   Suspense, with `instant = false`.
5. Small amounts never show "0" (see Formatting).
6. The PR body mentions the no-JS company-page fix.
