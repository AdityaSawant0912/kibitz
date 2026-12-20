// Golden fixtures (spec §12): frozen engine evals → expected labels. Reasoning for the
// Brilliant / Great / Miss cases is in tests/fixtures/README.md.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import type { OpeningIndex } from "@/lib/core/book";
import { parsePgn } from "@/lib/core/pgn";
import { buildReview } from "@/lib/core/review";
import type { GameReview, Label } from "@/lib/core/types";
import { fixture } from "./helpers";

const openings: OpeningIndex = JSON.parse(readFileSync("public/data/openings.json", "utf8"));

function review(name: string): GameReview {
  const game = parsePgn(fixture("pgn", `${name}.pgn`));
  const { evals, depth, multipv } = JSON.parse(fixture("evals", `${name}.json`));
  return buildReview({
    game,
    evals,
    engine: { name: "SF", version: "golden" },
    settings: { depth, multipv },
    openings,
    now: 0,
  });
}

interface Golden {
  labels: Record<number, Label | `not ${Label}`>;
  opening?: { eco: string; leftBookAtPly?: number };
  phases?: GameReview["phaseBoundaries"];
  better?: "w" | "b";
}

const GOLDEN: Record<string, Golden> = {
  "scholars-mate": { labels: { 5: "blunder", 6: "best" }, better: "w" },
  "fools-mate": { labels: { 2: "book", 3: "book" }, opening: { eco: "A00" }, better: "b" },
  blunderfest: {
    labels: { 6: "mistake", 8: "blunder", 9: "great" },
    opening: { eco: "C50", leftBookAtPly: 6 },
    better: "b",
  },
  "opera-game": {
    labels: {
      24: "brilliant",
      30: "brilliant",
      31: "forced",
      26: "great",
      17: "mistake",
      32: "best",
    },
    opening: { eco: "C41", leftBookAtPly: 7 },
    phases: { middlegameStartPly: 17, endgameStartPly: 32 },
    better: "w",
  },
  "greek-gift": {
    labels: { 14: "brilliant", 16: "great", 11: "blunder", 15: "not brilliant" },
    opening: { eco: "C11" },
    better: "w",
  },
  "miss-trap": { labels: { 10: "great", 11: "blunder" }, better: "w" },
  "chesscom-1-chess-blitz": {
    labels: { 0: "book", 1: "book", 117: "forced" },
    opening: { eco: "A45", leftBookAtPly: 4 },
  },
  "chesscom-2-chess-bullet": {
    labels: { 61: "blunder", 64: "blunder" },
    opening: { eco: "E90" },
    better: "b",
  },
  "chesscom-5-chess-rapid": {
    labels: { 26: "blunder", 28: "forced" },
    opening: { eco: "D01" },
    better: "b",
  },
  "chesscom-6-chess-timeout": {
    labels: { 31: "blunder", 37: "forced", 120: "not great" }, // promotion is never Great
    opening: { eco: "B50" },
    phases: { middlegameStartPly: 24, endgameStartPly: 38 },
  },
  "chesscom-7-brilliant-rxf1": { labels: { 87: "best", 83: "great" } }, // exchange "sac" loses less than the alternative
  "chesscom-8-brilliant-kg8": { labels: { 73: "not brilliant" } }, // piece falls whatever the king does
  "chesscom-9-miss": { labels: { 40: "mistake", 41: "miss", 49: "miss" } },
};

describe.each(Object.entries(GOLDEN))("golden %s", (name, g) => {
  const r = review(name);
  test("labels", () => {
    for (const [ply, want] of Object.entries(g.labels)) {
      const got = r.moves[Number(ply)].label;
      if (want.startsWith("not ")) expect(got, `ply ${ply}`).not.toBe(want.slice(4));
      else expect(got, `ply ${ply} ${r.moves[Number(ply)].san}`).toBe(want);
    }
  });
  test("summary", () => {
    if (g.opening) {
      expect(r.opening?.eco).toBe(g.opening.eco);
      if ("leftBookAtPly" in g.opening)
        expect(r.opening?.leftBookAtPly).toBe(g.opening.leftBookAtPly);
    }
    if (g.phases) expect(r.phaseBoundaries).toEqual(g.phases);
    if (g.better) {
      const o = g.better === "w" ? "b" : "w";
      expect(r.summary[g.better].accuracy!).toBeGreaterThan(r.summary[o].accuracy!);
    }
    for (const c of ["w", "b"] as const) {
      const s = r.summary[c];
      expect(s.accuracy).toBeGreaterThanOrEqual(0);
      expect(s.accuracy).toBeLessThanOrEqual(100);
      expect(Number.isFinite(s.acpl)).toBe(true);
      for (const v of Object.values(s.accuracyByPhase)) expect(v).toBeGreaterThanOrEqual(0);
    }
    expect(r.moves).toHaveLength(r.winPcts.length - 1);
  });
  test("deterministic", () => {
    expect(review(name)).toEqual(r);
  });
});

test("no brilliant/great/miss inflation across golden set", () => {
  const all = Object.keys(GOLDEN).flatMap((n) => review(n).moves);
  const share = (l: Label) => all.filter((m) => m.label === l).length / all.length;
  expect(share("brilliant")).toBeLessThan(0.01);
  expect(share("great")).toBeLessThan(0.05);
  expect(share("miss")).toBeLessThan(0.02);
});

test("side with no scored moves gets no accuracy / ACPL / rating", () => {
  const game = parsePgn(fixture("pgn", "fools-mate.pgn"));
  const { evals } = JSON.parse(fixture("evals", "fools-mate.json"));
  // Drop to one move: Black has nothing scored.
  const one = { ...game, plies: game.plies.slice(0, 1) };
  const r = buildReview({
    game: one,
    evals: evals.slice(0, 2),
    engine: { name: "SF", version: "g" },
    settings: { depth: 14, multipv: 2 },
    now: 0,
  });
  expect(r.summary.b.accuracy).toBeUndefined();
  expect(r.summary.b.acpl).toBeUndefined();
  expect(r.summary.b.estimatedRating).toBeUndefined();
  expect(r.summary.w.accuracy).toBeDefined();
});
