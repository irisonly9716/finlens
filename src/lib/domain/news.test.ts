import { describe, expect, it } from "vitest";
import tickers from "./__fixtures__/company-tickers.json";
import { newsName, parseSeenDate, selectHeadlines, type NewsArticle } from "./news";

// Inputs are made up unless a fixture is named. SEC names from the ticker-file fixture
// are looked up by ticker so the test uses the SEC's exact spelling.

function secName(ticker: string): string {
  const row = Object.values(tickers).find((r) => r.ticker === ticker);
  if (row === undefined) throw new Error(`no fixture row for ${ticker}`);
  return row.title;
}

describe("newsName", () => {
  it.each([
    ["AAPL", "Apple"],
    ["MSFT", "MICROSOFT"],
    ["BRK-B", "BERKSHIRE HATHAWAY"],
    ["AMAT", "APPLIED MATERIALS"],
    ["APH", "AMPHENOL"],
    ["APLE", "Apple Hospitality REIT"],
    ["AAOI", "APPLIED OPTOELECTRONICS"],
    ["APLD", "Applied Digital"],
  ])("F5-7: the SEC name of %s (ticker-file fixture) gives %s", (ticker, expected) => {
    expect(newsName(secName(ticker))).toEqual({ name: expected });
  });

  it.each([
    ["JPMORGAN CHASE & CO", "JPMORGAN CHASE"],
    ["Procter & Gamble Co", "Procter & Gamble"],
    ["Johnson & Johnson", "Johnson & Johnson"],
    ["Alibaba Group Holding Ltd", "Alibaba"],
    ["HSBC HOLDINGS PLC", "HSBC"],
    ["GOLDMAN SACHS GROUP INC", "GOLDMAN SACHS"],
    ["Wells Fargo & Company/MN", "Wells Fargo"],
    ["JPMorgan Chase Bank, N.A.", "JPMorgan Chase Bank"],
    ["Lowe's Companies Inc", "Lowe's"],
    ["Amazon.com, Inc.", "Amazon.com"],
    ["Group 1 Automotive Inc", "Group 1 Automotive"],
    ["Taiwan Semiconductor Manufacturing Co Ltd", "Taiwan Semiconductor Manufacturing"],
    ["Coca-Cola Corporation", "Coca-Cola"],
    ["Example Incorporated", "Example"],
    ["Example Limited", "Example"],
    ["Enterprise Products Partners L.P.", "Enterprise Products Partners"],
    ["Example Partners LP", "Example Partners"],
    ["Example Holdings, LLC", "Example"],
    ["  Visa   Inc.  ", "Visa"],
  ])("F5-7: %s gives %s", (secTitle, expected) => {
    expect(newsName(secTitle)).toEqual({ name: expected });
  });

  it.each(["Inc.", "Holdings Inc", "CORP /DE/", "", "   ", ", ."])(
    "F5-7: %j leaves no name",
    (secTitle) => {
      expect(newsName(secTitle)).toEqual({ name: null, reason: "no_name" });
    },
  );
});

describe("parseSeenDate", () => {
  it("F5-7: parses GDELT's seendate as UTC", () => {
    expect(parseSeenDate("20261211T143000Z")).toEqual(new Date("2026-12-11T14:30:00Z"));
  });

  it.each([
    "",
    "2026-12-11T14:30:00Z",
    "20261211T143000",
    "20261211 143000Z",
    "x20261211T143000Z",
    "20261211T143000Zx",
    "20261311T143000Z",
    "20260230T000000Z",
    "20261200T000000Z",
    "20261211T243000Z",
    "20261211T146000Z",
    "20261211T143060Z",
  ])("F5-7: %j is not a valid seendate", (seendate) => {
    expect(parseSeenDate(seendate)).toBeNull();
  });
});

describe("selectHeadlines", () => {
  const NOW = new Date("2026-12-13T12:00:00Z");

  function article(overrides: Partial<NewsArticle>): NewsArticle {
    return {
      url: "https://news.example.com/a",
      title: "Apple reports results",
      domain: "news.example.com",
      seendate: "20261212T120000Z",
      ...overrides,
    };
  }

  it("F5-7: returns title, domain, URL and publish time", () => {
    expect(selectHeadlines([article({ title: "  Apple reports results " })], "Apple", NOW)).toEqual(
      [
        {
          url: "https://news.example.com/a",
          title: "Apple reports results",
          domain: "news.example.com",
          publishedAt: new Date("2026-12-12T12:00:00Z"),
        },
      ],
    );
  });

  it("F5-7: keeps titles that contain the name as a whole word, ignoring case", () => {
    const articles = [
      article({ url: "https://a.example/1", title: "APPLE shares rise" }),
      article({ url: "https://a.example/2", title: "Why apple's new chip matters" }),
      article({ url: "https://a.example/3", title: "Pineapple prices climb" }),
      article({ url: "https://a.example/4", title: "Applebee's opens a new site" }),
      article({ url: "https://a.example/5", title: "Markets close higher" }),
      article({ url: "https://a.example/6", title: "Big Tech: Microsoft, Apple" }),
    ];
    expect(selectHeadlines(articles, "Apple", NOW).map((h) => h.url)).toEqual([
      "https://a.example/1",
      "https://a.example/2",
      "https://a.example/6",
    ]);
  });

  it("F5-7: matches a multi-word name across runs of whitespace, ignoring case", () => {
    const articles = [
      article({ url: "https://a.example/1", title: "JPMorgan  Chase posts profit" }),
      article({ url: "https://a.example/2", title: "JPMorgan raises outlook" }),
      article({ url: "https://a.example/3", title: "JPMorgan Chases growth" }),
    ];
    expect(selectHeadlines(articles, "JPMORGAN CHASE", NOW).map((h) => h.url)).toEqual([
      "https://a.example/1",
    ]);
  });

  it("F5-7: treats regex characters in the name literally", () => {
    const articles = [
      article({ url: "https://a.example/1", title: "Amazon.com sales jump" }),
      article({ url: "https://a.example/2", title: "Amazonxcom is not a company" }),
    ];
    expect(selectHeadlines(articles, "Amazon.com", NOW).map((h) => h.url)).toEqual([
      "https://a.example/1",
    ]);
  });

  it("F5-7: an empty name matches nothing", () => {
    expect(selectHeadlines([article({})], "  ", NOW)).toEqual([]);
  });

  it("F5-7: keeps the last 30 days, both ends inclusive", () => {
    const articles = [
      article({ url: "https://a.example/now", seendate: "20261213T120000Z" }),
      article({ url: "https://a.example/future", seendate: "20261213T120001Z" }),
      article({ url: "https://a.example/edge", seendate: "20261113T120000Z" }),
      article({ url: "https://a.example/old", seendate: "20261113T115959Z" }),
    ];
    expect(selectHeadlines(articles, "Apple", NOW).map((h) => h.url)).toEqual([
      "https://a.example/now",
      "https://a.example/edge",
    ]);
  });

  it("F5-7: drops a headline with an invalid seendate", () => {
    const articles = [
      article({ url: "https://a.example/1", seendate: "2026-12-12" }),
      article({ url: "https://a.example/2" }),
    ];
    expect(selectHeadlines(articles, "Apple", NOW).map((h) => h.url)).toEqual([
      "https://a.example/2",
    ]);
  });

  it("F5-7: sorts newest first, and equal times keep GDELT's order", () => {
    const articles = [
      article({ url: "https://a.example/old", seendate: "20261201T000000Z" }),
      article({ url: "https://a.example/tie-1", seendate: "20261210T000000Z" }),
      article({ url: "https://a.example/new", seendate: "20261212T000000Z" }),
      article({ url: "https://a.example/tie-2", seendate: "20261210T000000Z" }),
    ];
    expect(selectHeadlines(articles, "Apple", NOW).map((h) => h.url)).toEqual([
      "https://a.example/new",
      "https://a.example/tie-1",
      "https://a.example/tie-2",
      "https://a.example/old",
    ]);
  });

  it("F5-7: the same URL twice keeps its newest copy", () => {
    const articles = [
      article({ url: "https://a.example/1", title: "Apple older", seendate: "20261201T000000Z" }),
      article({ url: "https://a.example/1", title: "Apple newer", seendate: "20261205T000000Z" }),
    ];
    expect(selectHeadlines(articles, "Apple", NOW)).toEqual([
      expect.objectContaining({ url: "https://a.example/1", title: "Apple newer" }),
    ]);
  });

  it("F5-7: returns at most 10 headlines, the newest", () => {
    const articles = Array.from({ length: 12 }, (_, i) =>
      article({
        url: `https://a.example/${i + 1}`,
        seendate: `202612${String(i + 1).padStart(2, "0")}T000000Z`,
      }),
    );
    const urls = selectHeadlines(articles, "Apple", NOW).map((h) => h.url);
    expect(urls).toHaveLength(10);
    expect(urls[0]).toBe("https://a.example/12");
    expect(urls[9]).toBe("https://a.example/3");
  });

  it("F5-7: keeps only http and https URLs", () => {
    const articles = [
      article({ url: "http://a.example/1" }),
      article({ url: "ftp://a.example/2" }),
      article({ url: "javascript:alert(1)" }),
      article({ url: "not a url" }),
      article({ url: "https://" }),
      article({ url: "https://a.example/3" }),
    ];
    expect(selectHeadlines(articles, "Apple", NOW).map((h) => h.url)).toEqual([
      "http://a.example/1",
      "https://a.example/3",
    ]);
  });

  it("F5-7: keeps titles of 1 to 500 characters after trimming", () => {
    const at500 = `Apple ${"x".repeat(494)}`;
    const articles = [
      article({ url: "https://a.example/500", title: `  ${at500}  ` }),
      article({ url: "https://a.example/501", title: `${at500}y` }),
    ];
    expect(selectHeadlines(articles, "Apple", NOW)).toEqual([
      expect.objectContaining({ url: "https://a.example/500", title: at500 }),
    ]);
  });

  it("F5-7: an empty publisher domain falls back to the URL's host", () => {
    const articles = [article({ url: "https://www.example.com/story?id=1", domain: " " })];
    expect(selectHeadlines(articles, "Apple", NOW)[0]?.domain).toBe("www.example.com");
  });
});
