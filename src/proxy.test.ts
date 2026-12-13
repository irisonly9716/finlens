import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "./proxy";

function run(path: string): { status: number; location: string | null } {
  const response = proxy(new NextRequest(`http://localhost${path}`));
  return { status: response.status, location: response.headers.get("location") };
}

describe("F1-1 proxy: ticker case before rendering (#33)", () => {
  it("F1-1: redirects a lowercase ticker with a 307", () => {
    expect(run("/company/aapl")).toEqual({ status: 307, location: "http://localhost/company/AAPL" });
  });

  it("F1-1: redirects a share-class dot to the SEC hyphen", () => {
    expect(run("/company/brk.b").location).toBe("http://localhost/company/BRK-B");
  });

  it("F1-1: keeps the rest of the path and the query string", () => {
    expect(run("/company/aapl/FY2025/net_margin?x=1").location).toBe(
      "http://localhost/company/AAPL/FY2025/net_margin?x=1",
    );
  });

  it("F1-1: passes through a ticker already in SEC spelling", () => {
    for (const path of ["/company/AAPL", "/company/BRK-B", "/company/BRKB", "/company/AAPL/FY2025/revenue"]) {
      expect(run(path).location, path).toBeNull();
    }
  });

  it("F1-1: passes through a path without a ticker segment", () => {
    expect(run("/company").location).toBeNull();
    expect(run("/company/").location).toBeNull();
  });

  it("F1-1: a percent-encoded ticker redirects once, then passes through", () => {
    const first = run("/company/%5Egspc").location;
    expect(first).toBe("http://localhost/company/%5EGSPC");
    expect(run(new URL(first ?? "").pathname).location).toBeNull();
  });
});
