# F3 Source drill-down — implementation plan (#15)

## Context
F3 (PRD §5): every reported number shows its form, fiscal period, filing date, us-gaap
concept, accession number and sec.gov link (F3-1); every derived number shows its
formula and links to each input's source (F3-2). The issue adds keyboard use with
visible focus and an E2E that checks the sec.gov link.

All the data is already in each company-page cell (#14):
- `MetricResult` — `value | null + reason`, `formula` (null for reported metrics),
  `inputs: Record<name, MetricInput>`.
- `MetricInput = ResolvedValue | DerivedQ4`.
  - `ResolvedValue` — `concept`, `viaOverride`, `period` (the fact's own fiscal
    period), `source: PeriodValue` → `fact` (`form`, `accn`, `filed`, `start`, `end`,
    `val`) and `history`.
  - `DerivedQ4` — `derived: true`, `formula: "FY − 9M YTD"`, `inputs: { fy, ytd9m }`
    (both `ResolvedValue`).
- Derived metrics' formulas: `gross_profit / revenue` (and operating, net margin),
  `operating_cash_flow − capex`, `long_term_debt [+ commercial_paper]` or
  `long_term_debt_current + long_term_debt_noncurrent [+ commercial_paper]`,
  `total_debt / stockholders_equity`. Debt-to-equity's `inputs` are total debt's
  components plus equity; `total_debt` itself is a metric, not a `MetricInput`.

No existing F2 domain module changes. New pure code goes in a new module.

## Decisions

### 1. Filing link — agree: the filing index page
`https://www.sec.gov/Archives/edgar/data/{CIK, no leading zeros}/{accession, no dashes}/{accession}-index.htm`
It needs only the accession from companyfacts: no submissions request, and no gap for
filings older than the submissions API's "recent" list (about the last 1,000 filings,
which a big filer like JPM passes quickly). The index page also lists every document of
the filing, the XBRL ones included.

One thing the plan has to handle: **the CIK must be the company's, not the accession
prefix.** Most fixture accessions start with the company's own CIK, but some start
with a filing agent's: `0001628280` (Workiva) and `0001193125` (Donnelley). EDGAR files each filing
under every entity on it, so `/data/320193/…` works for an agent-filed Apple 10-K. The
URL builder takes the company CIK as an argument, and a test pins this.

PRD commit: §7.1 "Filing link" → the index-page URL, with that reason.

### 2. Drill-down UI — agree: a server-rendered source page, not a panel
- Route `src/app/company/[ticker]/[period]/[metric]/page.tsx`, e.g.
  `/company/AAPL/FY2026Q4/revenue`. The period segment is the existing period key
  (`FY2026`, `FY2026Q4`), the metric segment the canonical metric id (`gross_margin`).
  Both are URL-safe as is.
- Same loading pattern as the company page: no `<Suspense>`, no `loading.tsx`,
  `export const instant = false`, so it works without JavaScript and redirects are real
  307s. Ticker resolution reuses the company page's logic: non-canonical ticker → 307 to
  the canonical source URL; unknown ticker → the F1-3 search empty state, as on the
  company page.
- Bad period (not `FY\d{4}` or `FY\d{4}Q[1-4]`), bad metric (not one of the twelve), or
  a period with no data at all (every metric null, e.g. `FY1990`) → `notFound()` with a
  `not-found.tsx`. That component gets no props ("not-found.js components do not accept
  any props"), so it shows one general message — "This source page doesn't exist: the
  period or metric isn't valid, or there is no data for it." — and a link to the home
  search. Per
  `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/not-found.md`,
  `notFound()` answers 404 when it runs before streaming starts. Without Suspense that
  should hold (as `redirect` gave a real 307 in #14); I'll check with curl and say so if
  it's 200 + `noindex` instead.
- Any period that has data is accepted, not just the nine the company page shows today,
  so a link still works after a new filing pushes FY2022 off the page.
- The source page has a "← Back to Apple Inc. (AAPL)" link to the company page.
- PRD §6 says "source drill-down panel"; the PRD commit also changes it to "source
  drill-down page" (a panel needs JavaScript, or a full page load anyway).

**Company page links.** In `MetricsTable`, every non-missing value becomes a link to its
source page. The link wraps only the digits; "derived" stays outside the link, in the
same cell. An `aria-label` gives the link's accessible name: `Revenue, FY2026: 478,834
$M, view source`. It contains all of the link's visible text (WCAG 2.5.3, label in
name), and the cell's `textContent` stays the same, so existing table tests are
unchanged. The links get a visible `focus-visible`
outline and an underline. Missing cells stay "—" + reason, with no link.

### 3. What the source page shows — agree, with two additions
Header: company, metric name, period label, the value in its unit (or "—" + reason).

- **Reported metric** (formula null): one source block —
  form type · fiscal period label of the fact plus dates (`FY2024`, `2023-10-01 to
  2024-09-28`; a balance-sheet value is "as of 2024-09-28") · filing date · us-gaap
  concept · accession number · "Open filing on sec.gov" link · "via admin override"
  when `viaOverride`.
- **Derived metric**: the formula in words ("Gross profit ÷ Revenue",
  "Operating cash flow − Capital expenditures"), then one source block per input, in
  formula order, each with the input's name and value.
- **Derived Q4 input** (a reported metric at Q4, or an input of a Q4 margin): "Q4 =
  FY − 9M YTD" with the input value, then two nested source blocks: the FY fact and the
  9M YTD fact (period labels `FY2026` and `9M FY2026`).
- **Missing value**: "—" with the reason; no source link for the missing value.

Additions (tell me if you'd rather drop them):
1. **Missing metric still shows its formula and the inputs that were found**, with the
   missing one marked "— missing". Example: JPMorgan's gross margin shows "Gross profit ÷
   Revenue", "Gross profit — no data", and Revenue's source. This explains *why* it is
   missing and costs nothing (the inputs are already in `MetricResult`). There's still
   no source link for the missing value itself.
2. **Debt-to-equity shows the total-debt step**: "Total debt ÷ Stockholders' equity",
   where Total debt expands to "Long-term debt + Commercial paper" with its component
   sources. Otherwise F3-2's "links to each input's source" has a gap: `total_debt` has
   no source of its own. The trail model takes the period's whole metric record, so it
   can expand any formula operand that is itself a computed metric.

### 4. Pure code and TDD — agree
New module `src/lib/domain/source-trail.ts`, strict TDD (red → stop for your OK →
green → refactor):
- `filingIndexUrl(cik: string, accession: string): string` — strips CIK zeros and
  accession dashes.
- `CANONICAL_METRICS` — runtime list of the twelve ids (`satisfies readonly
  CanonicalMetric[]`), for route validation.
- `parseSourceParams(period: string, metric: string)` →
  `{ key, label, metric } | { error: "bad_period" | "bad_metric" }`.
- `sourcePagePath(ticker, key, metric): string` — `/company/AAPL/FY2026Q4/revenue`
  (encodes the ticker).
- `periodLabel(period: FiscalPeriod): string` — `FY2026`, `Q2 FY2026`, `9M FY2026`,
  `6M FY2026`.
- `buildSourceTrail(facts, cik, key, metric, overrides = {})` → `{ kind: "no_data" }` when
  every metric of that period is null, else a `SourceTrail`:
  ```ts
  interface SourceFact {            // one XBRL fact (F3-1)
    concept: string; viaOverride: boolean; value: number;
    form: string; filed: string; accession: string; filingUrl: string;
    periodLabel: string; start: string | null; end: string;
  }
  type InputSource =
    | { kind: "reported"; name: string; value: number; fact: SourceFact }
    | { kind: "derived_q4"; name: string; value: number; formula: "FY − 9M YTD";
        fy: SourceFact; ytd9m: SourceFact }
    | { kind: "computed"; name: CanonicalMetric; value: number | null;
        formula: string | null; inputs: InputSource[] }   // total_debt inside D/E
    | { kind: "missing"; name: string };
  interface SourceTrail {
    metric: CanonicalMetric; key: string; label: string;
    value: number | null; reason: MetricReason | null;
    formula: string | null;       // as in MetricResult, e.g. "gross_profit / revenue"
    sources: InputSource[];       // formula operand order; one entry for a reported metric
  }
  ```
  It chains `buildFiscalCalendar` → `latestByPeriod` → `computeMetrics` (unchanged) and
  maps the result. Names stay ids (`gross_profit`); turning them into words is
  presentation (`metric-format.ts`, unit-tested, not domain).

Red tests in `src/lib/domain/source-trail.test.ts` (Apple + JPMorgan fixtures; exact
accessions and dates are read from the fixtures when the tests are written):
- `F3-1: the filing link is the sec.gov index page, with the company's CIK without zeros and the accession without dashes`
- `F3-1: the filing link uses the company's CIK when a filing agent's accession prefix differs (Workiva 0001628280)`
- `F3-1: a reported metric lists form, fiscal period with dates, filing date, concept and accession (Apple FY2024 revenue)`
- `F3-1: a comparative value keeps its own fiscal period and its latest filing (Apple FY2024 revenue from the FY2026 10-K)`
- `F3-1: a balance-sheet value has an end date and no start (Apple FY2026 cash)`
- `F3-1: an admin override is marked (overrides passed through)`
- `F3-2: a margin lists its formula and one source per input, in formula order (Apple FY2026 gross margin)`
- `F3-2: a derived Q4 lists FY − 9M YTD with both facts (Apple Q4 FY2026 revenue)`
- `F3-2: a Q4 margin's inputs are derived Q4s (Apple Q4 FY2026 gross margin)`
- `F3-2: debt-to-equity expands total debt into its components (Apple FY2026)`
- `F3-2: free cash flow lists operating cash flow and capex`
- `F2-4: a missing metric keeps its reason and lists found and missing inputs (JPMorgan FY2025 gross margin)`
- `F3-1: a period with no data at all is no_data (Apple FY1990)`
- `F3-1: parses period and metric params; rejects bad ones (FY26, FY2026Q5, Revenue, gross-margin)`
- `F3-1: builds the source page path (BRK-B, FY2026Q4, revenue)`
- `F3-1: CANONICAL_METRICS matches the keys computeMetrics returns`

### 5. E2E — `e2e/f3-source-drill-down.spec.ts`
- `F3: every non-missing value on the company page is a drill-down link` (AAPL, JPM):
  per table, the cells with a link = the cells without "—".
- `F3-1: a reported value opens its source` — click Apple's latest FY revenue (by the
  link's accessible name); check form `10-K`, the period label, a filing date, concept,
  accession, and that the link matches
  `^https://www\.sec\.gov/Archives/edgar/data/320193/\d{18}/\d{10}-\d{2}-\d{6}-index\.htm$`;
  "Back to" returns to the company page.
- `F3-2: a margin shows its formula and both input sources` (Apple gross margin).
- `F3-2: Apple's derived Q4 revenue shows FY − 9M YTD and both facts`.
- `F3: keyboard` — Tab to a value link, visible focus (non-empty outline), Enter opens it.
- `F3: not found` — `/company/AAPL/FY1990/revenue` and `/company/AAPL/FY2026/foo` show
  the not-found state.
- Without JavaScript: open a source page directly, and follow a link from the company
  page.

**The PRD §4 F3 metric** ("100% of numbers with a working source link or formula;
Playwright opens the drill-down for every metric of 3 companies"; it's in §4 Goals and
success metrics, not §3). Checking every number is cheap: the company's facts are
cached per CIK, so after three companyfacts requests, each source page is a local
render with no SEC request. 3 companies × 9 periods × 12 metrics is at most 324 pages.
Clicking each would be slow, so the test collects every value link's `href` from the
company page and requests it with Playwright's `request` (`APIRequestContext`, no
browser render). Each must answer 200 and contain either a sec.gov index link in the
expected format, or a formula with at least one source link. Estimate: under a minute
locally (to be confirmed). Companies: AAPL, JPM and MSFT (fiscal year ends in June, a
third calendar shape).

"Working" link: the test checks every sec.gov link's **format**, and opens **one**
real filing index per company on sec.gov (3 requests with `SEC_USER_AGENT`, ≥ 200 ms
apart), not 300 links. The Playwright test process doesn't load the local env file
(only `next dev` does); CI sets `SEC_USER_AGENT` on the e2e step. So these 3 live
requests run only when `process.env.SEC_USER_AGENT` is set, and are otherwise skipped
with a clear reason ("SEC_USER_AGENT not set: live sec.gov check skipped"). Checking every link live would put many requests on sec.gov in
every CI run for little gain, since all the URLs come from one tested builder. Proposed
wording for the metric's "How we measure it": *"Playwright E2E requests the source page
of every number shown for 3 companies (AAPL, JPM, MSFT) and checks its sec.gov link
format or formula; one filing link per company is opened on sec.gov."* This goes in the
same PRD commit, if you agree.

### 6. Out of scope
Restatement history (`history` stays in the data; not shown), overrides UI (#24), peers
(F4), the AI brief.

## Steps (small Conventional Commits mentioning #15)
1. `docs(plan): F3 source drill-down (#15)` — this file.
2. `docs(prd): link filings to their sec.gov index page; drill-down is a page (#15)` —
   §7.1 filing link, §6 "panel" → "page", §4 F3 measurement wording.
3. `test(f3): source trail for reported and derived metrics (F3-1, F3-2) (red)` — tests +
   stub that throws. **Stop for your OK.**
4. `feat(f3): source trail for reported and derived metrics (F3-1, F3-2) (green)`;
   optional `refactor(f3): …`.
5. `feat(f3): formulas and input names in words (#15)` — `metric-format.ts` additions +
   tests (`gross_profit / revenue` → "Gross profit ÷ Revenue").
6. `feat(f3): source page for one metric and period (#15)` — route, `not-found.tsx`,
   `SourceTrail` component + jsdom test (fields, nested Q4 sources, missing input, no
   link for a missing value).
7. `feat(f3): link every shown value to its source page (#15)` — `MetricsTable` links
   with accessible names and focus style; extend the table's jsdom test (new tests only;
   existing ones untouched, unless adding the link changes a `textContent` they assert —
   then I stop and ask).
8. `test(f3): E2E drill-down, every number for 3 companies, keyboard and no-JS (#15)`.

Each step: `npm test`, `npm run lint`, `npm run typecheck` green (except the red
commit); `npm run build` and `npm run test:e2e` before pushing. Then push, PR with
`Closes #15`, wait for CI.

No new dependencies, no database or CLAUDE.md change.

## Decisions (approved 2026-12-12)
1. Both §3 additions kept: missing metrics show their formula and found inputs; D/E
   expands total debt into its components.
2. §4 F3 metric wording as proposed, with AAPL, JPM and MSFT.
3. Link names via `aria-label`; the link wraps only the digits, "derived" stays outside.
4. `not-found.tsx` shows one general message with a link to the home search; 404
   status checked with curl.
5. Live sec.gov checks run only when `SEC_USER_AGENT` is set in the test process.
