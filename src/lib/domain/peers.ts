// F4 peer comparison: peers by SIC code (F4-1), each peer's margins from XBRL frames
// rows (F4-3), and the company's rank-based percentile among them (F4-2). Margins only
// (gross, operating, net); debt-to-equity is out of scope (docs/plans/f4-peers.md).
// Pure; no I/O.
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

/** F4-1: companies with the company's SIC, or its 2-digit group when fewer than 5. */
export function selectPeers(index: SicIndex, cik: string): PeerSelection {
  void index;
  void cik;
  throw new Error("not implemented: F4");
}

/** F4-3: each margin's peers that have a value; a peer missing an input is left out. */
export function peerMarginValues(
  frames: Frames,
  peers: readonly string[],
): Record<PeerMargin, PeerValue[]> {
  void frames;
  void peers;
  throw new Error("not implemented: F4");
}

/** F4-2: the company's percentile among itself and its peers' values. */
export function percentileRank(
  company: CompanyValue,
  peerValues: readonly number[],
): PercentileResult {
  void company;
  void peerValues;
  throw new Error("not implemented: F4");
}
