// F5-2: every number in an event summary must match, after rounding to its shown
// precision, a number in one of the event's cited sources. Failing events are marked
// unverified with `unmatched_number:<text>`; titles and watch items are not checked.
// Pure; no I/O.

import type { VerifiedBrief } from "./source-ids";

/** Source id → the numbers in that source (ratios for margins, raw USD for amounts). */
export type SourceNumbers = ReadonlyMap<string, readonly number[]>;

/** Marks events whose summary numbers don't match their cited sources unverified. */
export function checkSummaryNumbers(
  brief: VerifiedBrief,
  sourceNumbers: SourceNumbers,
): VerifiedBrief {
  void brief;
  void sourceNumbers;
  throw new Error("not implemented: F5-2");
}
