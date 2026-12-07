// F5-1: every event and watch item in an AI brief cites at least one source id, and
// every cited id exists in the input bundle (`m:<metric>:<period>`, `f:<accession>`,
// `n:<id>`). Failing claims are marked unverified; the rest of the brief is kept.
// Pure; no I/O.

export type Sentiment = "positive" | "negative" | "neutral";

export interface BriefEvent {
  title: string;
  sentiment: Sentiment;
  summary: string;
  related_metric?: string;
  source_ids: string[];
}

export interface BriefWatchItem {
  text: string;
  source_ids: string[];
}

export interface Brief {
  events: BriefEvent[];
  watch_items: BriefWatchItem[];
}

export type Verification =
  | { status: "verified" }
  | { status: "unverified"; reasons: string[] };

export type Verified<T> = T & { verification: Verification };

export interface VerifiedBrief {
  events: Verified<BriefEvent>[];
  watch_items: Verified<BriefWatchItem>[];
}

/** Marks each event and watch item verified or unverified against the bundle's ids. */
export function checkSourceIds(brief: Brief, bundleIds: ReadonlySet<string>): VerifiedBrief {
  const verify = <T extends { source_ids: string[] }>(item: T): Verified<T> => ({
    ...item,
    verification: verifyIds(item.source_ids, bundleIds),
  });
  return { events: brief.events.map(verify), watch_items: brief.watch_items.map(verify) };
}

function verifyIds(sourceIds: string[], bundleIds: ReadonlySet<string>): Verification {
  if (sourceIds.length === 0) return { status: "unverified", reasons: ["no_sources"] };
  const unknown = new Set(sourceIds.filter((id) => !bundleIds.has(id)));
  if (unknown.size === 0) return { status: "verified" };
  return { status: "unverified", reasons: [...unknown].map((id) => `unknown_source:${id}`) };
}
