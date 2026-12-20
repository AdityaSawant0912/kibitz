import { describe, expect, test } from "vitest";
import { START_FEN } from "@/lib/core/config";
import { parsePgn } from "@/lib/core/pgn";
import { boardFromFen, divide, majorsAndMinors, mixedness, phaseAt } from "@/lib/core/phases";
import { fixture } from "./helpers";

describe("divider", () => {
  test("board parsing", () => {
    const b = boardFromFen(START_FEN);
    expect(b.sq[0]).toBe("R");
    expect(b.sq[4]).toBe("K");
    expect(b.sq[60]).toBe("k");
    expect(majorsAndMinors(b)).toBe(14);
    expect(mixedness(b)).toBeLessThan(150);
  });
  test("start position only → all opening", () => {
    const d = divide([START_FEN]);
    expect(d).toEqual({ middlegameStartPly: undefined, endgameStartPly: undefined });
    expect(phaseAt(0, d)).toBe("opening");
  });
  test("real game has increasing phases", () => {
    const g = parsePgn(fixture("pgn", "chesscom-1-chess-blitz.pgn"));
    const fens = [g.initialFen, ...g.plies.map((p) => p.fenAfter)];
    const d = divide(fens);
    expect(d.middlegameStartPly).toBeGreaterThan(5);
    expect(d.endgameStartPly).toBeGreaterThan(d.middlegameStartPly!);
    expect(phaseAt(0, d)).toBe("opening");
    expect(phaseAt(fens.length - 1, d)).toBe("endgame");
  });
  test("bare kings endgame from move 0 drops middlegame", () => {
    const d = divide(["4k3/8/8/8/8/8/8/4K3 w - - 0 1"]);
    // backrank sparse → mid at 0, end at 0 → mid dropped (mid must be < end)
    expect(d).toEqual({ middlegameStartPly: undefined, endgameStartPly: 0 });
    expect(phaseAt(0, d)).toBe("endgame");
  });
  test("back rank sparse triggers middlegame", () => {
    // White developed: only R+K on rank 1 (+Q) → < 4 pieces.
    const d = divide([START_FEN, "rnbqkbnr/pppppppp/8/8/8/2NBBNQ1/PPPPPPPP/R3K2R w KQkq - 0 1"]);
    expect(d.middlegameStartPly).toBe(1);
  });
});
