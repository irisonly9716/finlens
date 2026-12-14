// F5-2: every number in an event summary must match, after rounding to its shown
// precision, a number in one of the event's cited sources. Failing events are marked
// unverified with `unmatched_number:<text>`; titles and watch items are not checked.
// Pure; no I/O.

import type { BriefEvent, Verified, VerifiedBrief } from "./source-ids";

/** Source id → the numbers in that source (ratios for margins, raw USD for amounts). */
export type SourceNumbers = ReadonlyMap<string, readonly number[]>;

/** Marks events whose summary numbers don't match their cited sources unverified. */
export function checkSummaryNumbers(
  brief: VerifiedBrief,
  sourceNumbers: SourceNumbers,
): VerifiedBrief {
  return {
    events: brief.events.map((event) => checkEvent(event, sourceNumbers)),
    watch_items: brief.watch_items,
  };
}

function checkEvent(event: Verified<BriefEvent>, sourceNumbers: SourceNumbers): Verified<BriefEvent> {
  const cited = event.source_ids.flatMap((id) => sourceNumbers.get(id) ?? []);
  const unmatched = new Set(
    extractNumbers(event.summary)
      .filter((shown) => !cited.some((value) => matches(value, shown)))
      .map((shown) => shown.text),
  );
  if (unmatched.size === 0) return event;
  const earlier = event.verification.status === "unverified" ? event.verification.reasons : [];
  const reasons = [...earlier, ...[...unmatched].map((text) => `unmatched_number:${text}`)];
  return { ...event, verification: { status: "unverified", reasons } };
}

/** A number as shown: its value is `mantissa × 10^exponent`, and 10^exponent is its precision. */
interface ShownNumber {
  text: string;
  mantissa: bigint;
  exponent: number;
}

const UNIT_EXPONENTS: Record<string, number> = {
  "%": -2,
  pp: -2,
  "percentage point": -2,
  "percentage points": -2,
  k: 3,
  thousand: 3,
  m: 6,
  million: 6,
  b: 9,
  billion: 9,
  t: 12,
  trillion: 12,
};

/** A percent sign, percentage points or a scale word; a letter abbreviation needs no letter after it. */
const UNIT = String.raw`%|percentage points?\b|pp\b|thousand\b|million\b|billion\b|trillion\b|[kmbt](?![a-z])`;

/** Lookahead: no unit follows, so the digits before it can be a day or an item code, not a figure. */
const NO_UNIT_AFTER = String.raw`(?!\s?(?:${UNIT}))`;

const NUMBER = new RegExp(
  String.raw`(\$)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(?:\s?(${UNIT}))?`,
  "gi",
);

const MONTH_DAY = new RegExp(
  String.raw`\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+\d{1,2}(?!\d|\.\d)${NO_UNIT_AFTER}`,
  "gi",
);

/** An 8-K item code is `N.NN` (e.g. 2.02). */
const ITEM_CODE = String.raw`\d\.\d{2}(?!\d)${NO_UNIT_AFTER}`;
const ITEM_CODES = new RegExp(
  String.raw`\bitems?\s+${ITEM_CODE}(?:\s*(?:,\s*(?:and\s+)?|and\s+)${ITEM_CODE})*`,
  "gi",
);

function extractNumbers(summary: string): ShownNumber[] {
  const blank = (m: string): string => " ".repeat(m.length);
  const text = summary.replace(ITEM_CODES, blank).replace(MONTH_DAY, blank);
  const numbers: ShownNumber[] = [];
  for (const match of text.matchAll(NUMBER)) {
    const [whole, dollar, digits, decimals = "", unit] = match;
    const start = match.index;
    const end = start + whole.length;
    if (!dollar && /[a-z]/i.test(text[start - 1] ?? "")) continue;
    if (/^-[a-z]/i.test(text.slice(end, end + 2))) continue;
    const intDigits = digits.replaceAll(",", "");
    const isBareYear =
      !dollar && !unit && !decimals && digits.length === 4 && +digits >= 1900 && +digits <= 2100;
    if (isBareYear) continue;
    numbers.push({
      text: whole,
      mantissa: BigInt(intDigits + decimals),
      exponent: (unit ? UNIT_EXPONENTS[unit.toLowerCase()] : 0) - decimals.length,
    });
  }
  return numbers;
}

/** |value| rounded half away from zero to 10^exponent equals the shown number, in exact decimals. */
function matches(value: number, shown: ShownNumber): boolean {
  const exact = toDecimal(Math.abs(value));
  if (!exact) return false;
  const shift = exact.exponent - shown.exponent;
  if (shift >= 0) return exact.mantissa * pow10(shift) === shown.mantissa;
  const unit = pow10(-shift);
  const quotient = exact.mantissa / unit;
  const remainder = exact.mantissa % unit;
  const rounded = remainder * BigInt(2) >= unit ? quotient + BigInt(1) : quotient;
  return rounded === shown.mantissa;
}

function pow10(n: number): bigint {
  return BigInt(10) ** BigInt(n);
}

/** A finite non-negative number as `mantissa × 10^exponent`, from its shortest decimal form. */
function toDecimal(value: number): { mantissa: bigint; exponent: number } | null {
  const parts = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
  if (!parts) return null;
  const [, int, frac = "", exp = "0"] = parts;
  return { mantissa: BigInt(int + frac), exponent: Number(exp) - frac.length };
}
