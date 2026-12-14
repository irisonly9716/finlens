import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SEC_REQUEST_SPACING_MS, SEC_TICKER_FILE_URL, secFetchJson } from "./sec";

// SEC fair access: at most 10 requests per second. Its own file, so the module's
// request queue starts empty and only fake timers drive it.

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("SEC_USER_AGENT", "FinLens/0.1 (test; test@example.com)");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("SEC request spacing", () => {
  it("F6-2: concurrent requests start at least 110 ms apart, in call order", async () => {
    const starts: [string, number][] = [];
    const fetchImpl = vi.fn(async (url: string) => {
      starts.push([url, Date.now()]);
      return new Response("{}", { status: 200 });
    });
    const t0 = Date.now();
    const calls = ["a", "b", "c", "d"].map((id) =>
      secFetchJson(`${SEC_TICKER_FILE_URL}?${id}`, fetchImpl),
    );
    await vi.runAllTimersAsync();
    await Promise.all(calls);

    expect(starts.map(([url]) => url.slice(-1))).toEqual(["a", "b", "c", "d"]);
    expect(starts[0][1]).toBe(t0); // an idle queue doesn't delay the first request
    for (let i = 1; i < starts.length; i++) {
      expect(starts[i][1] - starts[i - 1][1]).toBeGreaterThanOrEqual(SEC_REQUEST_SPACING_MS);
    }
    expect(SEC_REQUEST_SPACING_MS).toBeGreaterThanOrEqual(100); // ≤ 10 per second
  });

  it("F6-2: a missing User-Agent fails at once and takes no slot", async () => {
    vi.stubEnv("SEC_USER_AGENT", "");
    const fetchImpl = vi.fn(async () => new Response("{}"));
    await expect(secFetchJson(SEC_TICKER_FILE_URL, fetchImpl)).rejects.toThrow(/SEC_USER_AGENT/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
