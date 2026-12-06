// F5-6: 8-K item codes map to event categories before the model sees them. Input is
// the raw `items` string of one 8-K from the SEC submissions JSON, e.g. "2.02,9.01".
// Pure; no I/O.

export type EightKCategory =
  | "earnings"
  | "leadership_change"
  | "material_agreement"
  | "acquisition_or_disposition"
  | "restructuring_or_impairment"
  | "auditor_change_or_non_reliance"
  | "cybersecurity_incident"
  | "other";

export type EightKSeverity = "high" | "normal";

export interface EightKClassification {
  /** Distinct categories in the order their items appear; ["other"] if none map. */
  categories: EightKCategory[];
  /** "high" if any item is high severity. */
  severity: EightKSeverity;
}

const ITEM_CATEGORIES: Readonly<Record<string, EightKCategory>> = {
  "2.02": "earnings",
  "5.02": "leadership_change",
  "1.01": "material_agreement",
  "1.02": "material_agreement",
  "2.01": "acquisition_or_disposition",
  "2.05": "restructuring_or_impairment",
  "2.06": "restructuring_or_impairment",
  "4.01": "auditor_change_or_non_reliance",
  "4.02": "auditor_change_or_non_reliance",
  "1.05": "cybersecurity_incident",
};

const HIGH_SEVERITY: ReadonlySet<EightKCategory> = new Set([
  "auditor_change_or_non_reliance",
  "cybersecurity_incident",
]);

/**
 * Categories and severity of one 8-K. Items 7.01, 8.01, 9.01 and any item not in
 * the F5-6 list count as "other", which is dropped when a mapped item is present.
 */
export function categorizeEightK(items: string): EightKClassification {
  const categories = new Set<EightKCategory>();
  for (const code of items.split(",")) {
    const category = ITEM_CATEGORIES[code.trim()];
    if (category) categories.add(category);
  }
  if (categories.size === 0) return { categories: ["other"], severity: "normal" };

  const list = [...categories];
  return {
    categories: list,
    severity: list.some((c) => HIGH_SEVERITY.has(c)) ? "high" : "normal",
  };
}
