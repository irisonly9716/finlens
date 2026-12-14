import { describe, expect, it } from "vitest";
import fixture from "./__fixtures__/company-tickers.json";
import { buildCompanyIndex, searchCompanies, type TickerRow } from "./company-search";
import { normalizeTickerSegment, searchDestination } from "./ticker-path";

// 15-row excerpt of https://www.sec.gov/files/company_tickers.json (see company-search.test.ts).
const fixtureRows: TickerRow[] = Object.values(fixture).map((r) => ({
  cik: r.cik_str,
  ticker: r.ticker,
  name: r.title,
}));
const index = buildCompanyIndex(fixtureRows);

function destination(query: string): string {
  return searchDestination(searchCompanies(index, query), query);
}

describe("F1-1 ticker segment normalizer (proxy, #33)", () => {
  it("F1-1: uppercases a lowercase or mixed-case ticker", () => {
    expect(normalizeTickerSegment("aapl")).toBe("AAPL");
    expect(normalizeTickerSegment("Aapl")).toBe("AAPL");
  });

  it("F1-1: leaves a ticker already in SEC spelling unchanged", () => {
    expect(normalizeTickerSegment("AAPL")).toBe("AAPL");
    expect(normalizeTickerSegment("BRK-B")).toBe("BRK-B");
  });

  it('F1-1: turns ".", "/" and a space between share classes into "-"', () => {
    expect(normalizeTickerSegment("brk.b")).toBe("BRK-B");
    expect(normalizeTickerSegment("BRK.B")).toBe("BRK-B");
    expect(normalizeTickerSegment("brk%2Fb")).toBe("BRK-B");
    expect(normalizeTickerSegment("brk%20b")).toBe("BRK-B");
  });

  it("F1-1: decodes percent-encoded letters", () => {
    expect(normalizeTickerSegment("aap%6C")).toBe("AAPL");
  });

  it("F1-1: normalizes a malformed percent-escape as typed instead of throwing", () => {
    expect(normalizeTickerSegment("ab%E0%A4%A")).toBe("AB%E0%A4%A");
  });

  it("F1-1: an empty segment stays empty", () => {
    expect(normalizeTickerSegment("")).toBe("");
  });

  it("F1-1: is idempotent through re-encoding, so the proxy can't loop", () => {
    for (const segment of [
      "aapl",
      "Aapl",
      "AAPL",
      "BRK-B",
      "brk.b",
      "brk%2Fb",
      "brk%20b",
      "aap%6C",
      "%5Egspc",
      "",
    ]) {
      const once = normalizeTickerSegment(segment);
      expect(normalizeTickerSegment(encodeURIComponent(once)), segment).toBe(once);
    }
  });
});

describe("F1-1 search destination (/go, #33)", () => {
  it("F1-1: an exact ticker goes to /company/TICKER in SEC spelling", () => {
    expect(destination("AAPL")).toBe("/company/AAPL");
    expect(destination("aapl")).toBe("/company/AAPL");
    expect(destination("brk.b")).toBe("/company/BRK-B");
  });

  it("F1-1: a name prefix or an unknown ticker goes to /search?q=…, encoded", () => {
    expect(destination("apple")).toBe("/search?q=apple");
    expect(destination("ZZZQQQ")).toBe("/search?q=ZZZQQQ");
    expect(destination("apple inc & co")).toBe("/search?q=apple%20inc%20%26%20co");
  });

  it("F1-1: an empty query goes to /search", () => {
    expect(destination("")).toBe("/search");
  });
});
