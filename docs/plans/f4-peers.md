# #20 F4 — Rank margins against industry peers: plan

**Decided 2026-12-13 (Gigi):** Sprint 2 ships only the F4 domain functions
(`src/lib/domain/peers.ts`, a PR that is "Part of #20"). The SIC index script, the frames
adapter, caching, the UI and the E2E test go to the backlog with this plan. Decisions:
- **Margins only:** gross, operating and net. Debt-to-equity is cut.
- **Percentile** = (r − 1)/(n − 1) × 100, with ties sharing the average rank and n
  counting the company.
- **The comparable-year rule** (§2) stays an open question for the backlog work.
- The domain tests use small hand-made rows. Real frames excerpts come with the adapter.

Status: **domain only in Sprint 2**; the rest is backlog. Drafted on main at b04988e. No SEC endpoint was called: this worktree
has no User-Agent. Sources: issue #20; PRD §5 F4, §7.1; `src/lib/domain`, `src/lib/sources`;
the SEC pages [EDGAR APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces),
[SIC code list](https://www.sec.gov/search-filings/standard-industrial-classification-sic-code-list),
[Accessing EDGAR data](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data),
[Company search](https://www.sec.gov/edgar/searchedgar/companysearch) and
[Financial Statement Data Sets](https://www.sec.gov/data-research/sec-markets-data/financial-statement-data-sets)
(read 2026-12-13); Next docs `use-cache.md` and `use-cache-remote.md`.

**Recommendation: cut F4 from Sprint 2** and move #20 to the backlog with this plan.
Reasons 1–3 show there's no correct version we can ship tonight. Option B below is the
smallest correct scope, at about a day of work plus a script the user runs once.

## 1. Peer list: SEC has no documented "all companies with SIC 3571" endpoint
- The EDGAR APIs page documents submissions, companyconcept, companyfacts, frames and the
  nightly bulk zips. None of them lists companies by SIC. Frames data points carry CIK and
  name only, and the SIC code list page is plain text, with no links to company lists.
- The Company search form has an SIC field, and it submits to the legacy
  `www.sec.gov/cgi-bin/browse-edgar?action=getcompany&SIC=3571…` (URL from memory, **to
  verify**). That is an HTML page, not an API: its paging and Atom output are documented
  only for `action=getcurrent`, and it lists every company ever filed under the code,
  including defunct ones. The 2-digit fallback would need one listing per 4-digit code in
  the group (dozens for groups 35 or 73). Accessing EDGAR data says SEC "does not allow
  botnets or automated tools to crawl the site". **Rejected.**
- **Option B:** a committed `src/data/sic-index.json` (`{cik: sic}` for companies that
  filed a 10-K, 10-K/A or 10-KT in the last 4 quarters). `scripts/build-sic-index.mjs`
  builds it from the `sub` table of the quarterly Financial Statement Data Sets. The page
  says they "contain … a company's Standard Industrial Classification", and the zips are
  58–122 MB each. The field names are in the PDF readme (**to verify** when the script
  runs). The script needs the User-Agent, so **the user runs it** (it reads `.env.local`
  with `@next/env`) and refreshes it each quarter. At runtime the company's SIC, the
  4-digit peers and the 2-digit fallback then cost **0 requests**.

## 2. Peer values: XBRL frames (not companyfacts per peer)
- `data.sec.gov/api/xbrl/frames/us-gaap/{concept}/USD/CY{year}.json` returns one value
  per filer, "last filed" (the latest filing wins, as in F2-5). Annual means "365 days +/-
  30 days". Fetching companyfacts for each peer would cost N requests of several MB each.
- **Calendar vs fiscal:** read the company's own `frame` field from companyfacts for its
  latest FY. Don't compute it. The AAPL fixture checks: FY2025 (to 2025-09-27) is in
  `CY2025` and FY2026 in `CY2026`; JPM FY2025 is in `CY2025`. How a June or January
  year-end is assigned is not documented, which reading the field avoids.
- **Problem:** AAPL's latest FY2026 is `CY2026`, which December-year-end peers won't
  report until Feb–Mar 2027. Proposed rule: use the latest FY whose frame has a revenue
  value for at least half the peer set, and label it (e.g. "FY2025, the latest year most
  peers have reported"). **Open question:** this bends "latest fiscal year" in F4-2.
- **F2-1 fallbacks across frames:** for each peer, revenue is the first concept in
  `CONCEPT_LISTS.revenue` with a value in its frame (the same rule as F2-1). There are no
  overrides for peers (F7 isn't built). The company's own value comes from its F2 metrics
  (what the page shows, with F3 sources).
- **Scope cut (needs OK):** margins only (gross, operating, net), as the issue title
  says. Debt-to-equity needs 6 more instant frames, aligned to a quarter end
  (`CY2025Q3I`), and the total-debt formula across concepts.

## 3. Request budget and caching (Option B)
- One calendar year needs 7 frames: 4 revenue concepts plus GrossProfit,
  OperatingIncomeLoss and NetIncomeLoss. They're shared by every company. The half-the-peers
  rule can add the year before: **worst case 14 frames** + the existing 2 (ticker file,
  companyfacts) = **16 requests on a cold page**. The page has no Suspense, so it blocks
  on them. Add a small limiter in `sec.ts` (≤ 5 concurrent), because 14 parallel requests
  could exceed 10/s.
- **Caching:** on serverless, `use cache` runtime entries "typically don't persist across
  requests" (`use-cache.md`). As it stands, every cold instance pays all 14 again. Use
  `'use cache: remote'` + `cacheLife("days")`, caching only a `{cik: val}` map filtered to
  the SIC index (~100 KB). **To verify:** that Vercel provides a remote handler, and the
  frame sizes (likely 0.5–2 MB each; the `fetch` cache's 2 MB limit rules it out if
  they're bigger). Check both in the CI E2E run and in Vercel logs.

## 4. Domain functions (TDD; red commit, then green)
- `selectPeers(index, cik)` **F4-1**: the 4-digit SIC group minus the company. With
  fewer than 5 peers, use the 2-digit group (4 peers fall back, 5 don't). Returns
  `{level, sic, peers, count}`, or `null` + `no_sic`.
- `peerMarginValues(frames, peers)` **F4-3**: the revenue fallback order, and a ratio is
  `null` on `missing_input:*` or `zero_denominator:revenue`. A peer missing GrossProfit
  is excluded from gross margin only, and still counts for the other margins.
- `percentileRank(company, peerValues)` **F4-2**: ascending average ranks;
  `percentile = (r − 1)/(n − 1) × 100`, where n includes the company. Example: values
  [0.1, 0.3, 0.3] with the company at 0.3 give r = 2.5, so the percentile is 75. Lowest is
  0, highest 100. With no peer values it's `null` + `no_peer_values`; when the company has
  no value, the company's own reason. (Formula decided 2026-12-13.)
- Fixtures: real frames excerpts (~8 rows: AAPL plus SIC 3571 peers, one missing
  GrossProfit) in `__fixtures__/`, captured with the User-Agent (by the user or in CI).
  Percentile tests use plain numbers.

## 5. UI
`src/components/PeerPercentiles.tsx`, an async server component, plus one line in
`page.tsx` after `<KeyMetrics>`: `<PeerPercentiles cik={company.cik} />`. It reuses the
cached `getCompanyFacts`. No Suspense: the page is already `instant = false`. The table is
captioned "Industry peers — FY2025", with "Compared with 14 companies with SIC 3571" (or
"SIC group 35: fewer than 5 with SIC 3571") above it. It has one row per margin, with
columns for the value, the percentile ("75th percentile") and how many peers have a value
("12 of 14"). A missing value shows "—" with its reason. A footnote gives the formula and
links to the frames used. On an error the component shows its own `role="status"`
notice, and the F2 tables still render.

## 6. E2E: `e2e/f4-peers.spec.ts` (live in CI, which has the User-Agent)
With JavaScript disabled:
- AAPL: the peers table, `/SIC 3571/` and a peer count, three margin rows, each
  percentile matching `/^\d{1,3}(st|nd|rd|th) percentile$|^—/`, and n ≤ N.
- JPM: the gross margin row is "—" (banks report no GrossProfit), while net margin has a
  percentile.

This run also checks the "to verify" items (frame shape through Zod, sizes, timing).
