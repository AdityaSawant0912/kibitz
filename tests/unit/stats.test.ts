import { describe, expect, test } from "vitest";
import type { Color, GameResult, GameReview, Label, MoveReview, Phase } from "@/lib/core/types";
import type { GameRow } from "@/lib/db";
import {
  bestWorst,
  clockBuckets,
  collect,
  filterGames,
  labelDistribution,
  openings,
  phaseWeakness,
  summarize,
  trend,
} from "@/lib/stats";

let seq = 0;
type M = [Color, Label, Phase, number?]; // color, label, phase, clockMs
function row(o: {
  white?: string;
  black?: string;
  result?: GameResult;
  end?: number;
  tc?: "blitz" | "rapid";
  rated?: boolean;
  acc?: [number | undefined, number | undefined];
  phaseAcc?: Partial<Record<Phase, number>>;
  moves?: M[];
  opening?: string;
  createdAt?: number;
  id?: string;
}): { game: GameRow; review: GameReview } {
  const id = o.id ?? `g${++seq}`;
  const moves: MoveReview[] = (o.moves ?? []).map(([color, label, phase, clockMs], i) => ({
    ply: i,
    color,
    san: "x",
    uci: "a2a3",
    label,
    phase,
    clockMs,
    timeSpentMs: clockMs === undefined ? undefined : 0,
    epBefore: 0.5,
    epAfter: 0.5,
    epLoss: 0,
    accuracy: 100,
  }));
  const sum = (a?: number) => ({
    accuracy: a,
    accuracyByPhase: o.phaseAcc ?? {},
    counts: {} as never,
  });
  return {
    game: {
      id,
      endTime: o.end ?? 1000,
      addedAt: 0,
      game: {
        id,
        source: "chesscom",
        white: { name: o.white ?? "Me" },
        black: { name: o.black ?? "Opp" },
        result: o.result ?? "1-0",
        endTime: o.end ?? 1000,
        initialFen: "",
        plies: [],
      },
      summary: { timeClass: o.tc ?? "blitz", rated: o.rated ?? true } as never,
    },
    review: {
      schemaVersion: 1,
      classifierVersion: 1,
      gameId: id,
      engine: {} as never,
      settingsHash: "",
      createdAt: o.createdAt ?? 0,
      moves,
      winPcts: [],
      summary: { w: sum(o.acc?.[0]), b: sum(o.acc?.[1]) },
      phaseBoundaries: {},
      keyMoments: [],
      opening: o.opening ? { name: o.opening } : undefined,
    },
  };
}

describe("collect", () => {
  test("matches player case-insensitively, picks colour/outcome, skips others and unfinished", () => {
    const gs = collect(
      [
        row({ white: "ME", result: "1-0", acc: [90, 50] }),
        row({ white: "x", black: "me", result: "1-0", acc: [80, 70] }),
        row({ white: "x", black: "y" }),
        row({ result: "*" }),
      ],
      "Me",
    );
    expect(gs.map((g) => [g.color, g.outcome, g.accuracy])).toEqual([
      ["w", "win", 90],
      ["b", "loss", 70],
    ]);
  });
  test("newest review per game wins; sorted by time", () => {
    const gs = collect(
      [
        row({ id: "a", end: 5, acc: [10, 0], createdAt: 1 }),
        row({ id: "a", end: 5, acc: [99, 0], createdAt: 2 }),
        row({ id: "b", end: 1, acc: [50, 0] }),
      ],
      "me",
    );
    expect(gs.map((g) => [g.id, g.accuracy])).toEqual([
      ["b", 50],
      ["a", 99],
    ]);
  });
});

describe("filters", () => {
  const day = (s: string) => new Date(s).getTime() / 1000; // local time
  const gs = collect(
    [
      row({ end: day("2026-03-01T00:00:00"), tc: "rapid", rated: false }),
      row({ end: day("2026-03-01T23:59:59"), black: "me", white: "o", result: "1/2-1/2" }),
      row({ end: day("2026-03-02T00:00:00"), result: "0-1" }),
    ],
    "me",
  );
  test("date range is inclusive local calendar days", () => {
    expect(filterGames(gs, { from: "2026-03-01", to: "2026-03-01" })).toHaveLength(2);
    expect(filterGames(gs, { from: "2026-03-02" })).toHaveLength(1);
  });
  test("time class, colour, result, rated", () => {
    expect(filterGames(gs, { timeClass: "rapid" })).toHaveLength(1);
    expect(filterGames(gs, { color: "b" })).toHaveLength(1);
    expect(filterGames(gs, { outcome: "loss" })).toHaveLength(1);
    expect(filterGames(gs, { rated: true })).toHaveLength(2);
    expect(filterGames(gs, { timeClass: "all", color: "any", outcome: "any" })).toHaveLength(3);
  });
});

describe("aggregations", () => {
  const gs = collect(
    [
      row({
        end: 1,
        acc: [80, 0],
        phaseAcc: { opening: 90 },
        opening: "Italian",
        moves: [
          ["w", "book", "opening"],
          ["w", "blunder", "middlegame", 5000],
          ["b", "blunder", "middlegame"],
        ],
      }),
      row({
        end: 2,
        acc: [60, 0],
        phaseAcc: { opening: 70, endgame: 40 },
        opening: "Italian",
        result: "1/2-1/2",
        moves: [
          ["w", "miss", "endgame", 100_000],
          ["w", "best", "endgame", 200_000],
        ],
      }),
      row({
        end: 3,
        acc: [undefined, 0],
        opening: "Sicilian",
        result: "0-1",
        moves: [["w", "forced", "endgame"]],
      }),
    ],
    "me",
  );
  test("summary: unweighted per-game means, rates on scored moves only", () => {
    const s = summarize(gs);
    expect(s.games).toBe(3);
    expect(s.accuracy).toBe(70); // undefined accuracy excluded, not counted as 0
    expect(s.byPhase).toEqual({ opening: 80, endgame: 40 });
    expect(s.blundersPerGame).toBeCloseTo(1 / 3);
    expect(s.missRate).toBeCloseTo((1 / 3) * 100); // 3 scored moves (book/forced excluded)
    expect(s.best?.accuracy).toBe(80);
    expect(s.score).toBeCloseTo(0.5);
  });
  test("empty set is safe", () => {
    expect(summarize([])).toMatchObject({
      games: 0,
      accuracy: undefined,
      blundersPerGame: 0,
      missRate: 0,
      score: 0,
    });
    expect(trend([])).toEqual([]);
    expect(openings([])).toEqual([]);
    expect(clockBuckets([]).every((b) => b.rate === undefined)).toBe(true);
  });
  test("trend rolling mean", () => {
    expect(trend(gs, 2).map((p) => p.rolling)).toEqual([80, 70]);
  });
  test("label distribution counts only the player's moves", () => {
    const d = labelDistribution(gs);
    expect(d.reduce((a, b) => a + b.count, 0)).toBe(5);
    expect(d.find((x) => x.label === "blunder")).toMatchObject({ count: 1, pct: 20 });
  });
  test("phase weakness", () => {
    const p = phaseWeakness(gs);
    expect(p[1]).toMatchObject({ phase: "middlegame", moves: 1, errorRate: 100 });
    expect(p[2]).toMatchObject({ phase: "endgame", moves: 2, errorRate: 0, accuracy: 40 });
    expect(p[0].errorRate).toBeUndefined();
  });
  test("openings", () => {
    expect(openings(gs)).toEqual([
      { name: "Italian", games: 2, score: 75, accuracy: 70 },
      { name: "Sicilian", games: 1, score: 0, accuracy: undefined },
    ]);
  });
  test("clock buckets use clock before the move", () => {
    const b = clockBuckets(gs);
    expect(b[0]).toMatchObject({ id: "<10s", moves: 1, errors: 1, rate: 100 });
    expect(b[3]).toMatchObject({ moves: 1, errors: 0 });
    expect(b[4]).toMatchObject({ moves: 1 });
  });
  test("best/worst do not overlap", () => {
    const { best, worst } = bestWorst(gs, 1);
    expect(best.map((g) => g.accuracy)).toEqual([80]);
    expect(worst.map((g) => g.accuracy)).toEqual([60]);
  });
  test("500 reviews aggregate fast", () => {
    const many = collect(
      Array.from({ length: 500 }, (_, i) =>
        row({
          end: i,
          acc: [50 + (i % 50), 0],
          phaseAcc: { opening: 70 },
          moves: Array.from(
            { length: 40 },
            (_, j) => ["w", j % 7 ? "good" : "mistake", "middlegame", 60_000] as M,
          ),
        }),
      ),
      "me",
    );
    const t = performance.now();
    summarize(many);
    trend(many);
    labelDistribution(many);
    phaseWeakness(many);
    openings(many);
    clockBuckets(many);
    bestWorst(many);
    expect(performance.now() - t).toBeLessThan(200);
  });
});

describe("edge cases", () => {
  test("dominant settings win over newer reviews at other settings", () => {
    const mk = (id: string, hash: string, acc: number, createdAt: number) => {
      const r = row({ id, acc: [acc, 0], createdAt });
      r.review.settingsHash = hash;
      return r;
    };
    const gs = collect(
      [mk("a", "std", 70, 1), mk("b", "std", 60, 1), mk("a", "deep", 99, 9)],
      "me",
    );
    expect(gs.find((g) => g.id === "a")?.accuracy).toBe(70);
  });
  test("single game and all-undefined accuracy are safe", () => {
    const one = collect([row({ acc: [88, 0] })], "me");
    expect(trend(one)).toHaveLength(1);
    expect(bestWorst(one)).toEqual({ best: one, worst: [] });
    const none = collect([row({ acc: [undefined, 0] }), row({ acc: [undefined, 0] })], "me");
    expect(summarize(none)).toMatchObject({ games: 2, accuracy: undefined, best: undefined });
    expect(trend(none)).toEqual([]);
    expect(bestWorst(none)).toEqual({ best: [], worst: [] });
  });
});
