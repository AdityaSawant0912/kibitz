import { describe, expect, test } from "vitest";
import * as fc from "fast-check";
import { bandLabel, classify, type PlyContext } from "@/lib/core/classify";
import { CONFIG } from "@/lib/core/config";
import type { Label } from "@/lib/core/types";

const base: PlyContext = {
  ply: 20,
  forced: false,
  book: false,
  epBest: 0.55,
  epAfter: 0.55,
  playedIsBest: false,
  sacrifice: false,
  promotion: false,
  recapture: false,
  degraded: false,
};
const c = (o: Partial<PlyContext>) => classify({ ...base, ...o }).label;

describe("bands", () => {
  test("boundaries (≤ inclusive)", () => {
    expect(bandLabel(0, false)).toBe("best");
    expect(bandLabel(CONFIG.BEST_MAX_LOSS - 1e-9, false)).toBe("best");
    expect(bandLabel(CONFIG.BEST_MAX_LOSS, false)).toBe("excellent");
    expect(bandLabel(CONFIG.EXCELLENT_MAX_LOSS, false)).toBe("excellent");
    expect(bandLabel(CONFIG.GOOD_MAX_LOSS, false)).toBe("good");
    expect(bandLabel(CONFIG.INACCURACY_MAX_LOSS, false)).toBe("inaccuracy");
    expect(bandLabel(CONFIG.MISTAKE_MAX_LOSS, false)).toBe("mistake");
    expect(bandLabel(CONFIG.MISTAKE_MAX_LOSS + 1e-9, false)).toBe("blunder");
    expect(bandLabel(0.5, true)).toBe("best"); // engine's own move is always best
  });
  test("labels never better as loss grows", () => {
    const rank: Label[] = ["best", "excellent", "good", "inaccuracy", "mistake", "blunder"];
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (a, b) => {
          const [lo, hi] = a < b ? [a, b] : [b, a];
          return rank.indexOf(bandLabel(lo, false)) <= rank.indexOf(bandLabel(hi, false));
        },
      ),
    );
  });
});

describe("special labels", () => {
  test("forced beats everything; book next", () => {
    expect(c({ forced: true, book: true, sacrifice: true, epAfter: 0.1 })).toBe("forced");
    expect(c({ book: true, epAfter: 0.1 })).toBe("book");
  });
  test("brilliant: sound sacrifice", () => {
    expect(c({ sacrifice: true, playedIsBest: true })).toBe("brilliant");
    expect(c({ sacrifice: true, playedIsBest: true, ply: CONFIG.BRILLIANT_MIN_PLY - 1 })).not.toBe(
      "brilliant",
    );
    expect(c({ sacrifice: true, playedIsBest: true, promotion: true })).not.toBe("brilliant");
    expect(c({ sacrifice: true, epBest: 0.95, epAfter: 0.95, playedIsBest: true })).not.toBe(
      "brilliant",
    );
    expect(c({ sacrifice: true, epBest: 0.45, epAfter: 0.45, playedIsBest: true })).not.toBe(
      "brilliant",
    );
    expect(c({ sacrifice: true, epAfter: base.epBest - 0.03 })).not.toBe("brilliant"); // good, not best/excellent
    expect(c({ sacrifice: true, playedIsBest: true, degraded: true })).toBe("good");
  });
  test("great: only move (big gap AND changes the likely result)", () => {
    const g = (o: Partial<PlyContext>) => c({ playedIsBest: true, ...o });
    expect(g({ epBest: 0.75, epAfter: 0.75, epPv2: 0.5 })).toBe("great"); // only move keeping the win
    expect(g({ epBest: 0.75, epAfter: 0.75, epPv2: 0.75 - CONFIG.GREAT_GAP + 0.01 })).toBe("best"); // gap too small
    expect(g({ epBest: 0.5, epAfter: 0.5, epPv2: 0.2 })).toBe("great"); // only move holding the draw
    expect(g({ epBest: 0.9, epAfter: 0.9, epPv2: 0.7 })).toBe("best"); // alternative still wins
    expect(g({ epBest: 0.55, epAfter: 0.55, epPv2: 0.35 })).toBe("best"); // both drawish
    expect(g({ epBest: 0.97, epAfter: 0.97, epPv2: 0.2 })).toBe("best"); // already crushing
    expect(g({ recapture: true, epBest: 0.75, epAfter: 0.75, epPv2: 0.1 })).toBe("best"); // recaptures never Great
    expect(g({ promotion: true, epBest: 0.75, epAfter: 0.75, epPv2: 0.1 })).toBe("best"); // promotions never Great
    expect(g({ degraded: true, epBest: 0.75, epAfter: 0.75, epPv2: 0.1 })).toBe("good");
  });
  test("great: turning point", () => {
    expect(
      c({ playedIsBest: true, epPrevMover: 0.3, epBest: 0.5, epAfter: 0.5, oppPrevLoss: 0.15 }),
    ).toBe("great");
    expect(
      c({ playedIsBest: true, epPrevMover: 0.3, epBest: 0.5, epAfter: 0.5, oppPrevLoss: 0.25 }),
    ).toBe("best");
    expect(
      c({ playedIsBest: true, epPrevMover: 0.5, epBest: 0.72, epAfter: 0.72, oppPrevLoss: 0.15 }),
    ).toBe("great");
  });
  test("miss replaces inaccuracy/mistake, never blunder", () => {
    const opp = { oppPrevLoss: 0.25, epBest: 0.85 };
    expect(c({ ...opp, epAfter: 0.85 - 0.12 })).toBe("miss");
    expect(c({ ...opp, epAfter: 0.85 - 0.18 })).toBe("miss");
    expect(c({ ...opp, epAfter: 0.85 - 0.3 })).toBe("blunder");
    expect(c({ ...opp, epAfter: 0.85 - 0.06 })).toBe("inaccuracy"); // loss < MISS_MIN_LOSS: stays a band
    expect(c({ oppPrevLoss: 0.05, epBest: 0.85, epAfter: 0.73 })).toBe("mistake");
    expect(c({ oppPrevLoss: 0.25, epBest: 0.7, epAfter: 0.58 })).toBe("mistake");
  });
  test("mate for mover kept → not blunder", () => {
    expect(c({ epBest: 1, epAfter: 1 })).toBe("best");
  });
});

describe("sacrifice needs an alternative", async () => {
  const { isSacrifice } = await import("@/lib/core/sacrifice");
  // White queen takes a defended pawn: Qxd5 exd5 loses the queen.
  const fen = "4k3/8/4p3/3p4/8/8/8/3QK3 w - - 0 1";
  test("no alternative → not a sacrifice", () => {
    expect(isSacrifice(fen, ["d1d5", "e6d5"], undefined, "w")).toBe(false);
  });
  test("alternative loses nothing → sacrifice", () => {
    expect(isSacrifice(fen, ["d1d5", "e6d5"], ["e1e2"], "w")).toBe(true);
  });
});
