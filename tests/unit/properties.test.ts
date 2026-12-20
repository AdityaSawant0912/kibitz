// Plan phase 3 task 8: cross-module properties.
import * as fc from "fast-check";
import { expect, test } from "vitest";
import { classify } from "@/lib/core/classify";
import type { EngineLine, PositionEval } from "@/lib/core/types";
import { forMover, positionWinPct, toEp } from "@/lib/core/winpct";

const pe = (fen: string, line: Partial<EngineLine>): PositionEval => ({
  fen,
  ply: 0,
  legalMoveCount: 20,
  lines: [{ multipv: 1, depth: 16, pv: [], ...line }],
});
const W = "8/8/8/8/8/8/8/K6k w - - 0 1";
const B = "8/8/8/8/8/8/8/K6k b - - 0 1";

test("EP always in [0,1] for any eval, either side", () =>
  fc.assert(
    fc.property(
      fc.oneof(
        fc.record({ scoreCp: fc.integer({ min: -100000, max: 100000 }) }),
        fc.record({ mate: fc.integer({ min: -60, max: 60 }) }),
      ),
      fc.boolean(),
      fc.constantFrom("w" as const, "b" as const),
      (line, white, color) => {
        const ep = toEp(forMover(positionWinPct(pe(white ? W : B, line)), color));
        expect(ep).toBeGreaterThanOrEqual(0);
        expect(ep).toBeLessThanOrEqual(1);
      },
    ),
  ));

test("keeping a forced mate is never a Blunder (whatever its length)", () =>
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 40 }),
      fc.integer({ min: 1, max: 40 }),
      fc.boolean(),
      (n, m, white) => {
        // White to move with mate in n; after the move (black to move) white still mates in m.
        const sign = white ? 1 : -1;
        const color = white ? "w" : "b";
        const epBest = toEp(forMover(positionWinPct(pe(white ? W : B, { mate: sign * n })), color));
        const epAfter = toEp(
          forMover(positionWinPct(pe(white ? B : W, { mate: sign * m })), color),
        );
        const { label } = classify({
          ply: 30,
          forced: false,
          book: false,
          epBest,
          epAfter,
          playedIsBest: false,
          sacrifice: false,
          promotion: false,
          recapture: false,
          degraded: false,
        });
        expect(label).not.toBe("blunder");
      },
    ),
  ));

test("throwing away a mate for a losing position is a Blunder", () => {
  const epBest = toEp(forMover(positionWinPct(pe(W, { mate: 3 })), "w"));
  const epAfter = toEp(forMover(positionWinPct(pe(B, { scoreCp: -300 })), "w"));
  const { label } = classify({
    ply: 30,
    forced: false,
    book: false,
    epBest,
    epAfter,
    playedIsBest: false,
    sacrifice: false,
    promotion: false,
    recapture: false,
    degraded: false,
  });
  expect(label).toBe("blunder");
});
