// Presentation of F2 metrics (PRD §6): amounts in USD millions, margins in %,
// debt-to-equity as a ratio, and null reasons in words. Never shows 0 for a missing or
// non-zero value.
import type { CanonicalMetric, MetricReason, MetricResult } from "@/lib/domain/metrics";

export type MetricUnit = "usd_millions" | "percent" | "ratio";

export interface MetricRow {
  metric: CanonicalMetric;
  label: string;
  unit: MetricUnit;
}

/** Table rows in display order; the unit is part of the row label. */
export const METRIC_ROWS: readonly MetricRow[] = [
  { metric: "revenue", label: "Revenue", unit: "usd_millions" },
  { metric: "gross_profit", label: "Gross profit", unit: "usd_millions" },
  { metric: "gross_margin", label: "Gross margin", unit: "percent" },
  { metric: "operating_income", label: "Operating income", unit: "usd_millions" },
  { metric: "operating_margin", label: "Operating margin", unit: "percent" },
  { metric: "net_income", label: "Net income", unit: "usd_millions" },
  { metric: "net_margin", label: "Net margin", unit: "percent" },
  { metric: "operating_cash_flow", label: "Operating cash flow", unit: "usd_millions" },
  { metric: "free_cash_flow", label: "Free cash flow", unit: "usd_millions" },
  { metric: "cash", label: "Cash", unit: "usd_millions" },
  { metric: "total_debt", label: "Total debt", unit: "usd_millions" },
  { metric: "debt_to_equity", label: "Debt-to-equity", unit: "ratio" },
];

export const UNIT_SUFFIX: Readonly<Record<MetricUnit, string>> = {
  usd_millions: "$M",
  percent: "%",
  ratio: "×",
};

const MINUS = "−";
/** Enough for any non-zero double-precision amount in millions. */
const MAX_DECIMALS = 20;

function format(value: number, decimals: number): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(value);
}

/** Minus sign only when the shown digits aren't all zero (no "−0.0%"). */
function withSign(value: number, absText: string): string {
  return value < 0 && /[1-9]/.test(absText) ? `${MINUS}${absText}` : absText;
}

/**
 * USD → millions with thousands separators and no decimals (391,035). A non-zero amount
 * that would round to 0 gets as many decimals as it needs: $400,000 → 0.4.
 */
export function formatUsdMillions(usd: number): string {
  const millions = Math.abs(usd) / 1_000_000;
  let decimals = 0;
  let text = format(millions, decimals);
  while (millions !== 0 && !/[1-9]/.test(text) && decimals < MAX_DECIMALS) {
    decimals += 1;
    text = format(millions, decimals);
  }
  return withSign(usd, text);
}

/** Ratio → percent with one decimal: 0.462 → 46.2%. */
export function formatPercent(ratio: number): string {
  return `${withSign(ratio, (Math.abs(ratio) * 100).toFixed(1))}%`;
}

/** Plain ratio with two decimals: 1.8726 → 1.87. */
export function formatRatio(ratio: number): string {
  return withSign(ratio, Math.abs(ratio).toFixed(2));
}

export function formatValue(value: number, unit: MetricUnit): string {
  if (unit === "percent") return formatPercent(value);
  if (unit === "ratio") return formatRatio(value);
  return formatUsdMillions(value);
}

/** Input names in words, for missing_input / zero_denominator reasons. */
const INPUT_NAMES: Readonly<Record<string, string>> = {
  capex: "capital expenditures",
  stockholders_equity: "stockholders' equity",
  long_term_debt: "long-term debt",
  long_term_debt_current: "long-term debt, current portion",
  long_term_debt_noncurrent: "long-term debt, noncurrent portion",
};

function inputName(name: string): string {
  return INPUT_NAMES[name] ?? name.replaceAll("_", " ");
}

/** A null metric's reason in words: "no data", "missing cost of revenue", "revenue is 0". */
export function reasonText(reason: MetricReason): string {
  if (reason === "no_data") return "no data";
  const [kind, name = ""] = reason.split(":");
  if (kind === "missing_input") return `missing ${inputName(name)}`;
  return `${inputName(name)} is 0`;
}

/** A reported metric whose value is a derived Q4 (F2-2), not a filed number. */
export function isDerivedQ4(result: MetricResult): boolean {
  if (result.formula !== null) return false;
  const input = result.inputs[result.metric];
  return input !== undefined && "derived" in input && input.derived;
}

/** An input or metric name in words, capitalized: "Capital expenditures". */
export function nameInWords(name: string): string {
  const words = inputName(name);
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const OPERATORS_IN_WORDS: Readonly<Record<string, string>> = { "/": "÷", "−": "−", "+": "+" };

/** A formula in words (F3-2): "gross_profit / revenue" → "Gross profit ÷ Revenue". */
export function formulaInWords(formula: string): string {
  return formula
    .split(" ")
    .map((token) => OPERATORS_IN_WORDS[token] ?? nameInWords(token))
    .join(" ");
}

/** A fact's dates (F3-1): "2025-09-28 to 2026-09-26", or "as of 2026-09-26" for a balance. */
export function factDates(start: string | null, end: string): string {
  return start === null ? `as of ${end}` : `${start} to ${end}`;
}
