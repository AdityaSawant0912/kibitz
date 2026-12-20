// Accuracy: port of lila AccuracyPercent
// (lichess-org/lila modules/analyse/src/main/AccuracyPercent.scala @ 7245313a7b6fb39491e2c2c172cecfea268fc72d)
// and scalalib Maths (lila/src/main/scala/Maths.scala @ bd6583b5e4aabd02b0064650f20bd1c057962e0d).
import { CONFIG } from "./config";
import type { Color } from "./types";

/** Per-move accuracy from mover-perspective win% before (best play) and after the move. */
export function moveAccuracy(winBefore: number, winAfter: number): number {
  if (winAfter >= winBefore) return 100;
  const diff = winBefore - winAfter;
  const raw = CONFIG.ACC_A * Math.exp(-CONFIG.ACC_K * diff) + CONFIG.ACC_B + CONFIG.ACC_BONUS;
  return Math.max(0, Math.min(100, raw));
}

export function mean(a: number[]): number | undefined {
  return a.length ? a.reduce((s, v) => s + v, 0) / a.length : undefined;
}

/** Population standard deviation. */
export function stdDev(a: number[]): number | undefined {
  const m = mean(a);
  if (m === undefined) return undefined;
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length);
}

/** Harmonic mean with each value floored at 1 (avoids 1/0), as scalalib. */
export function harmonicMean(a: number[]): number | undefined {
  return a.length ? a.length / a.reduce((s, v) => s + 1 / Math.max(1, v), 0) : undefined;
}

export function weightedMean(a: [value: number, weight: number][]): number | undefined {
  let v = 0;
  let w = 0;
  for (const [x, wt] of a) {
    v += x * wt;
    w += wt;
  }
  return w !== 0 ? v / w : undefined;
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** Volatility weight for each move pair k (positions k, k+1) of a white-perspective win% series. */
export function volatilityWeights(winPcts: number[]): number[] {
  const n = winPcts.length;
  if (n < 2) return [];
  const windowSize = clamp(Math.floor((n - 1) / 10), CONFIG.ACC_WINDOW_MIN, CONFIG.ACC_WINDOW_MAX);
  const first = winPcts.slice(0, windowSize);
  const windows: number[][] = [];
  for (let i = 0; i < Math.min(windowSize, n) - 2; i++) windows.push(first);
  for (let i = 0; i + windowSize <= n; i++) windows.push(winPcts.slice(i, i + windowSize));
  if (windowSize > n) windows.push(winPcts); // short games: one window covering everything
  return windows
    .slice(0, n - 1)
    .map((w) => clamp(stdDev(w) ?? 0, CONFIG.ACC_WEIGHT_MIN, CONFIG.ACC_WEIGHT_MAX));
}

export interface MoveForAccuracy {
  color: Color;
  accuracy: number;
  weight: number;
  excluded?: boolean;
}

/** Lichess game accuracy: mean of volatility-weighted mean and harmonic mean. */
export function aggregateAccuracy(moves: MoveForAccuracy[]): number | undefined {
  const kept = moves.filter((m) => !m.excluded);
  const w = weightedMean(kept.map((m) => [m.accuracy, m.weight]));
  const h = harmonicMean(kept.map((m) => m.accuracy));
  return w === undefined || h === undefined ? undefined : (w + h) / 2;
}
