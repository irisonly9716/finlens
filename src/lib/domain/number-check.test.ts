import { describe, expect, it } from "vitest";
import { checkSummaryNumbers, type SourceNumbers } from "./number-check";
import type { BriefEvent, Verification, Verified, VerifiedBrief } from "./source-ids";

// Made-up source ids, summaries and numbers in the bundle's formats; not real SEC data.
const VERIFIED: Verification = { status: "verified" };

function event(
  summary: string,
  source_ids: string[] = ["n:1"],
  verification: Verification = VERIFIED,
  title = "Quarterly results",
): Verified<BriefEvent> {
  return { title, sentiment: "neutral", summary, source_ids, verification };
}

function brief(events: Verified<BriefEvent>[]): VerifiedBrief {
  return { events, watch_items: [] };
}

/** The verification of one event citing `n:1`, whose numbers are `numbers`. */
function check(summary: string, numbers: readonly number[] = []): Verification {
  const sources: SourceNumbers = new Map([["n:1", numbers]]);
  return checkSummaryNumbers(brief([event(summary)]), sources).events[0].verification;
}

function unmatched(...texts: string[]): Verification {
  return { status: "unverified", reasons: texts.map((t) => `unmatched_number:${t}`) };
}

describe("checkSummaryNumbers", () => {
  it("F5-2: passes a summary with no numbers", () => {
    expect(check("Results were reported.")).toEqual(VERIFIED);
  });

  it("F5-2: matches a percentage against a ratio rounded to the shown precision", () => {
    expect(check("Gross margin was 38.2%.", [0.38157])).toEqual(VERIFIED);
    expect(check("Gross margin was 38 %.", [0.38157])).toEqual(VERIFIED);
  });

  it("F5-2: matches a dollar amount with a scale word against raw USD", () => {
    expect(check("Revenue reached $391.0 billion.", [391_035_000_000])).toEqual(VERIFIED);
  });

  it("F5-2: flags a number no cited source matches, as written", () => {
    expect(check("Revenue reached $391.0 billion.", [390_940_000_000])).toEqual(
      unmatched("$391.0 billion"),
    );
  });

  it("F5-2: uses one unit of the last shown digit as the precision", () => {
    expect(check("Revenue reached $391 billion.", [390_600_000_000])).toEqual(VERIFIED);
    expect(check("Revenue reached $391.0 billion.", [390_600_000_000])).toEqual(
      unmatched("$391.0 billion"),
    );
  });

  it("F5-2: reads K/M/B/T and thousand/million/trillion in any case, with commas and decimals", () => {
    const summary = "Deals of $750K, 3 thousand, $5M, $2.5b, $1,234.5 million and 1.2 Trillion.";
    const numbers = [750_000, 3_000, 5_000_000, 2_500_000_000, 1_234_500_000, 1_200_000_000_000];
    expect(check(summary, numbers)).toEqual(VERIFIED);
  });

  it("F5-2: does not read a letter abbreviation followed by a letter as a scale", () => {
    expect(check("Costs rose for 5 months.", [5])).toEqual(VERIFIED);
  });

  it("F5-2: reads percentage points and pp like a percentage", () => {
    const summary = "Margin rose 2.1 percentage points, then 1 percentage point, then 0.5 pp.";
    expect(check(summary, [0.021, 0.01, 0.005])).toEqual(VERIFIED);
  });

  it("F5-2: compares a bare number with thousands commas as is", () => {
    expect(check("The company hired 1,200 employees.", [1_200])).toEqual(VERIFIED);
    expect(check("The company hired 1,200 employees.", [1_200_000])).toEqual(unmatched("1,200"));
  });

  it("F5-2: ignores digits inside labels such as FY2025, Q2, 8-K and 10-Q", () => {
    expect(check("In Q2 FY2025 the 8-K and 10-Q were filed.")).toEqual(VERIFIED);
  });

  it("F5-2: ignores bare years 1900 to 2100 but not other 4-digit numbers", () => {
    expect(check("Sales in 2025 beat 2024; records go back to 1900 and plans run to 2100.")).toEqual(
      VERIFIED,
    );
    expect(check("It had 1899 stores, then 2101 stores.")).toEqual(unmatched("1899", "2101"));
  });

  it("F5-2: ignores a day number after a month name", () => {
    expect(check("Filed on Dec 4, Dec. 5 and December 6, 2025.")).toEqual(VERIFIED);
  });

  it("F5-2: ignores 8-K item codes after Item or Items", () => {
    expect(check("The 8-K lists Item 2.02 and Items 5.02, 9.01 and 7.01.")).toEqual(VERIFIED);
  });

  it("F5-2: checks a number with a scale word or unit right after a month name", () => {
    expect(check("In May 15 million shares were sold.", [15_000_000])).toEqual(VERIFIED);
    expect(check("In May 15 million shares were sold.")).toEqual(unmatched("15 million"));
    expect(check("Margin fell in Dec 4 pp and in Jan. 2 percentage points.")).toEqual(
      unmatched("4 pp", "2 percentage points"),
    );
    expect(check("Sales in June 3 billion, Sept. 5K and March 7 T rose.")).toEqual(
      unmatched("3 billion", "5K", "7 T"),
    );
  });

  it("F5-2: still ignores a day after a month name when a word, not a unit, follows", () => {
    expect(check("On May 15 the company sold 15 million shares.")).toEqual(unmatched("15 million"));
    expect(check("Filed Dec 4 to Dec 9, then May 15 by mail and Mar 3 the next day.")).toEqual(
      VERIFIED,
    );
  });

  it("F5-2: checks a number with a unit or scale word after an item code list", () => {
    expect(check("Item 2.02 and 5.5% growth.", [0.055])).toEqual(VERIFIED);
    expect(check("Item 2.02 and 5.5% growth.")).toEqual(unmatched("5.5%"));
    expect(check("Items 2.02, 9.01 and 5.55% growth.")).toEqual(unmatched("5.55%"));
    expect(check("Items 2.02 and 1.25 million shares.")).toEqual(unmatched("1.25 million"));
    expect(check("Item 2.02 and 5.50 pp of margin.")).toEqual(unmatched("5.50 pp"));
  });

  it("F5-2: reads only the form N.NN as an item code", () => {
    expect(check("Items 2.02 and 5.5 were cited.")).toEqual(unmatched("5.5"));
    expect(check("Item 2.02 and Items 5.02, 9.01 and 7.01 were filed.")).toEqual(VERIFIED);
  });

  it("F5-2: does not read a sentence-ending dot as a decimal point", () => {
    expect(check("Units fell to 7.")).toEqual(unmatched("7"));
  });

  it("F5-2: compares absolute values and leaves the sign out of the reason", () => {
    expect(check("It posted a net loss of $2.1 billion.", [-2_100_000_000])).toEqual(VERIFIED);
    expect(check("Margin changed by -5%.", [-0.05])).toEqual(VERIFIED);
    expect(check("Margin changed by -3%.", [0.05])).toEqual(unmatched("3%"));
  });

  it("F5-2: rounds a source value on a tie half away from zero", () => {
    expect(check("Revenue was $3 billion.", [2_500_000_000])).toEqual(VERIFIED);
    expect(check("Revenue was $2 billion.", [2_500_000_000])).toEqual(unmatched("$2 billion"));
    expect(check("Gross margin was 38.3%.", [0.3825])).toEqual(VERIFIED);
    expect(check("Gross margin was 38.2%.", [0.3825])).toEqual(unmatched("38.2%"));
    expect(check("Net margin was 38.3%.", [-0.3825])).toEqual(VERIFIED);
  });

  it("F5-2: matches any number in any of the event's cited sources", () => {
    const sources: SourceNumbers = new Map([
      ["m:revenue:FY2025", [100_000_000, 391_035_000_000]],
      ["m:gross_margin:FY2025", [0.462]],
    ]);
    const e = event("Revenue was $391 billion at a 46.2% margin.", [
      "m:revenue:FY2025",
      "m:gross_margin:FY2025",
    ]);
    expect(checkSummaryNumbers(brief([e]), sources).events[0].verification).toEqual(VERIFIED);
  });

  it("F5-2: counts only the event's cited sources; unknown ids add no numbers", () => {
    const sources: SourceNumbers = new Map([
      ["n:1", [0.05]],
      ["n:2", [0.12]],
    ]);
    const e = event("Sales rose 12%.", ["n:1", "n:404"]);
    expect(checkSummaryNumbers(brief([e]), sources).events[0].verification).toEqual(
      unmatched("12%"),
    );
  });

  it("F5-2: lists each distinct unmatched number once, in order of appearance", () => {
    const summary = "Revenue hit $391 billion, up 12%; $391 billion beat the $391.0 billion guide.";
    expect(check(summary)).toEqual(unmatched("$391 billion", "12%", "$391.0 billion"));
  });

  it("F5-2: adds its reasons after the F5-1 reasons, and still checks a no_sources event", () => {
    const sources: SourceNumbers = new Map([["n:1", [0.05]]]);
    const events = [
      event("Sales rose 5% and 12%.", ["n:1", "n:9"], {
        status: "unverified",
        reasons: ["unknown_source:n:9"],
      }),
      event("Sales rose 5%.", [], { status: "unverified", reasons: ["no_sources"] }),
    ];
    expect(checkSummaryNumbers(brief(events), sources).events.map((e) => e.verification)).toEqual([
      { status: "unverified", reasons: ["unknown_source:n:9", "unmatched_number:12%"] },
      { status: "unverified", reasons: ["no_sources", "unmatched_number:5%"] },
    ]);
  });

  it("F5-2: keeps an F5-1 failure unchanged when all its numbers match", () => {
    const failed: Verification = { status: "unverified", reasons: ["unknown_source:n:9"] };
    const sources: SourceNumbers = new Map([["n:1", [0.05]]]);
    const e = event("Sales rose 5%.", ["n:1", "n:9"], failed);
    expect(checkSummaryNumbers(brief([e]), sources).events[0].verification).toEqual(failed);
  });

  it("F5-2: checks only summaries; titles and watch items pass through unchanged", () => {
    const e = event("Results were reported.", ["n:1"], VERIFIED, "Revenue up 99%");
    const w = { text: "Watch the 50% target", source_ids: ["n:1"], verification: VERIFIED };
    const input: VerifiedBrief = { events: [e], watch_items: [w] };
    expect(checkSummaryNumbers(input, new Map([["n:1", []]]))).toEqual(input);
  });

  it("F5-2: keeps every event in order with its other fields, marking only the failing ones", () => {
    const sources: SourceNumbers = new Map([["n:1", [0.05]]]);
    const events = [
      event("Sales rose 5%.", ["n:1"], VERIFIED, "A"),
      event("Sales rose 9%.", ["n:1"], VERIFIED, "B"),
      event("No figures.", ["n:1"], VERIFIED, "C"),
    ];
    expect(checkSummaryNumbers(brief(events), sources).events).toEqual([
      events[0],
      { ...events[1], verification: unmatched("9%") },
      events[2],
    ]);
  });
});
