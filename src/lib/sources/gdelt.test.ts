import { describe, expect, it, vi } from "vitest";
import fixture from "@/lib/domain/__fixtures__/gdelt-artlist-apple.json";
import { fetchGdeltArticles, gdeltArtlistUrl, parseArtlist } from "./gdelt";

function textResponse(body: string, status = 200): Response {
  return new Response(body, { status });
}

describe("GDELT adapter", () => {
  it("F5-7: asks for an exact English phrase, newest first, over 30 days", () => {
    const url = gdeltArtlistUrl("JPMORGAN CHASE");
    expect(url.startsWith("https://api.gdeltproject.org/api/v2/doc/doc?")).toBe(true);
    expect(url).not.toContain("+");
    const params = new URL(url).searchParams;
    expect(params.get("query")).toBe('"JPMORGAN CHASE" sourcelang:english');
    expect(params.get("mode")).toBe("artlist");
    expect(params.get("format")).toBe("json");
    expect(params.get("maxrecords")).toBe("250");
    expect(params.get("timespan")).toBe("30d");
    expect(params.get("sort")).toBe("datedesc");
  });

  it("F5-7: a quote in the name can't end the phrase early", () => {
    const params = new URL(gdeltArtlistUrl('Say "Hi" Co')).searchParams;
    expect(params.get("query")).toBe('"Say  Hi  Co" sourcelang:english');
  });

  it("F5-7: keeps url, title, domain and seendate from a real response", async () => {
    const fetchImpl = vi.fn(async () => textResponse(JSON.stringify(fixture)));
    const result = await fetchGdeltArticles("Apple", fetchImpl);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.articles).toHaveLength(4);
    expect(result.articles[1]).toEqual({
      url: "https://www.canberratimes.com.au/story/9408291/hondas-adorable-ev-pros-and-cons-revealed/",
      title: "Honda adorable EV pros and cons revealed",
      domain: "canberratimes.com.au",
      seendate: "20261213T164500Z",
    });
  });

  it("F5-7: sends no personal details and skips the fetch cache", async () => {
    const fetchImpl = vi.fn(async () => textResponse("{}"));
    await fetchGdeltArticles("Apple", fetchImpl);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(gdeltArtlistUrl("Apple"));
    expect(new Headers(init.headers).get("User-Agent")).not.toContain("@");
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("F5-7: HTTP 429 is a soft failure", async () => {
    const body = "Please limit requests to one every 5 seconds.";
    expect(await fetchGdeltArticles("Apple", async () => textResponse(body, 429))).toEqual({
      ok: false,
      reason: "rate_limited",
    });
  });

  it("F5-7: another HTTP error is a soft failure with its status", async () => {
    expect(await fetchGdeltArticles("Apple", async () => textResponse("", 503))).toEqual({
      ok: false,
      reason: "http_503",
    });
  });

  it("F5-7: a network error or timeout is a soft failure", async () => {
    const offline = async (): Promise<Response> => {
      throw new TypeError("fetch failed");
    };
    const slow = async (): Promise<Response> => {
      throw new DOMException("The operation timed out.", "TimeoutError");
    };
    expect(await fetchGdeltArticles("Apple", offline)).toEqual({ ok: false, reason: "network_error" });
    expect(await fetchGdeltArticles("Apple", slow)).toEqual({ ok: false, reason: "timeout" });
  });

  it("F5-7: a dropped connection keeps fetch's system error code", async () => {
    const reset = async (): Promise<Response> => {
      throw new TypeError("fetch failed", {
        cause: Object.assign(new Error("read ECONNRESET"), { code: "ECONNRESET" }),
      });
    };
    expect(await fetchGdeltArticles("Apple", reset)).toEqual({
      ok: false,
      reason: "network_error:ECONNRESET",
    });
  });

  it.each([
    ["", "empty_body"],
    ["  \n", "empty_body"],
    ["The specified phrase is too short.", "not_json"],
    ['{"articles": "none"}', "invalid_response"],
    ["[]", "invalid_response"],
  ])("F5-7: body %j is a soft failure (%s)", (body, reason) => {
    expect(parseArtlist(body)).toEqual({ ok: false, reason });
  });

  it("F5-7: an empty object means no articles", () => {
    expect(parseArtlist("{}")).toEqual({ ok: true, articles: [] });
  });

  it("F5-7: drops a malformed article and defaults a missing domain to empty", () => {
    const body = JSON.stringify({
      articles: [
        { url: "https://a.example/1", title: 42, seendate: "20261212T000000Z" },
        { url: "https://a.example/2", title: "Apple", seendate: "20261212T000000Z" },
      ],
    });
    expect(parseArtlist(body)).toEqual({
      ok: true,
      articles: [
        { url: "https://a.example/2", title: "Apple", domain: "", seendate: "20261212T000000Z" },
      ],
    });
  });
});
