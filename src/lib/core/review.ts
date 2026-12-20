// ParsedGame + PositionEval[] (+ opening index) → GameReview. Pure and deterministic.
import { Chess } from "chess.js";
import { aggregateAccuracy, moveAccuracy, volatilityWeights } from "./accuracy";
import { matchBook, type OpeningIndex } from "./book";
import { classify } from "./classify";
import { CLASSIFIER_VERSION, CONFIG } from "./config";
import { evalSettingsHash } from "./keys";
import { divide, phaseAt } from "./phases";
import { isSacrifice } from "./sacrifice";
import type {
  Color,
  EngineSettings,
  GameReview,
  KeyMoment,
  Label,
  MoveReview,
  ParsedGame,
  Phase,
  PlayerSummary,
  PositionEval,
} from "./types";
import { clampCp, forMover, lineWinPct, positionCp, positionWinPct, sideToMove } from "./winpct";

export const LABELS: Label[] = [
  "brilliant",
  "great",
  "best",
  "excellent",
  "good",
  "book",
  "inaccuracy",
  "mistake",
  "miss",
  "blunder",
  "forced",
];

const emptyCounts = (): Record<Label, number> =>
  Object.fromEntries(LABELS.map((l) => [l, 0])) as Record<Label, number>;

export function estimateRating(accuracy: number): number {
  const t = CONFIG.RATING_TABLE;
  if (accuracy <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) {
    const [a1, r1] = t[i];
    const [a0, r0] = t[i - 1];
    if (accuracy <= a1) return Math.round(r0 + ((accuracy - a0) / (a1 - a0)) * (r1 - r0));
  }
  return t[t.length - 1][1];
}

function sanOf(fen: string, uci: string | undefined): string | undefined {
  if (!uci) return undefined;
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      .san;
  } catch {
    return undefined;
  }
}

const mateOf = (pe: PositionEval): number | undefined =>
  pe.terminal === "checkmate" ? 0 : pe.lines[0]?.mate;

export interface BuildReviewInput {
  game: ParsedGame;
  evals: PositionEval[];
  engine: { name: string; version: string };
  settings: EngineSettings;
  openings?: OpeningIndex | null;
  now?: number;
}

export function buildReview({
  game,
  evals,
  engine,
  settings,
  openings = null,
  now = Date.now(),
}: BuildReviewInput): GameReview {
  if (evals.length !== game.plies.length + 1) {
    throw new Error(`Expected ${game.plies.length + 1} evals, got ${evals.length}`);
  }
  const winPcts = evals.map(positionWinPct);
  const division = divide(evals.map((e) => e.fen));
  const book = matchBook(game, openings);
  const weights = volatilityWeights(winPcts);

  const moves: MoveReview[] = [];
  for (const p of game.plies) {
    const i = p.index;
    const before = evals[i];
    const after = evals[i + 1];
    const color: Color = sideToMove(p.fenBefore);
    const bestUci = before.bestMoveUci ?? before.lines[0]?.pv[0];
    const playedIsBest = !!bestUci && bestUci === p.uci;
    const winBest = forMover(winPcts[i], color);
    // The engine's own choice never loses: a lower eval after it is search noise (depth/hash).
    const winAfter = playedIsBest
      ? Math.max(winBest, forMover(winPcts[i + 1], color))
      : forMover(winPcts[i + 1], color);
    const epBest = winBest / 100;
    const epAfter = winAfter / 100;
    const pv2 = before.lines[1];
    const prev = moves[i - 1];
    const prevPly = game.plies[i - 1];
    const isCapture = p.san.includes("x");
    const recapture = !!prevPly && isCapture && prevPly.uci.slice(2, 4) === p.uci.slice(2, 4);
    const sacrifice =
      i >= CONFIG.BRILLIANT_MIN_PLY && !after.terminal
        ? isSacrifice(
            p.fenBefore,
            [p.uci, ...(after.lines[0]?.pv ?? [])],
            (playedIsBest ? before.lines[1] : before.lines[0])?.pv,
            color,
          )
        : false;

    const c = classify({
      ply: i,
      forced: before.legalMoveCount === 1,
      book: book.bookPlies[i],
      epBest,
      epAfter,
      epPv2: pv2 ? forMover(lineWinPct(pv2), color) / 100 : undefined,
      epPrevMover: i > 0 ? forMover(winPcts[i - 1], color) / 100 : undefined,
      playedIsBest,
      sacrifice,
      promotion: p.uci.length === 5,
      recapture,
      oppPrevLoss: prev?.epLoss,
      degraded: !!(before.degraded || after.degraded),
    });

    moves.push({
      ply: i,
      color,
      san: p.san,
      uci: p.uci,
      label: c.label,
      epBefore: epBest,
      epAfter,
      epLoss: c.epLoss,
      accuracy: moveAccuracy(winBest, winAfter),
      cpBefore: before.terminal ? undefined : positionCp(before),
      cpAfter: after.terminal ? undefined : positionCp(after),
      mateBefore: mateOf(before),
      mateAfter: mateOf(after),
      bestMoveUci: bestUci,
      bestMoveSan: sanOf(p.fenBefore, bestUci),
      phase: phaseAt(i, division),
      sacrifice: sacrifice || undefined,
      isOnlyMove: c.isOnlyMove || before.legalMoveCount === 1 || undefined,
      clockMs: p.clockMs,
      timeSpentMs: timeSpent(game, i),
    });
  }

  // Exclusions: forced moves; trailing move of a resigned game on a decided position.
  const excluded = new Set<number>();
  for (const m of moves) if (m.label === "forced") excluded.add(m.ply);
  const last = moves.at(-1);
  if (CONFIG.EXCLUDE_TRAILING_RESIGN && last && game.termination === "resignation") {
    const decided = last.epAfter <= 0.05 || last.epAfter >= 0.95;
    if (decided) excluded.add(last.ply);
  }

  const summaryFor = (color: Color): PlayerSummary => {
    const mine = moves.filter((m) => m.color === color);
    const forAcc = (ms: MoveReview[]) =>
      ms.map((m) => ({
        color,
        accuracy: m.accuracy,
        weight: weights[m.ply] ?? 1,
        excluded: excluded.has(m.ply),
      }));
    const byPhase: Partial<Record<Phase, number>> = {};
    for (const ph of ["opening", "middlegame", "endgame"] as Phase[]) {
      const inPhase = mine.filter((m) => m.phase === ph && !excluded.has(m.ply));
      if (inPhase.length >= CONFIG.PHASE_MIN_MOVES) {
        const a = aggregateAccuracy(forAcc(inPhase));
        if (a !== undefined) byPhase[ph] = a;
      }
    }
    const counts = emptyCounts();
    for (const m of mine) counts[m.label]++;
    const losses = mine
      .filter((m) => !excluded.has(m.ply))
      .map((m) => {
        if (m.bestMoveUci === m.uci) return 0; // same noise clamp as accuracy
        const s = color === "w" ? 1 : -1;
        const b = clampCp(positionCp(evals[m.ply]) * s);
        const a = clampCp(positionCp(evals[m.ply + 1]) * s);
        return Math.max(0, b - a);
      });
    // No scored moves (empty game, or only forced / trailing-resign moves): no number, not 100.
    const accuracy = losses.length ? aggregateAccuracy(forAcc(mine)) : undefined;
    return {
      accuracy,
      accuracyByPhase: byPhase,
      acpl: losses.length ? losses.reduce((s, v) => s + v, 0) / losses.length : undefined,
      counts,
      estimatedRating:
        accuracy !== undefined && losses.length >= 5 ? estimateRating(accuracy) : undefined,
    };
  };

  return {
    schemaVersion: 1,
    classifierVersion: CLASSIFIER_VERSION,
    gameId: game.id,
    engine: {
      name: engine.name,
      version: engine.version,
      depth: settings.depth,
      movetimeMs: settings.movetimeMs,
      multipv: settings.multipv,
    },
    settingsHash: `${evalSettingsHash(settings)}-c${CLASSIFIER_VERSION}`,
    createdAt: now,
    moves,
    winPcts,
    summary: { w: summaryFor("w"), b: summaryFor("b") },
    phaseBoundaries: division,
    opening:
      book.eco || book.name
        ? { eco: book.eco, name: book.name, leftBookAtPly: book.leftBookAtPly }
        : undefined,
    keyMoments: keyMoments(moves, winPcts),
  };
}

function timeSpent(game: ParsedGame, i: number): number | undefined {
  const cur = game.plies[i].clockMs;
  const prevOwn = game.plies[i - 2]?.clockMs;
  if (cur === undefined) return undefined;
  const inc = Number(game.timeControl?.split("+")[1] ?? 0) * 1000;
  if (prevOwn === undefined) return undefined; // no baseline clock for a side's first move
  return Math.max(0, prevOwn - cur + (Number.isFinite(inc) ? inc : 0));
}

/** Up to KEY_MAX moments, sorted by ply (spec §7.7). */
export function keyMoments(moves: MoveReview[], winPcts: number[]): KeyMoment[] {
  const out = new Map<number, KeyMoment>();
  const add = (m: KeyMoment) => {
    const cur = out.get(m.ply);
    if (!cur || Math.abs(m.epDelta) > Math.abs(cur.epDelta)) out.set(m.ply, m);
  };
  for (const color of ["w", "b"] as Color[]) {
    const mine = moves.filter((m) => m.color === color);
    const firstBlunder = mine.find((m) => m.label === "blunder");
    if (firstBlunder)
      add({ ply: firstBlunder.ply, kind: "first-blunder", epDelta: -firstBlunder.epLoss });
    mine
      .filter((m) => m.epLoss >= CONFIG.KEY_SWING_MIN && m.label !== "blunder")
      .forEach((m) => add({ ply: m.ply, kind: "swing", epDelta: -m.epLoss }));
    mine
      .filter((m) => m.label === "blunder" && m !== firstBlunder)
      .forEach((m) => add({ ply: m.ply, kind: "swing", epDelta: -m.epLoss }));
  }
  for (const m of moves) {
    if (m.label === "miss" && m.epBefore >= CONFIG.MISS_MIN_BEST_EP)
      add({ ply: m.ply, kind: "missed-win", epDelta: -m.epLoss });
  }
  // Turning point: largest sign change of (win% − 50) across one ply.
  let tp: KeyMoment | undefined;
  for (let i = 0; i + 1 < winPcts.length && i < moves.length; i++) {
    const a = winPcts[i] - 50;
    const b = winPcts[i + 1] - 50;
    if (a * b < 0) {
      const d = (winPcts[i + 1] - winPcts[i]) / 100;
      if (Math.abs(d) < CONFIG.KEY_TURN_MIN) continue;
      if (!tp || Math.abs(d) > Math.abs(tp.epDelta))
        tp = { ply: i, kind: "turning-point", epDelta: d };
    }
  }
  if (tp && !out.has(tp.ply)) out.set(tp.ply, tp);
  return [...out.values()]
    .sort((x, y) => Math.abs(y.epDelta) - Math.abs(x.epDelta))
    .slice(0, CONFIG.KEY_MAX)
    .sort((x, y) => x.ply - y.ply);
}
