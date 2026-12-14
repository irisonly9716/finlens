// Presentation of filings and watchlist flags (F5, F6-2): dates, 8-K categories, form
// labels and margin moves in words. Icons are decorative; the text carries the meaning.
import type { EightKCategory } from "@/lib/domain/eight-k-categories";
import type { MarginMetric } from "@/lib/domain/watchlist-flags";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-11" → "Dec 11, 2026", straight from the ISO date (no time zone involved). */
export function formatFilingDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined;
  if (!match || month === undefined) return isoDate;
  return `${month} ${Number(match[3])}, ${match[1]}`;
}

export const CATEGORY_LABELS: Readonly<Record<EightKCategory, string>> = {
  earnings: "Earnings",
  leadership_change: "Leadership change",
  material_agreement: "Material agreement",
  acquisition_or_disposition: "Acquisition or disposition",
  restructuring_or_impairment: "Restructuring or impairment",
  auditor_change_or_non_reliance: "Auditor change or non-reliance",
  cybersecurity_incident: "Cybersecurity incident",
  other: "Other",
};

export const CATEGORY_ICONS: Readonly<Record<EightKCategory, string>> = {
  earnings: "💵",
  leadership_change: "👤",
  material_agreement: "📝",
  acquisition_or_disposition: "🔀",
  restructuring_or_impairment: "🔧",
  auditor_change_or_non_reliance: "🔍",
  cybersecurity_incident: "🔒",
  other: "📄",
};

/** "8-K" → "8-K"; "10-K/A" → "10-K/A (amendment)". */
export function formLabel(form: string, amendment: boolean): string {
  return amendment ? `${form} (amendment)` : form;
}

/** "Items 2.02, 9.01", "Item 5.02", or "No items listed". */
export function itemsLabel(items: readonly string[]): string {
  if (items.length === 0) return "No items listed";
  return `${items.length === 1 ? "Item" : "Items"} ${items.join(", ")}`;
}

export const MARGIN_LABELS: Readonly<Record<MarginMetric, string>> = {
  gross_margin: "Gross margin",
  operating_margin: "Operating margin",
  net_margin: "Net margin",
};

/** A ratio change in percentage points, unsigned, one decimal: 0.041 → "4.1 pp". */
export function formatPointChange(change: number): string {
  return `${(Math.abs(change) * 100).toFixed(1)} pp`;
}
