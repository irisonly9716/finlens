import { describe, expect, it } from "vitest";
import { checkSourceIds, type Brief, type BriefEvent, type BriefWatchItem } from "./source-ids";

// Made-up ids in the bundle's id formats; not real SEC data.
const BUNDLE = new Set(["m:gross_margin:FY2025", "f:0000000000-25-000001", "n:42"]);

function event(source_ids: string[], title = "Quarterly results"): BriefEvent {
  return { title, sentiment: "neutral", summary: "Results were reported.", source_ids };
}

function watchItem(source_ids: string[], text = "Next earnings date"): BriefWatchItem {
  return { text, source_ids };
}

function brief(events: BriefEvent[], watch_items: BriefWatchItem[] = []): Brief {
  return { events, watch_items };
}

describe("checkSourceIds", () => {
  it("F5-1: marks an event verified when every cited id is in the bundle", () => {
    const e = event(["m:gross_margin:FY2025", "f:0000000000-25-000001"]);
    expect(checkSourceIds(brief([e]), BUNDLE).events).toEqual([
      { ...e, verification: { status: "verified" } },
    ]);
  });

  it("F5-1: marks a watch item verified when every cited id is in the bundle", () => {
    const w = watchItem(["n:42"]);
    expect(checkSourceIds(brief([], [w]), BUNDLE).watch_items).toEqual([
      { ...w, verification: { status: "verified" } },
    ]);
  });

  it("F5-1: marks an event with no source ids unverified with no_sources", () => {
    expect(checkSourceIds(brief([event([])]), BUNDLE).events[0].verification).toEqual({
      status: "unverified",
      reasons: ["no_sources"],
    });
  });

  it("F5-1: marks a watch item with no source ids unverified with no_sources", () => {
    expect(checkSourceIds(brief([], [watchItem([])]), BUNDLE).watch_items[0].verification).toEqual({
      status: "unverified",
      reasons: ["no_sources"],
    });
  });

  it("F5-1: marks an event citing an id not in the bundle unverified, even with a valid id", () => {
    const e = event(["n:42", "n:999"]);
    expect(checkSourceIds(brief([e]), BUNDLE).events[0].verification).toEqual({
      status: "unverified",
      reasons: ["unknown_source:n:999"],
    });
  });

  it("F5-1: marks a watch item citing an id not in the bundle unverified", () => {
    const w = watchItem(["f:0000000000-25-999999"]);
    expect(checkSourceIds(brief([], [w]), BUNDLE).watch_items[0].verification).toEqual({
      status: "unverified",
      reasons: ["unknown_source:f:0000000000-25-999999"],
    });
  });

  it("F5-1: lists each distinct unknown id once, in citation order", () => {
    const e = event(["n:7", "m:revenue:FY2025", "n:7", "n:42"]);
    expect(checkSourceIds(brief([e]), BUNDLE).events[0].verification).toEqual({
      status: "unverified",
      reasons: ["unknown_source:n:7", "unknown_source:m:revenue:FY2025"],
    });
  });

  it("F5-1: matches ids exactly, without case folding or trimming", () => {
    const e = event(["M:GROSS_MARGIN:FY2025", " n:42"]);
    expect(checkSourceIds(brief([e]), BUNDLE).events[0].verification).toEqual({
      status: "unverified",
      reasons: ["unknown_source:M:GROSS_MARGIN:FY2025", "unknown_source: n:42"],
    });
  });

  it("F5-1: keeps every claim in order and only marks the failing ones", () => {
    const events = [event(["n:42"], "A"), event(["n:999"], "B"), event(["f:0000000000-25-000001"], "C")];
    const watch_items = [watchItem([], "X"), watchItem(["m:gross_margin:FY2025"], "Y")];
    const result = checkSourceIds(brief(events, watch_items), BUNDLE);
    expect(result.events.map((e) => [e.title, e.verification.status])).toEqual([
      ["A", "verified"],
      ["B", "unverified"],
      ["C", "verified"],
    ]);
    expect(result.watch_items.map((w) => [w.text, w.verification.status])).toEqual([
      ["X", "unverified"],
      ["Y", "verified"],
    ]);
  });
});
