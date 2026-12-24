// Cross-game aggregations over cached reviews (spec §3.3, §8.5). Pure: no DB, no DOM.
import type { Color, GameReview, Label, Phase, TimeClass } from "@/lib/core/types";
import type { GameRow } from "@/lib/db";

export type Outcome = "win" | "loss" | "draw";

export interface StatsGame {
  id: string;
  endTime: number; // unix seconds
  color: Color;
  outcome: Outcome;
  timeClass?: TimeClass;
  rated?: boolean;
  opponent: string;
  opening: string;
  accuracy?: number;
  review: GameReview;
}

export interface StatsFilter {
  timeClass?: TimeClass | "all";
  color?: Color | "any";
  outcome?: Outcome | "any";
  rated?: boolean; // true = rated only
  /** Local calendar dates, inclusive, "YYYY-MM-DD". */
  from?: string;
  to?: string;
}

export const PHASES: Phase[] = ["opening", "middlegame", "endgame"];
const BAD: Label[] = ["mistake", "blunder"];

/**
 * Join reviews with their games for one player. When a game has reviews at several engine
 * settings, the most common settings across the dataset win (so numbers stay comparable),
 * then the newest.
 */
export function collect(
  rows: { game: GameRow; review: GameReview }[],
  username: string,
): StatsGame[] {
  const u = username.toLowerCase();
  const byId = new Map<string, StatsGame>();
  const freq = new Map<string, number>();
  for (const { review } of rows)
    freq.set(review.settingsHash, (freq.get(review.settingsHash) ?? 0) + 1);
  const rank = (r: GameReview) => freq.get(r.settingsHash) ?? 0;
  for (const { game, review } of rows) {
    const g = game.game;
    const color: Color | null =
      g.white.name.toLowerCase() === u ? "w" : g.black.name.toLowerCase() === u ? "b" : null;
    if (!color) continue;
    const prev = byId.get(g.id);
    if (
      prev &&
      (rank(prev.review) > rank(review) ||
        (rank(prev.review) === rank(review) && prev.review.createdAt >= review.createdAt))
    )
      continue;
    const outcome: Outcome =
      g.result === "1/2-1/2" ? "draw" : (g.result === "1-0") === (color === "w") ? "win" : "loss";
    if (g.result === "*") continue; // unfinished: no outcome to aggregate
    byId.set(g.id, {
      id: g.id,
      endTime: g.endTime ?? game.endTime ?? 0,
      color,
      outcome,
      timeClass: game.summary?.timeClass ?? g.timeClass,
      rated: game.summary?.rated,
      opponent: color === "w" ? g.black.name : g.white.name,
      opening:
        review.opening?.name ??
        game.summary?.openingName ??
        review.opening?.eco ??
        g.eco ??
        "Unknown",
      accuracy: review.summary[color].accuracy,
      review,
    });
  }
  return [...byId.values()].sort((a, b) => a.endTime - b.endTime);
}

/** Local-midnight unix seconds for "YYYY-MM-DD" (+1 day when `end`). */
export function localDay(d: string, end = false): number {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day + (end ? 1 : 0)).getTime() / 1000;
}

export function filterGames(games: StatsGame[], f: StatsFilter): StatsGame[] {
  const lo = f.from ? localDay(f.from) : -Infinity;
  const hi = f.to ? localDay(f.to, true) : Infinity;
  return games.filter(
    (g) =>
      (!f.timeClass || f.timeClass === "all" || g.timeClass === f.timeClass) &&
      (!f.color || f.color === "any" || g.color === f.color) &&
      (!f.outcome || f.outcome === "any" || g.outcome === f.outcome) &&
      (!f.rated || g.rated === true) &&
      g.endTime >= lo &&
      g.endTime < hi,
  );
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined);
const mine = (g: StatsGame) => g.review.moves.filter((m) => m.color === g.color);
/** Moves that count toward rates (book and forced moves carry no decision). */
const scored = (g: StatsGame) => mine(g).filter((m) => m.label !== "book" && m.label !== "forced");

export interface Summary {
  games: number;
  /** Unweighted mean of per-game accuracy (each game counts once, like chess.com's averages). */
  accuracy?: number;
  byPhase: Partial<Record<Phase, number>>;
  blundersPerGame: number;
  /** Misses per 100 scored moves. */
  missRate: number;
  best?: StatsGame;
  score: number; // points / games, 0..1
}

export function summarize(games: StatsGame[]): Summary {
  const byPhase: Partial<Record<Phase, number>> = {};
  for (const p of PHASES) {
    const v = mean(
      games.map((g) => g.review.summary[g.color].accuracyByPhase[p]).filter((x) => x !== undefined),
    );
    if (v !== undefined) byPhase[p] = v;
  }
  const moves = games.flatMap(scored);
  const withAcc = games.filter((g) => g.accuracy !== undefined);
  return {
    games: games.length,
    accuracy: mean(withAcc.map((g) => g.accuracy!)),
    byPhase,
    blundersPerGame: games.length
      ? moves.filter((m) => m.label === "blunder").length / games.length
      : 0,
    missRate: moves.length
      ? (moves.filter((m) => m.label === "miss").length / moves.length) * 100
      : 0,
    best: withAcc.reduce<StatsGame | undefined>(
      (b, g) => (!b || g.accuracy! > b.accuracy! ? g : b),
      undefined,
    ),
    score: games.length
      ? games.reduce((s, g) => s + (g.outcome === "win" ? 1 : g.outcome === "draw" ? 0.5 : 0), 0) /
        games.length
      : 0,
  };
}

/** Per-game accuracy in time order with a trailing rolling mean over `window` games. */
export function trend(games: StatsGame[], window = 10) {
  const pts = games.filter((g) => g.accuracy !== undefined);
  return pts.map((g, i) => {
    const w = pts.slice(Math.max(0, i - window + 1), i + 1);
    return {
      id: g.id,
      t: g.endTime,
      accuracy: g.accuracy!,
      rolling: mean(w.map((x) => x.accuracy!))!,
    };
  });
}

/** Share of the player's moves per label (all moves, book included), as percentages. */
export function labelDistribution(
  games: StatsGame[],
): { label: Label; count: number; pct: number }[] {
  const counts = new Map<Label, number>();
  let total = 0;
  for (const g of games)
    for (const m of mine(g)) {
      counts.set(m.label, (counts.get(m.label) ?? 0) + 1);
      total++;
    }
  return [...counts].map(([label, count]) => ({
    label,
    count,
    pct: total ? (count / total) * 100 : 0,
  }));
}

/** Per phase: mean accuracy (per-game, unweighted) and mistakes+blunders per 100 scored moves. */
export function phaseWeakness(games: StatsGame[]) {
  return PHASES.map((phase) => {
    const ms = games.flatMap(scored).filter((m) => m.phase === phase);
    return {
      phase,
      accuracy: mean(
        games
          .map((g) => g.review.summary[g.color].accuracyByPhase[phase])
          .filter((x) => x !== undefined),
      ),
      moves: ms.length,
      errorRate: ms.length
        ? (ms.filter((m) => BAD.includes(m.label)).length / ms.length) * 100
        : undefined,
    };
  });
}

/** Opening table: games, score %, mean accuracy; most played first. */
export function openings(games: StatsGame[]) {
  const by = new Map<string, StatsGame[]>();
  for (const g of games) by.set(g.opening, [...(by.get(g.opening) ?? []), g]);
  return [...by]
    .map(([name, gs]) => ({
      name,
      games: gs.length,
      score: summarize(gs).score * 100,
      accuracy: mean(gs.filter((g) => g.accuracy !== undefined).map((g) => g.accuracy!)),
    }))
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));
}

export const CLOCK_BUCKETS = [
  { id: "<10s", max: 10_000 },
  { id: "10–30s", max: 30_000 },
  { id: "30s–1m", max: 60_000 },
  { id: "1–3m", max: 180_000 },
  { id: "3m+", max: Infinity },
] as const;

/**
 * Mistakes+blunders per 100 scored moves, bucketed by clock *before* the move
 * (remaining after + time spent). Moves without clock data are skipped.
 */
export function clockBuckets(games: StatsGame[]) {
  const acc = CLOCK_BUCKETS.map((b) => ({ id: b.id, moves: 0, errors: 0 }));
  for (const g of games)
    for (const m of scored(g)) {
      if (m.clockMs === undefined) continue;
      const before = m.clockMs + (m.timeSpentMs ?? 0);
      const i = CLOCK_BUCKETS.findIndex((b) => before < b.max);
      acc[i].moves++;
      if (BAD.includes(m.label)) acc[i].errors++;
    }
  return acc.map((b) => ({ ...b, rate: b.moves ? (b.errors / b.moves) * 100 : undefined }));
}

export function bestWorst(games: StatsGame[], n = 5) {
  const s = games.filter((g) => g.accuracy !== undefined).sort((a, b) => b.accuracy! - a.accuracy!);
  return {
    best: s.slice(0, n),
    worst: s
      .slice(-n)
      .reverse()
      .filter((g) => !s.slice(0, n).includes(g)),
  };
}
