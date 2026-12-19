import { describe, expect, test } from "vitest";
import * as fc from "fast-check";
import { CONFIG } from "@/lib/core/config";
import {
  clampCp,
  lineCp,
  forMover,
  lineWinPct,
  positionCp,
  positionWinPct,
  sideToMove,
  toEp,
  winPctFromCp,
} from "@/lib/core/winpct";

describe("winPctFromCp", () => {
  test("even is 50", () => expect(winPctFromCp(0)).toBe(50));
  test("symmetric", () => expect(winPctFromCp(300) + winPctFromCp(-300)).toBeCloseTo(100, 10));
  test("known value (Lichess: +100cp ≈ 59.1%)", () =>
    expect(winPctFromCp(100)).toBeCloseTo(59.1, 1));
  test("clamped", () => {
    expect(clampCp(5000)).toBe(CONFIG.CP_CLAMP);
    expect(winPctFromCp(20000)).toBe(winPctFromCp(CONFIG.CP_CLAMP));
    expect(Number.isFinite(winPctFromCp(Number.MAX_SAFE_INTEGER))).toBe(true);
  });
  test("monotonic and bounded", () =>
    fc.assert(
      fc.property(
        fc.integer({ min: -3000, max: 3000 }),
        fc.integer({ min: 0, max: 500 }),
        (cp, d) => {
          const a = winPctFromCp(cp);
          const b = winPctFromCp(cp + d);
          return a >= 0 && a <= 100 && b >= a;
        },
      ),
    ));
});

describe("lines and positions", () => {
  test("mate maps to extremes", () => {
    expect(lineWinPct({ multipv: 1, depth: 10, mate: 3, pv: [] })).toBe(
      winPctFromCp(CONFIG.CP_CLAMP),
    );
    expect(lineWinPct({ multipv: 1, depth: 10, mate: -2, pv: [] })).toBe(
      winPctFromCp(-CONFIG.CP_CLAMP),
    );
  });
  test("lineCp", () => {
    expect(lineCp({ multipv: 1, depth: 1, scoreCp: -42, pv: [] })).toBe(-42);
    expect(lineCp({ multipv: 1, depth: 1, mate: 0, pv: [] })).toBe(0); // documented: needs `terminal`
  });
  test("terminal positions", () => {
    const base = { ply: 0, lines: [], legalMoveCount: 0 };
    expect(
      positionWinPct({ ...base, fen: "k7/8/8/8/8/8/8/K7 w - - 0 1", terminal: "checkmate" }),
    ).toBe(0);
    expect(
      positionWinPct({ ...base, fen: "k7/8/8/8/8/8/8/K7 b - - 0 1", terminal: "checkmate" }),
    ).toBe(100);
    expect(
      positionWinPct({ ...base, fen: "k7/8/8/8/8/8/8/K7 b - - 0 1", terminal: "stalemate" }),
    ).toBe(50);
    expect(positionCp({ ...base, fen: "k7/8/8/8/8/8/8/K7 b - - 0 1", terminal: "checkmate" })).toBe(
      10000,
    );
  });
  test("no lines → 50", () =>
    expect(positionWinPct({ fen: "x w", ply: 0, lines: [], legalMoveCount: 20 })).toBe(50));
  test("perspective helpers", () => {
    expect(sideToMove("8/8/8/8/8/8/8/8 b - - 0 1")).toBe("b");
    expect(forMover(70, "w")).toBe(70);
    expect(forMover(70, "b")).toBe(30);
    expect(toEp(70)).toBe(0.7);
  });
});
