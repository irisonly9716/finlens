import { describe, expect, it } from "vitest";
import appleFactsJson from "./__fixtures__/aapl-companyfacts.json";
import appleSubmissions from "./__fixtures__/aapl-submissions.json";
import jpmFactsJson from "./__fixtures__/jpm-companyfacts.json";
import { allFacts } from "./__fixtures__/load-facts";
import { filingsOf } from "./__fixtures__/load-filings";
import { buildCompanyMetrics } from "./company-metrics";
import type { SecFiling } from "./sec-filing";
import {
  latestMargins,
  MARGIN_MOVE_LIMIT,
  newBaseline,
  watchlistFlags,
  type MarginSnapshot,
  type WatchlistCurrent,
  type WatchlistFlag,
} from "./watchlist-flags";

// Apple's real filings (submissions fixture, downloaded 2026-12-13) and real
// companyfacts (Apple, JPMorgan; downloaded 2026-11-23). Margin snapshots and a few
// filing rows are made up for the edges.
const APPLE = filingsOf(appleSubmissions);

function current(over: Partial<WatchlistCurrent> = {}): WatchlistCurrent {
  return { cik: APPLE.cik, filings: APPLE.filings, margins: null, ...over };
}

function margins(over: Partial<MarginSnapshot> = {}): MarginSnapshot {
  return { period: "Q3 FY2026", gross_margin: 0.46, operating_margin: 0.3, net_margin: 0.25, ...over };
}

function filing(over: Partial<SecFiling>): SecFiling {
  return {
    form: "8-K",
    filingDate: "2026-12-11",
    acceptanceDateTime: "2026-12-11T21:00:00.000Z",
    accessionNumber: "0000320193-26-000099",
    items: "8.01",
    primaryDocument: "doc.htm",
    ...over,
  };
}

const filingFlags = (flags: WatchlistFlag[]): string[] =>
  flags.flatMap((f) => (f.kind === "new_filing" ? [`${f.form} ${f.filingDate}`] : []));

const marginFlags = (flags: WatchlistFlag[]): [string, number][] =>
  flags.flatMap((f) => (f.kind === "margin_move" ? [[f.metric, Number(f.change.toFixed(6))]] : []));

describe("watchlistFlags: new filings", () => {
  it("F6-2: flags 10-K, 10-Q and 8-K filings accepted after seen_at, newest first (Apple)", () => {
    const flags = watchlistFlags({ seenAt: "2026-10-01T00:00:00Z", seenMargins: null }, current());
    // Form 4s, 144s and other forms in between never flag.
    expect(filingFlags(flags)).toEqual(["8-K 2026-11-09", "10-K 2026-11-03", "8-K 2026-11-02"]);
    expect(flags[1]).toEqual({
      kind: "new_filing",
      form: "10-K",
      amendment: false,
      filingDate: "2026-11-03",
      acceptanceDateTime: "2026-11-03T13:05:15.000Z",
      accessionNumber: "0000320193-26-000026",
      filingUrl:
        "https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.htm",
    });
  });

  it("F6-2: a filing accepted at or before seen_at doesn't flag (Postgres timestamp format)", () => {
    // PostgREST returns timestamptz as e.g. "2026-11-03T13:05:15+00:00".
    const atTenK = watchlistFlags({ seenAt: "2026-11-03T13:05:15+00:00", seenMargins: null }, current());
    expect(filingFlags(atTenK)).toEqual(["8-K 2026-11-09"]);
    const justBefore = watchlistFlags(
      { seenAt: "2026-11-03T13:05:14.999999+00:00", seenMargins: null },
      current(),
    );
    expect(filingFlags(justBefore)).toEqual(["8-K 2026-11-09", "10-K 2026-11-03"]);
  });

  it("F6-2: amendments and 10-KT count and are marked as amendments; other forms don't", () => {
    const flags = watchlistFlags(
      { seenAt: "2026-08-15T00:00:00Z", seenMargins: null },
      current({
        filings: [
          filing({
            form: "10-K/A",
            acceptanceDateTime: "2026-12-11T21:00:05.000Z",
            accessionNumber: "0000320193-26-000101",
          }),
          filing({
            form: "10-Q/A",
            acceptanceDateTime: "2026-12-11T21:00:04.000Z",
            accessionNumber: "0000320193-26-000102",
          }),
          filing({
            form: "10-KT",
            acceptanceDateTime: "2026-12-11T21:00:03.000Z",
            accessionNumber: "0000320193-26-000103",
          }),
          filing({
            form: "DEF 14A",
            acceptanceDateTime: "2026-12-11T21:00:02.000Z",
            accessionNumber: "0000320193-26-000104",
          }),
          filing({
            form: "S-8",
            acceptanceDateTime: "2026-12-11T21:00:01.000Z",
            accessionNumber: "0000320193-26-000105",
          }),
          ...APPLE.filings,
        ],
      }),
    );
    expect(filingFlags(flags)).toEqual([
      "10-K/A 2026-12-11",
      "10-Q/A 2026-12-11",
      "10-KT 2026-12-11",
      "8-K 2026-11-09",
      "10-K 2026-11-03",
      "8-K 2026-11-02",
      "8-K/A 2026-09-01",
    ]);
    const amendments = flags.flatMap((f) => (f.kind === "new_filing" && f.amendment ? [f.form] : []));
    expect(amendments).toEqual(["10-K/A", "10-Q/A", "8-K/A"]);
  });

  it("F6-2: nothing new since seen_at → no flags", () => {
    expect(watchlistFlags({ seenAt: "2026-12-13T00:00:00Z", seenMargins: null }, current())).toEqual([]);
  });

  it("F6-2: an unreadable seen_at flags no filings", () => {
    expect(watchlistFlags({ seenAt: "yesterday", seenMargins: null }, current())).toEqual([]);
  });
});

describe("watchlistFlags: margin moves", () => {
  const SEEN = "2026-12-13T00:00:00Z"; // after every fixture filing

  it("F6-2: flags a margin that moved more than 3 percentage points, either way", () => {
    expect(MARGIN_MOVE_LIMIT).toBe(0.03);
    const flags = watchlistFlags(
      { seenAt: SEEN, seenMargins: margins() },
      current({
        margins: margins({
          period: "Q4 FY2026",
          gross_margin: 0.47,
          operating_margin: 0.26,
          net_margin: 0.291,
        }),
      }),
    );
    expect(marginFlags(flags)).toEqual([
      ["operating_margin", -0.04],
      ["net_margin", 0.041],
    ]);
    expect(flags[1]).toMatchObject({
      kind: "margin_move",
      metric: "net_margin",
      from: 0.25,
      to: 0.291,
      fromPeriod: "Q3 FY2026",
      toPeriod: "Q4 FY2026",
    });
  });

  it("F6-2: exactly 3 percentage points doesn't flag, either way", () => {
    // 0.33 − 0.30 is 0.030000000000000027 in floating point.
    const flags = watchlistFlags(
      {
        seenAt: SEEN,
        seenMargins: margins({ gross_margin: 0.3, operating_margin: 0.33, net_margin: 0.25 }),
      },
      current({ margins: margins({ gross_margin: 0.33, operating_margin: 0.3, net_margin: 0.2801 }) }),
    );
    expect(marginFlags(flags)).toEqual([["net_margin", 0.0301]]);
  });

  it("F6-2: a missing margin on either side doesn't flag", () => {
    const seen = margins({ gross_margin: null });
    const now = margins({ gross_margin: 0.9, operating_margin: null, net_margin: 0.9 });
    expect(
      marginFlags(watchlistFlags({ seenAt: SEEN, seenMargins: seen }, current({ margins: now }))),
    ).toEqual([["net_margin", 0.65]]);
    expect(watchlistFlags({ seenAt: SEEN, seenMargins: null }, current({ margins: now }))).toEqual([]);
    expect(watchlistFlags({ seenAt: SEEN, seenMargins: seen }, current({ margins: null }))).toEqual([]);
  });

  it("F6-2: new filings come before margin moves", () => {
    const flags = watchlistFlags(
      { seenAt: "2026-11-05T00:00:00Z", seenMargins: margins() },
      current({ margins: margins({ net_margin: 0.2 }) }),
    );
    expect(flags.map((f) => f.kind)).toEqual(["new_filing", "margin_move"]);
  });
});

describe("latestMargins", () => {
  it("F6-2: takes the latest fiscal quarter's gross, operating and net margin (Apple)", () => {
    const metrics = buildCompanyMetrics(allFacts(appleFactsJson));
    const latest = metrics.quarters[0];
    expect(latest.label).toBe("Q4 FY2026");
    expect(latestMargins(metrics)).toEqual({
      period: "Q4 FY2026",
      gross_margin: latest.metrics.gross_margin.value,
      operating_margin: latest.metrics.operating_margin.value,
      net_margin: latest.metrics.net_margin.value,
    });
    expect(latestMargins(metrics)?.gross_margin).toBeGreaterThan(0.4);
  });

  it("F6-2: a margin the company doesn't report is null (JPMorgan gross margin)", () => {
    const snapshot = latestMargins(buildCompanyMetrics(allFacts(jpmFactsJson)));
    expect(snapshot?.period).toBe("Q3 FY2026");
    expect(snapshot?.gross_margin).toBeNull();
    expect(snapshot?.net_margin).toBeNull();
  });

  it("F6-2: no quarters → no snapshot", () => {
    expect(latestMargins(buildCompanyMetrics([]))).toBeNull();
  });
});

describe("newBaseline", () => {
  const NOW = new Date("2026-12-13T23:30:00Z");

  it("F6-2: seen_at is the newest counted filing's acceptance time, not a later Form 4", () => {
    const snapshot = margins({ period: "Q4 FY2026" });
    expect(newBaseline(current({ margins: snapshot }), NOW)).toEqual({
      seenAt: "2026-11-09T21:30:40.000Z",
      seenMargins: snapshot,
    });
  });

  it("F6-2: right after marking as seen, nothing flags", () => {
    const now = current({ margins: margins() });
    expect(watchlistFlags(newBaseline(now, NOW), now)).toEqual([]);
  });

  it("F6-2: with no counted filing, seen_at is now", () => {
    const now = current({ filings: [filing({ form: "4" })] });
    expect(newBaseline(now, NOW)).toEqual({ seenAt: "2026-12-13T23:30:00.000Z", seenMargins: null });
  });
});
