import { describe, expect, it } from "vitest";
import { categorizeEightK, type EightKCategory } from "./eight-k-categories";

// Input is the raw `items` string of one 8-K from the SEC submissions JSON
// (filings.recent.items), e.g. Apple's quarterly earnings 8-Ks carry "2.02,9.01".

describe("categorizeEightK", () => {
  it.each<[string, EightKCategory]>([
    ["2.02", "earnings"],
    ["5.02", "leadership_change"],
    ["1.01", "material_agreement"],
    ["1.02", "material_agreement"],
    ["2.01", "acquisition_or_disposition"],
    ["2.05", "restructuring_or_impairment"],
    ["2.06", "restructuring_or_impairment"],
  ])("F5-6: maps item %s to %s with normal severity", (items, category) => {
    expect(categorizeEightK(items)).toEqual({ categories: [category], severity: "normal" });
  });

  it.each<[string, EightKCategory]>([
    ["4.01", "auditor_change_or_non_reliance"],
    ["4.02", "auditor_change_or_non_reliance"],
    ["1.05", "cybersecurity_incident"],
  ])("F5-6: maps item %s to %s with high severity", (items, category) => {
    expect(categorizeEightK(items)).toEqual({ categories: [category], severity: "high" });
  });

  it.each(["7.01", "8.01", "9.01", "7.01,9.01", "8.01,9.01"])(
    "F5-6: items %s alone are other",
    (items) => {
      expect(categorizeEightK(items)).toEqual({ categories: ["other"], severity: "normal" });
    },
  );

  it("F5-6: returns every distinct category of a multi-item 8-K, dropping other", () => {
    expect(categorizeEightK("2.02,5.02,9.01")).toEqual({
      categories: ["earnings", "leadership_change"],
      severity: "normal",
    });
  });

  it("F5-6: lists a category once when several of its items appear", () => {
    expect(categorizeEightK("1.01,1.02,9.01")).toEqual({
      categories: ["material_agreement"],
      severity: "normal",
    });
  });

  it("F5-6: a filing is high severity if any of its items is", () => {
    expect(categorizeEightK("2.02,4.02,9.01")).toEqual({
      categories: ["earnings", "auditor_change_or_non_reliance"],
      severity: "high",
    });
  });

  it("F5-6: items not in the PRD list are other", () => {
    expect(categorizeEightK("5.07")).toEqual({ categories: ["other"], severity: "normal" });
    expect(categorizeEightK("3.01,9.01")).toEqual({ categories: ["other"], severity: "normal" });
  });

  it("F5-6: unlisted items are dropped when a mapped item is present", () => {
    expect(categorizeEightK("2.03,5.02")).toEqual({
      categories: ["leadership_change"],
      severity: "normal",
    });
  });

  it("F5-6: an empty items field is other", () => {
    expect(categorizeEightK("")).toEqual({ categories: ["other"], severity: "normal" });
  });

  it("F5-6: tolerates spaces around item codes", () => {
    expect(categorizeEightK(" 2.02 , 9.01 ")).toEqual({
      categories: ["earnings"],
      severity: "normal",
    });
  });
});
