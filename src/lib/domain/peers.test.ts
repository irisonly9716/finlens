import { describe, expect, it } from "vitest";
import {
  peerMarginValues,
  percentileRank,
  selectPeers,
  type Frames,
  type SicIndex,
} from "./peers";

// Inputs are small hand-made rows, not SEC excerpts: this PR was written without an SEC
// User-Agent, so nothing could be fetched. The rows follow the documented shapes: an SIC
// index of 10-digit CIK → SIC (as in the submissions JSON `sic` field), and frames data
// rows with a numeric `cik` and `val`. Real frames excerpts come with the frames adapter
// (docs/plans/f4-peers.md).

/** 10-digit, zero-padded CIK. */
const cik = (n: number): string => String(n).padStart(10, "0");

const COMPANY = cik(1);

describe("selectPeers", () => {
  it("F4-1: peers are the companies with the same 4-digit SIC, minus the company", () => {
    const index: SicIndex = {
      [COMPANY]: "3571",
      [cik(2)]: "3571",
      [cik(3)]: "3571",
      [cik(4)]: "3571",
      [cik(5)]: "3571",
      [cik(6)]: "3571",
      [cik(7)]: "3570",
      [cik(8)]: "7372",
    };
    expect(selectPeers(index, COMPANY)).toEqual({
      group: {
        level: "sic4",
        sic: "3571",
        peers: [cik(2), cik(3), cik(4), cik(5), cik(6)],
        count: 5,
      },
    });
  });

  it("F4-1: falls back to the 2-digit SIC group with fewer than 5 same-SIC peers", () => {
    const index: SicIndex = {
      [cik(2)]: "3571",
      [cik(3)]: "3571",
      [COMPANY]: "3571",
      [cik(4)]: "3571",
      [cik(5)]: "3571",
      [cik(6)]: "3570",
      [cik(7)]: "3577",
      [cik(8)]: "3600",
      [cik(9)]: "7372",
    };
    expect(selectPeers(index, COMPANY)).toEqual({
      group: {
        level: "sic2",
        sic: "3571",
        peers: [cik(2), cik(3), cik(4), cik(5), cik(6), cik(7)],
        count: 6,
      },
    });
  });

  it("F4-1: returns a small 2-digit group anyway, with its count", () => {
    const index: SicIndex = { [COMPANY]: "3571", [cik(2)]: "3577", [cik(3)]: "7372" };
    expect(selectPeers(index, COMPANY)).toEqual({
      group: { level: "sic2", sic: "3571", peers: [cik(2)], count: 1 },
    });
  });

  it("F4-1: a company alone in its 2-digit group has 0 peers", () => {
    const index: SicIndex = { [COMPANY]: "3571", [cik(2)]: "7372" };
    expect(selectPeers(index, COMPANY)).toEqual({
      group: { level: "sic2", sic: "3571", peers: [], count: 0 },
    });
  });

  it("F4-1: left-pads a short SIC to 4 digits, for the company and its peers", () => {
    const index: SicIndex = {
      [COMPANY]: "100",
      [cik(2)]: "100",
      [cik(3)]: "0100",
      [cik(4)]: "115",
      [cik(5)]: "1000",
    };
    expect(selectPeers(index, COMPANY)).toEqual({
      group: { level: "sic2", sic: "0100", peers: [cik(2), cik(3), cik(4)], count: 3 },
    });
  });

  it("F4-1: leaves out peers whose SIC is not 4 digits after padding", () => {
    const index: SicIndex = {
      [COMPANY]: "3571",
      [cik(2)]: "3571",
      [cik(3)]: "35710",
      [cik(4)]: "357A",
      [cik(5)]: "",
    };
    expect(selectPeers(index, COMPANY)).toEqual({
      group: { level: "sic2", sic: "3571", peers: [cik(2)], count: 1 },
    });
  });

  it("F4-1: a company missing from the index has no SIC", () => {
    expect(selectPeers({ [cik(2)]: "3571" }, COMPANY)).toEqual({
      group: null,
      reason: "no_sic",
    });
  });

  it.each(["", "35710", "357A", " 3571", "-357"])(
    'F4-1: a company with SIC "%s" has no SIC',
    (sic) => {
      expect(selectPeers({ [COMPANY]: sic, [cik(2)]: "3571" }, COMPANY)).toEqual({
        group: null,
        reason: "no_sic",
      });
    },
  );
});

describe("peerMarginValues", () => {
  // A (11): Revenues. B (12): only the second revenue concept. C (13): both revenue
  // concepts (Revenues wins), no GrossProfit. D (14): no revenue. E (15): revenue 0.
  // F (16): in no frame. G (17): only SalesRevenueNet. The company (1) is not a peer.
  const [A, B, C, D, E, F, G] = [11, 12, 13, 14, 15, 16, 17].map(cik);
  const frames: Frames = {
    Revenues: [
      { cik: 1, val: 5000 },
      { cik: 11, val: 1000 },
      { cik: 13, val: 2000 },
      { cik: 15, val: 0 },
    ],
    RevenueFromContractWithCustomerExcludingAssessedTax: [
      { cik: 12, val: 500 },
      { cik: 13, val: 9999 },
    ],
    SalesRevenueNet: [{ cik: 17, val: 100 }],
    GrossProfit: [
      { cik: 1, val: 2000 },
      { cik: 11, val: 400 },
      { cik: 12, val: 100 },
      { cik: 15, val: 10 },
    ],
    OperatingIncomeLoss: [
      { cik: 1, val: 1500 },
      { cik: 11, val: 250 },
      { cik: 12, val: 50 },
      { cik: 13, val: 500 },
      { cik: 15, val: 5 },
    ],
    NetIncomeLoss: [
      { cik: 1, val: 1000, accn: "0000320193-26-000001", entityName: "Company", end: "2025-12-31" },
      { cik: 11, val: 200 },
      { cik: 12, val: -25 },
      { cik: 13, val: 300 },
      { cik: 14, val: 7 },
      { cik: 15, val: 1 },
      { cik: 17, val: 10 },
    ],
  };
  const peers = [A, B, C, D, E, F, G];

  it("F4-3: divides by revenue from the first concept with a value, in F2-1 order", () => {
    expect(peerMarginValues(frames, peers)).toEqual({
      gross_margin: [
        { cik: A, value: 0.4 },
        { cik: B, value: 0.2 },
      ],
      operating_margin: [
        { cik: A, value: 0.25 },
        { cik: B, value: 0.1 },
        { cik: C, value: 0.25 },
      ],
      net_margin: [
        { cik: A, value: 0.2 },
        { cik: B, value: -0.05 },
        { cik: C, value: 0.15 },
        { cik: G, value: 0.1 },
      ],
    });
  });

  it("F4-3: a peer missing gross profit is left out of gross margin only", () => {
    const result = peerMarginValues(frames, [C]);
    expect(result.gross_margin).toEqual([]);
    expect(result.operating_margin).toEqual([{ cik: C, value: 0.25 }]);
    expect(result.net_margin).toEqual([{ cik: C, value: 0.15 }]);
  });

  it("F4-3: a peer without revenue, or with revenue 0, is left out of every margin", () => {
    expect(peerMarginValues(frames, [D, E, F])).toEqual({
      gross_margin: [],
      operating_margin: [],
      net_margin: [],
    });
  });

  it("F4-3: returns only the given peers, in their order", () => {
    expect(peerMarginValues(frames, [C, A]).operating_margin).toEqual([
      { cik: C, value: 0.25 },
      { cik: A, value: 0.25 },
    ]);
  });

  it("F4-3: a missing frame adds no values for its metric", () => {
    const withoutGrossProfit: Frames = { ...frames, GrossProfit: undefined };
    const result = peerMarginValues(withoutGrossProfit, [A]);
    expect(result.gross_margin).toEqual([]);
    expect(result.net_margin).toEqual([{ cik: A, value: 0.2 }]);
    expect(peerMarginValues({}, peers)).toEqual({
      gross_margin: [],
      operating_margin: [],
      net_margin: [],
    });
  });
});

describe("percentileRank", () => {
  it("F4-2: ties share the average rank", () => {
    expect(percentileRank({ value: 0.3 }, [0.1, 0.3])).toEqual({
      percentile: 75,
      rank: 2.5,
      n: 3,
    });
  });

  it("F4-2: the lowest value is the 0th percentile and the highest the 100th", () => {
    expect(percentileRank({ value: 0.05 }, [0.1, 0.2, 0.3])).toEqual({
      percentile: 0,
      rank: 1,
      n: 4,
    });
    expect(percentileRank({ value: 0.4 }, [0.1, 0.2, 0.3])).toEqual({
      percentile: 100,
      rank: 4,
      n: 4,
    });
  });

  it("F4-2: n counts the company, and the percentile is (rank − 1) / (n − 1) × 100", () => {
    const result = percentileRank({ value: 0.2 }, [0.4, 0.1, 0.3]);
    expect(result).toMatchObject({ rank: 2, n: 4 });
    expect(result.percentile).toBeCloseTo(100 / 3, 10);
  });

  it("F4-2: a company tied with every peer is the 50th percentile", () => {
    expect(percentileRank({ value: 0.3 }, [0.3, 0.3])).toEqual({
      percentile: 50,
      rank: 2,
      n: 3,
    });
  });

  it("F4-2: ranks negative margins below positive ones", () => {
    expect(percentileRank({ value: -0.05 }, [0.1, -0.2])).toEqual({
      percentile: 50,
      rank: 2,
      n: 3,
    });
  });

  it("F4-2: with no peer values, the percentile is null with no_peer_values", () => {
    expect(percentileRank({ value: 0.3 }, [])).toEqual({
      percentile: null,
      reason: "no_peer_values",
    });
  });

  it("F4-2: a company without a value is null with the company's own reason", () => {
    expect(percentileRank({ value: null, reason: "missing_input:gross_profit" }, [0.1])).toEqual({
      percentile: null,
      reason: "missing_input:gross_profit",
    });
    expect(percentileRank({ value: null, reason: "zero_denominator:revenue" }, [])).toEqual({
      percentile: null,
      reason: "zero_denominator:revenue",
    });
  });
});
