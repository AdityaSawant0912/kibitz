import { describe, expect, test } from "vitest";
import { START_FEN } from "@/lib/core/config";
import {
  chesscomIdFromUrl,
  gameFromFen,
  hashString,
  parseClock,
  parsePgn,
  PgnError,
  splitPgn,
  terminationOf,
  timeClassOf,
  validateFen,
} from "@/lib/core/pgn";
import { fixture } from "./helpers";

describe("parsePgn", () => {
  test("chess.com blitz with clocks", () => {
    const g = parsePgn(fixture("pgn", "chesscom-1-chess-blitz.pgn"), { id: "186466981288" });
    expect(g.id).toBe("186466981288");
    expect(g.white.name).toBe("Hikaru");
    expect(g.white.rating).toBe(3455);
    expect(g.result).toBe("1-0");
    expect(g.termination).toBe("checkmate");
    expect(g.timeClass).toBe("blitz");
    expect(g.eco).toBe("A45");
    expect(g.initialFen).toBe(START_FEN);
    expect(g.plies.length).toBeGreaterThan(40);
    expect(g.plies[0]).toMatchObject({ index: 0, san: "d4", uci: "d2d4", clockMs: 180000 });
    expect(g.plies[2].clockMs).toBe(178700);
    expect(g.plies.every((p) => p.clockMs !== undefined)).toBe(true);
    expect(g.endTime).toBe(Date.parse("2026-11-03T15:19:20Z") / 1000);
    for (let i = 1; i < g.plies.length; i++)
      expect(g.plies[i].fenBefore).toBe(g.plies[i - 1].fenAfter);
  });

  test("all chess.com standard fixtures parse", () => {
    for (const f of [
      "chesscom-2-chess-bullet.pgn",
      "chesscom-3-chess-blitz.pgn",
      "chesscom-5-chess-rapid.pgn",
    ]) {
      const g = parsePgn(fixture("pgn", f));
      expect(g.plies.length).toBeGreaterThan(0);
      expect(g.id.startsWith("pgn-")).toBe(true); // Link header is a uuid, not numeric
    }
  });

  test("chess960 rejected", () => {
    expect(() => parsePgn(fixture("pgn", "chesscom-4-chess960-blitz.pgn"))).toThrow(PgnError);
  });

  test("comments, variations, NAGs, annotations ignored", () => {
    const g = parsePgn(fixture("pgn", "annotated.pgn"));
    expect(g.plies.map((p) => p.san)).toEqual([
      "e4",
      "c5",
      "Nf3",
      "d6",
      "d4",
      "cxd4",
      "Nxd4",
      "Nf6",
      "Nc3",
      "a6",
    ]);
    expect(g.result).toBe("1/2-1/2");
    expect(g.black.rating).toBeUndefined();
    expect(g.timeClass).toBe("blitz");
  });

  test("SetUp/FEN start and promotion", () => {
    const g = parsePgn(fixture("pgn", "from-fen.pgn"));
    expect(g.initialFen).toBe("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
    expect(g.plies[0]).toMatchObject({ san: "a8=Q+", uci: "a7a8q" });
    expect(g.result).toBe("*");
  });

  test("castling and en passant", () => {
    const g = parsePgn(fixture("pgn", "special-moves.pgn"));
    expect(g.plies[4]).toMatchObject({ san: "exd6", uci: "e5d6" });
    expect(g.plies.at(-1)).toMatchObject({ san: "O-O", uci: "e1g1" });
  });

  test("checkmate game", () => {
    const g = parsePgn(fixture("pgn", "scholars-mate.pgn"));
    expect(g.plies.at(-1)?.san).toBe("Qxf7#");
    expect(g.id).toBe(parsePgn(fixture("pgn", "scholars-mate.pgn")).id);
  });

  test("errors", () => {
    expect(() => parsePgn("")).toThrow(/empty/);
    expect(() => parsePgn("   \n ")).toThrow(PgnError);
    expect(() => parsePgn(fixture("pgn", "illegal.pgn"))).toThrow(/Illegal move "Qxh8" at ply 5/);
    expect(() => parsePgn("x".repeat(1_000_001))).toThrow(/too large/);
    expect(() => parsePgn('[FEN "garbage"]\n\n1. e4')).toThrow(/Invalid FEN/);
  });

  test("bare movetext, no headers, 0-move game", () => {
    expect(parsePgn("1. e4 e5 *").plies).toHaveLength(2);
    expect(parsePgn('[Event "x"]\n\n*').plies).toHaveLength(0);
  });
});

describe("splitPgn", () => {
  test("multi-game file", () => {
    const games = splitPgn(fixture("pgn", "multi.pgn"));
    expect(games).toHaveLength(3);
    expect(parsePgn(games[1]).result).toBe("0-1");
    expect(parsePgn(games[2]).plies).toHaveLength(1);
  });
  test("single game and CRLF", () => {
    expect(splitPgn(fixture("pgn", "scholars-mate.pgn").replace(/\n/g, "\r\n"))).toHaveLength(1);
    expect(splitPgn("")).toHaveLength(0);
  });
});

describe("helpers", () => {
  test("parseClock", () => {
    expect(parseClock("[%clk 0:03:00]")).toBe(180000);
    expect(parseClock("[%clk 1:00:00.5]")).toBe(3600500);
    expect(parseClock("[%clk 0:09.4]")).toBe(9400);
    expect(parseClock("no clock")).toBeUndefined();
  });
  test("timeClassOf", () => {
    expect(timeClassOf("60")).toBe("bullet");
    expect(timeClassOf("120+1")).toBe("bullet");
    expect(timeClassOf("180+2")).toBe("blitz");
    expect(timeClassOf("600")).toBe("rapid");
    expect(timeClassOf("1/86400")).toBe("daily");
    expect(timeClassOf("-")).toBeUndefined();
    expect(timeClassOf(undefined)).toBeUndefined();
  });
  test("terminationOf", () => {
    expect(terminationOf("Hikaru won by resignation")).toBe("resignation");
    expect(terminationOf("X won on time")).toBe("timeout");
    expect(terminationOf("Game drawn by agreement")).toBe("agreement");
    expect(terminationOf("Game drawn by repetition")).toBe("repetition");
    expect(terminationOf(undefined)).toBeUndefined();
  });
  test("chesscomIdFromUrl", () => {
    expect(chesscomIdFromUrl("https://www.chess.com/game/live/123456789")).toBe("123456789");
    expect(chesscomIdFromUrl("https://www.chess.com/game/daily/42")).toBe("daily-42");
    expect(chesscomIdFromUrl("https://www.chess.com/live/game/77")).toBe("77");
    expect(chesscomIdFromUrl("https://www.chess.com/game/live/5c6ab08b-d799")).toBeUndefined();
  });
  test("hash stable and distinct", () => {
    expect(hashString("abc")).toBe(hashString("abc"));
    expect(hashString("abc")).not.toBe(hashString("abd"));
  });
  test("fen", () => {
    expect(validateFen(START_FEN)).toBe(START_FEN);
    expect(() => validateFen("nope")).toThrow(PgnError);
    expect(gameFromFen(START_FEN).plies).toHaveLength(0);
  });
});

describe("review regressions (phase 1)", () => {
  test("stray and unmatched braces/parens do not hang", { timeout: 2000 }, () => {
    expect(parsePgn("1. e4 } e5 2. Nf3 *").plies).toHaveLength(3);
    expect(parsePgn("1. e4 e5 {unterminated").plies).toHaveLength(2);
    expect(parsePgn("1. e4 ; comment ( with paren\ne5 *").plies).toHaveLength(2);
    expect(parsePgn("1. e4 ) e5 (2. d4 *").plies).toHaveLength(2);
  });
  test("%clk inside a variation is ignored", () => {
    const g = parsePgn(
      "1. e4 {[%clk 0:01:00]} (1. d4 {[%clk 0:00:10]}) 1... e5 {[%clk 0:00:59]} *",
    );
    expect(g.plies.map((p) => p.clockMs)).toEqual([60000, 59000]);
  });
  test("multi-game string to parsePgn is rejected", () => {
    expect(() => parsePgn(fixture("pgn", "multi.pgn"))).toThrow(/Multiple games/);
  });
  test("termination ignores usernames", () => {
    expect(terminationOf("TimeTraveler won by abandonment")).toBe("abandoned");
    expect(terminationOf("Resigner99 won on time")).toBe("timeout");
    expect(terminationOf("Game drawn by timeout vs insufficient material")).toBe("insufficient");
  });
  test("chess.com host anchored", () => {
    expect(chesscomIdFromUrl("https://evilchess.com/live/123")).toBeUndefined();
    expect(chesscomIdFromUrl("https://chess.com/game/live/123")).toBe("123");
  });
  test("size limit counts bytes", () => {
    expect(() => parsePgn("é".repeat(600_000))).toThrow(/too large/);
  });
});

test("book: custom start position has no book and no left-book marker", async () => {
  const { matchBook } = await import("@/lib/core/book");
  const { parsePgn } = await import("@/lib/core/pgn");
  const g = parsePgn('[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 Kd7 *');
  const r = matchBook(g, {});
  expect(r.leftBookAtPly).toBeUndefined();
  expect(r.bookPlies.every((b) => !b)).toBe(true);
});

test("game url: only chess.com game links are kept from [Link]", async () => {
  const { parsePgn } = await import("@/lib/core/pgn");
  const evil = parsePgn('[Link "https://evil.example/game/live/1"]\n\n1. e4 *');
  expect(evil.url).toBeUndefined();
  const ok = parsePgn('[Link "https://www.chess.com/game/live/123"]\n\n1. e4 *');
  expect(ok.url).toBe("https://www.chess.com/game/live/123");
});

test("toPgn round-trips moves, players, result and clocks", async () => {
  const { parsePgn, toPgn } = await import("@/lib/core/pgn");
  const src =
    '[White "Ann"]\n[Black "Bob"]\n[Result "1-0"]\n[TimeControl "180"]\n\n1. e4 {[%clk 0:02:59.1]} e5 {[%clk 0:02:58]} 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0';
  const g = parsePgn(src);
  const out = toPgn(g);
  expect(out).toContain('[White "Ann"]');
  expect(out).toContain("1. e4 {[%clk 0:02:59.1]} e5");
  const back = parsePgn(out);
  expect(back.plies.map((p) => p.san)).toEqual(g.plies.map((p) => p.san));
  expect(back.result).toBe("1-0");
  expect(back.plies[0].clockMs).toBe(g.plies[0].clockMs);
  // Black to move from a FEN: "1..." numbering and SetUp/FEN tags.
  const f = parsePgn('[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 b - - 0 1"]\n\n1... Kd7 2. e4 *');
  const fo = toPgn(f);
  expect(fo).toContain("1... Kd7 2. e4 *");
  expect(parsePgn(fo).plies).toHaveLength(2);
});
