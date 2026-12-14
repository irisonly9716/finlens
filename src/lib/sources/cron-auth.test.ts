import { describe, expect, it } from "vitest";
import { isAuthorizedCron } from "./cron-auth";

const SECRET = "a-long-random-cron-secret";

describe("isAuthorizedCron", () => {
  it("F5-7: accepts exactly `Bearer <CRON_SECRET>`", () => {
    expect(isAuthorizedCron(`Bearer ${SECRET}`, SECRET)).toBe(true);
  });

  it.each([
    null,
    "",
    SECRET,
    `bearer ${SECRET}`,
    `Bearer  ${SECRET}`,
    `Bearer ${SECRET} `,
    `Bearer ${SECRET.slice(0, -1)}`,
    `Bearer ${SECRET}x`,
    "Bearer ",
  ])("F5-7: rejects %j", (header) => {
    expect(isAuthorizedCron(header, SECRET)).toBe(false);
  });

  it("F5-7: an empty secret authorizes nothing", () => {
    expect(isAuthorizedCron("Bearer ", "")).toBe(false);
  });
});
