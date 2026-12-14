// F4 peer comparison: peers by SIC code (F4-1), each peer's margins from XBRL frames
// rows (F4-3), and the company's rank-based percentile among them (F4-2). Margins only
// (gross, operating, net); debt-to-equity is out of scope (docs/plans/f4-peers.md).
// Pure; no I/O.
import { CONCEPT_LISTS, type ReportedMetric } from "./metric-definitions";
import type { MetricReason } from "./metrics";

/** 10-digit, zero-padded CIK → SIC code as SEC writes it (e.g. "3571", or "100" for 0100). */
export type SicIndex = Readonly<Record<string, string>>;

export interface PeerGroup {
  /** "sic4": same 4-digit SIC; "sic2": the 2-digit group (fewer than 5 sic4 peers). */
  level: "sic4" | "sic2";
  /** The company's SIC code, left-padded to 4 digits. */
  sic: string;
  /** Peer CIKs (10-digit), the company excluded, in index order. */
  peers: string[];
  /** Always shown with the comparison (F4-1). */
  count: number;
}

export type PeerSelection =
  | { group: PeerGroup; reason?: never }
  | { group: null; reason: "no_sic" };

/** One data row of an SEC XBRL frames response; only cik and val are used. */
export interface FrameRow {
  cik: number;
  val: number;
  accn?: string;
  entityName?: string;
  loc?: string;
  start?: string;
  end?: string;
}

/** The frames of one calendar period, keyed by us-gaap concept. */
export type Frames = Readonly<Partial<Record<string, readonly FrameRow[]>>>;

export type PeerMargin = "gross_margin" | "operating_margin" | "net_margin";

export interface PeerValue {
  /** 10-digit CIK, as given in `peers`. */
  cik: string;
  value: number;
}

/** A company's own metric value, e.g. a MetricResult from computeMetrics. */
export type CompanyValue =
  | { value: number; reason?: never }
  | { value: null; reason: MetricReason };

export type PercentileReason = "no_peer_values" | MetricReason;

export type PercentileResult =
  | {
      /** (rank − 1) / (n − 1) × 100, unrounded: 0 is the lowest, 100 the highest. */
      percentile: number;
      /** 1-based ascending rank; ties share the average rank. */
      rank: number;
      /** Values ranked, the company included. */
      n: number;
      reason?: never;
    }
  | { percentile: null; reason: PercentileReason };

/** Below this many same-SIC peers, the 2-digit SIC group is used (F4-1). */
const MIN_SIC4_PEERS = 5;

/** The SIC left-padded to 4 digits, or null when it isn't 1–4 digits. */
function normalizeSic(sic: string | undefined): string | null {
  return sic !== undefined && /^\d{1,4}$/.test(sic) ? sic.padStart(4, "0") : null;
}

/** F4-1: companies with the company's SIC, or its 2-digit group when fewer than 5. */
export function selectPeers(index: SicIndex, cik: string): PeerSelection {
  const sic = normalizeSic(index[cik]);
  if (sic === null) return { group: null, reason: "no_sic" };

  const others = Object.entries(index).flatMap(([other, otherSic]) => {
    const normalized = other === cik ? null : normalizeSic(otherSic);
    return normalized === null ? [] : [{ cik: other, sic: normalized }];
  });
  const sic4 = others.filter((o) => o.sic === sic).map((o) => o.cik);
  if (sic4.length >= MIN_SIC4_PEERS) {
    return { group: { level: "sic4", sic, peers: sic4, count: sic4.length } };
  }
  const sic2 = others.filter((o) => o.sic.slice(0, 2) === sic.slice(0, 2)).map((o) => o.cik);
  return { group: { level: "sic2", sic, peers: sic2, count: sic2.length } };
}

/** Each margin's numerator (F2-4: margin = numerator / revenue). */
const NUMERATORS: Readonly<Record<PeerMargin, ReportedMetric>> = {
  gross_margin: "gross_profit",
  operating_margin: "operating_income",
  net_margin: "net_income",
};

/** F4-3: each margin's peers that have a value; a peer missing an input is left out. */
export function peerMarginValues(
  frames: Frames,
  peers: readonly string[],
): Record<PeerMargin, PeerValue[]> {
  const byConcept = new Map<string, Map<number, number>>();
  const rowsOf = (concept: string): Map<number, number> => {
    let rows = byConcept.get(concept);
    if (!rows) {
      rows = new Map((frames[concept] ?? []).map((r) => [r.cik, r.val]));
      byConcept.set(concept, rows);
    }
    return rows;
  };
  // F2-1: the first concept in the list with a value wins.
  const valueOf = (metric: ReportedMetric, cik: number): number | undefined =>
    CONCEPT_LISTS[metric].map((concept) => rowsOf(concept).get(cik)).find((v) => v !== undefined);

  const result: Record<PeerMargin, PeerValue[]> = {
    gross_margin: [],
    operating_margin: [],
    net_margin: [],
  };
  for (const peer of peers) {
    const revenue = valueOf("revenue", Number(peer));
    if (revenue === undefined || revenue === 0) continue;
    for (const margin of Object.keys(NUMERATORS) as PeerMargin[]) {
      const numerator = valueOf(NUMERATORS[margin], Number(peer));
      if (numerator !== undefined) result[margin].push({ cik: peer, value: numerator / revenue });
    }
  }
  return result;
}

/** F4-2: the company's percentile among itself and its peers' values. */
export function percentileRank(
  company: CompanyValue,
  peerValues: readonly number[],
): PercentileResult {
  if (company.value === null) return { percentile: null, reason: company.reason };
  if (peerValues.length === 0) return { percentile: null, reason: "no_peer_values" };

  const value = company.value;
  const below = peerValues.filter((v) => v < value).length;
  const tied = peerValues.filter((v) => v === value).length;
  // The company and its tied peers share ranks below + 1 … below + tied + 1.
  const rank = below + 1 + tied / 2;
  const n = peerValues.length + 1;
  return { percentile: ((rank - 1) / (n - 1)) * 100, rank, n };
}
