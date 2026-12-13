import { describe, expect, it } from "vitest";
import { safeReturnPath } from "./return-path";

describe("F6-1 safe return path after sign-in (#16)", () => {
  it("F6-1: keeps a same-site path unchanged", () => {
    expect(safeReturnPath("/company/AAPL")).toBe("/company/AAPL");
    expect(safeReturnPath("/watchlist")).toBe("/watchlist");
    expect(safeReturnPath("/")).toBe("/");
  });

  it("F6-1: keeps the query and hash of a same-site path", () => {
    expect(safeReturnPath("/company/AAPL/FY2025/net_margin?x=1#source")).toBe(
      "/company/AAPL/FY2025/net_margin?x=1#source",
    );
    expect(safeReturnPath("/company/BRK-B")).toBe("/company/BRK-B");
  });

  it("F6-1: falls back to /watchlist when there is no value", () => {
    expect(safeReturnPath(undefined)).toBe("/watchlist");
    expect(safeReturnPath(null)).toBe("/watchlist");
    expect(safeReturnPath("")).toBe("/watchlist");
  });

  it("F6-1: falls back when the value is not a string (a File from FormData, a number)", () => {
    expect(safeReturnPath(42)).toBe("/watchlist");
    expect(safeReturnPath(["/company/AAPL"])).toBe("/watchlist");
    expect(safeReturnPath(new Blob(["/company/AAPL"]))).toBe("/watchlist");
  });

  it("F6-1: uses the given fallback instead of /watchlist", () => {
    expect(safeReturnPath(undefined, "/")).toBe("/");
    expect(safeReturnPath("//evil.example", "/company/AAPL")).toBe("/company/AAPL");
  });

  it("F6-1: rejects a relative path that does not start with /", () => {
    expect(safeReturnPath("company/AAPL")).toBe("/watchlist");
    expect(safeReturnPath(" /company/AAPL")).toBe("/watchlist");
    expect(safeReturnPath("?next=/x")).toBe("/watchlist");
  });

  it("F6-1: rejects absolute URLs and other schemes", () => {
    expect(safeReturnPath("https://evil.example/")).toBe("/watchlist");
    expect(safeReturnPath("http://localhost:3000/watchlist")).toBe("/watchlist");
    expect(safeReturnPath("javascript:alert(1)")).toBe("/watchlist");
    expect(safeReturnPath("data:text/html,hi")).toBe("/watchlist");
  });

  it("F6-1: rejects protocol-relative //evil.example", () => {
    expect(safeReturnPath("//evil.example")).toBe("/watchlist");
    expect(safeReturnPath("//evil.example/company/AAPL")).toBe("/watchlist");
    expect(safeReturnPath("///evil.example")).toBe("/watchlist");
  });

  it("F6-1: rejects a backslash anywhere (browsers read /\\ as //)", () => {
    expect(safeReturnPath("/\\evil.example")).toBe("/watchlist");
    expect(safeReturnPath("\\\\evil.example")).toBe("/watchlist");
    expect(safeReturnPath("/company\\AAPL")).toBe("/watchlist");
  });

  it("F6-1: rejects control characters (browsers drop tab and newline, so /\\t/evil becomes //evil)", () => {
    expect(safeReturnPath("/\t/evil.example")).toBe("/watchlist");
    expect(safeReturnPath("/\n/evil.example")).toBe("/watchlist");
    expect(safeReturnPath("/\r/evil.example")).toBe("/watchlist");
    expect(safeReturnPath("/company/AAPL\u0000")).toBe("/watchlist");
    expect(safeReturnPath("/company/AAPL\u007f")).toBe("/watchlist");
  });

  it("F6-1: rejects a percent-encoded // or backslash at the start", () => {
    expect(safeReturnPath("/%2F/evil.example")).toBe("/watchlist");
    expect(safeReturnPath("/%2f/evil.example")).toBe("/watchlist");
    expect(safeReturnPath("/%5C/evil.example")).toBe("/watchlist");
    expect(safeReturnPath("%2F%2Fevil.example")).toBe("/watchlist");
  });

  it("F6-1: rejects a malformed percent-escape", () => {
    expect(safeReturnPath("/company/%E0%A4%A")).toBe("/watchlist");
  });

  it("F6-1: keeps an ordinary percent-encoded segment", () => {
    expect(safeReturnPath("/search?q=berkshire%20hathaway")).toBe(
      "/search?q=berkshire%20hathaway",
    );
  });

  it("F6-1: rejects a path longer than 512 characters", () => {
    const long = "/company/" + "A".repeat(600);
    expect(safeReturnPath(long)).toBe("/watchlist");
    const limit = "/" + "a".repeat(511);
    expect(safeReturnPath(limit)).toBe(limit);
  });

  it("F6-1: does not return to the sign-in or sign-up page (no loop)", () => {
    expect(safeReturnPath("/sign-in")).toBe("/watchlist");
    expect(safeReturnPath("/sign-in?next=/company/AAPL")).toBe("/watchlist");
    expect(safeReturnPath("/sign-up")).toBe("/watchlist");
    expect(safeReturnPath("/sign-up#form")).toBe("/watchlist");
  });

  it("F6-1: only the exact sign-in/sign-up paths are excluded, not look-alikes", () => {
    expect(safeReturnPath("/sign-ins")).toBe("/sign-ins");
    expect(safeReturnPath("/company/SIGN-IN")).toBe("/company/SIGN-IN");
  });
});
