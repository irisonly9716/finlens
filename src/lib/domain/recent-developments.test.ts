import { describe, expect, it } from "vitest";
import apple from "./__fixtures__/aapl-submissions.json";
import { filingsOf } from "./__fixtures__/load-filings";
import { recentEightKs, RECENT_DAYS, type EightKEvent } from "./recent-developments";
import type { CompanyFilings, SecFiling } from "./sec-filing";

// Apple's real filings (fixture, downloaded 2026-12-13) plus a few small made-up rows
// for the edges. "now" is always passed in.
const APPLE = filingsOf(apple);
const DEC_13 = new Date("2026-12-13T12:00:00Z");

function filing(over: Partial<SecFiling>): SecFiling {
  return {
    form: "8-K",
    filingDate: "2026-12-01",
    acceptanceDateTime: "2026-12-01T21:00:00.000Z",
    accessionNumber: "0000000001-26-000001",
    items: "8.01",
    primaryDocument: "doc.htm",
    ...over,
  };
}

function company(filings: SecFiling[], cik = "0000000001"): CompanyFilings {
  return { cik, filings };
}

const dates = (events: EightKEvent[]): string[] => events.map((e) => `${e.form} ${e.filingDate}`);

describe("recentEightKs", () => {
  it("F5-6: lists the 8-Ks of the last 90 days, newest first (Apple, Dec 13, 2026)", () => {
    expect(RECENT_DAYS).toBe(90);
    // The 10-K of Nov 3 and the Form 4s in between are not 8-Ks; Sep 1 is 103 days back.
    expect(dates(recentEightKs(APPLE, DEC_13))).toEqual(["8-K 2026-11-09", "8-K 2026-11-02"]);
  });

  it("F5-6: takes categories and severity from the F5-6 categorizer, and splits the items", () => {
    const [other, earnings] = recentEightKs(APPLE, DEC_13);
    expect(earnings).toMatchObject({
      items: ["2.02", "9.01"],
      categories: ["earnings"],
      severity: "normal",
      amendment: false,
      acceptanceDateTime: "2026-11-02T21:30:23.000Z",
      accessionNumber: "0000320193-26-000024",
    });
    expect(other).toMatchObject({ items: ["8.01", "9.01"], categories: ["other"], severity: "normal" });
  });

  it("F5-6: links each 8-K to its filing index under the company's CIK, not a filing agent's", () => {
    const [byAgent, byApple] = recentEightKs(APPLE, DEC_13);
    expect(byAgent.filingUrl).toBe(
      "https://www.sec.gov/Archives/edgar/data/320193/000114036126042798/0001140361-26-042798-index.htm",
    );
    expect(byApple.filingUrl).toBe(
      "https://www.sec.gov/Archives/edgar/data/320193/000032019326000024/0000320193-26-000024-index.htm",
    );
  });

  it("F5-6: includes an 8-K/A, marked as an amendment (a longer window)", () => {
    const events = recentEightKs(APPLE, DEC_13, 120);
    expect(dates(events)).toEqual(["8-K 2026-11-09", "8-K 2026-11-02", "8-K/A 2026-09-01"]);
    expect(events[2]).toMatchObject({
      amendment: true,
      items: ["5.02"],
      categories: ["leadership_change"],
    });
  });

  it("F5-4: the window is inclusive: filed exactly 90 days ago is in, 91 days ago is out", () => {
    const events = recentEightKs(
      company([
        filing({ filingDate: "2026-09-14", accessionNumber: "0000000001-26-000002" }),
        filing({ filingDate: "2026-09-13", accessionNumber: "0000000001-26-000003" }),
      ]),
      DEC_13,
    );
    expect(events.map((e) => e.filingDate)).toEqual(["2026-09-14"]);
  });

  it("F5-4: filed today is in; a filing dated after now is not", () => {
    const events = recentEightKs(APPLE, new Date("2026-11-02T23:00:00Z"));
    expect(dates(events)).toEqual(["8-K 2026-11-02", "8-K/A 2026-09-01"]);
  });

  it("F5-4: no 8-K in range → no events", () => {
    expect(recentEightKs(APPLE, new Date("2027-06-01T12:00:00Z"))).toEqual([]);
    expect(recentEightKs(company([]), DEC_13)).toEqual([]);
  });

  it("F5-6: same filing date → the later acceptance first (JPMorgan, Oct 13, 2026)", () => {
    // Real rows from JPMorgan's submissions (CIK 0000019617), listed earliest first here.
    const jpm = company(
      [
        filing({
          filingDate: "2026-10-13",
          acceptanceDateTime: "2026-10-13T10:30:38.000Z",
          accessionNumber: "0001628280-26-065582",
          items: "2.02,9.01",
        }),
        filing({
          filingDate: "2026-10-13",
          acceptanceDateTime: "2026-10-13T13:38:53.000Z",
          accessionNumber: "0001628280-26-065616",
          items: "7.01,9.01",
        }),
      ],
      "0000019617",
    );
    const events = recentEightKs(jpm, new Date("2026-10-20T12:00:00Z"));
    expect(events.map((e) => e.categories)).toEqual([["other"], ["earnings"]]);
  });

  it("F5-6: an 8-K with no items is other; a high-severity item makes it high", () => {
    const events = recentEightKs(
      company([
        filing({ items: "", accessionNumber: "0000000001-26-000004" }),
        filing({
          items: "4.02, 9.01",
          acceptanceDateTime: "2026-12-01T22:00:00.000Z",
          accessionNumber: "0000000001-26-000005",
        }),
      ]),
      DEC_13,
    );
    expect(events.map((e) => [e.items, e.categories, e.severity])).toEqual([
      [["4.02", "9.01"], ["auditor_change_or_non_reliance"], "high"],
      [[], ["other"], "normal"],
    ]);
  });

  it("F5-6: other forms are never events, even with items", () => {
    const events = recentEightKs(
      company([
        filing({ form: "10-Q", items: "" }),
        filing({ form: "6-K", items: "2.02" }),
        filing({ form: "8-K12B", items: "2.02" }),
      ]),
      DEC_13,
    );
    expect(events).toEqual([]);
  });
});
