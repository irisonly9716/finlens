import { describe, expect, it } from "vitest";
import {
  CATEGORY_ICONS,
  CATEGORY_LABELS,
  formatFilingDate,
  formatPointChange,
  formLabel,
  itemsLabel,
} from "./filing-format";

describe("filing-format", () => {
  it("F5-6: formats a filing date from its ISO date, with no time-zone shift", () => {
    expect(formatFilingDate("2026-12-11")).toBe("Dec 11, 2026");
    expect(formatFilingDate("2026-01-02")).toBe("Jan 2, 2026");
    expect(formatFilingDate("2026-13-01")).toBe("2026-13-01");
    expect(formatFilingDate("Dec 11")).toBe("Dec 11");
  });

  it("F5-6: every category has a label and an icon", () => {
    expect(Object.keys(CATEGORY_ICONS).sort()).toEqual(Object.keys(CATEGORY_LABELS).sort());
    expect(CATEGORY_LABELS.auditor_change_or_non_reliance).toBe("Auditor change or non-reliance");
  });

  it("F6-2: labels amendments as amendments", () => {
    expect(formLabel("8-K", false)).toBe("8-K");
    expect(formLabel("10-K/A", true)).toBe("10-K/A (amendment)");
  });

  it("F5-6: lists item codes", () => {
    expect(itemsLabel(["2.02", "9.01"])).toBe("Items 2.02, 9.01");
    expect(itemsLabel(["5.02"])).toBe("Item 5.02");
    expect(itemsLabel([])).toBe("No items listed");
  });

  it("F6-2: a margin move in percentage points, unsigned, one decimal", () => {
    expect(formatPointChange(0.041)).toBe("4.1 pp");
    expect(formatPointChange(-0.0400000001)).toBe("4.0 pp");
  });
});
