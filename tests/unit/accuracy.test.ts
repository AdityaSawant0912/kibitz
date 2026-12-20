import { describe, expect, test } from "vitest";
import * as fc from "fast-check";
import {
  aggregateAccuracy,
  harmonicMean,
  mean,
  moveAccuracy,
  stdDev,
  volatilityWeights,
  weightedMean,
} from "@/lib/core/accuracy";
import { CONFIG } from "@/lib/core/config";

describe("moveAccuracy", () => {
  test("no loss = 100; gain = 100", () => {
    expect(moveAccuracy(60, 60)).toBe(100);
    expect(moveAccuracy(40, 60)).toBe(100);
  });
  test("10 points lost ≈ 64.6 (lila curve)", () => {
    const expected = CONFIG.ACC_A * Math.exp(-CONFIG.ACC_K * 10) + CONFIG.ACC_B + CONFIG.ACC_BONUS;
    expect(moveAccuracy(60, 50)).toBeCloseTo(expected, 10);
    expect(moveAccuracy(60, 50)).toBeCloseTo(64.58, 1);
  });
  test("huge loss floors at 0", () => expect(moveAccuracy(100, 0)).toBe(0));
  test("monotonic in loss, bounded", () =>
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 100, noNaN: true }),
        fc.double({ min: 0, max: 100, noNaN: true }),
        (a, b) => {
          const lo = Math.min(a, b);
          const hi = Math.max(a, b);
          const x = moveAccuracy(100, hi); // smaller loss
          const y = moveAccuracy(100, lo); // larger loss
          return x >= y && x <= 100 && y >= 0;
        },
      ),
    ));
});

describe("means", () => {
  test("basic", () => {
    expect(mean([])).toBeUndefined();
    expect(mean([1, 2, 3])).toBe(2);
    expect(stdDev([2, 4, 4, 4, 5, 5, 7, 9])).toBe(2); // population
    expect(harmonicMean([1, 4, 4])).toBeCloseTo(2, 10);
    expect(harmonicMean([0, 100])).toBeCloseTo(2 / (1 + 0.01), 10); // floors at 1
    expect(
      weightedMean([
        [10, 1],
        [20, 3],
      ]),
    ).toBe(17.5);
    expect(weightedMean([[10, 0]])).toBeUndefined();
  });
});

describe("volatility & aggregate", () => {
  test("one weight per move, clamped", () => {
    const w = volatilityWeights([50, 50, 50, 50, 50]);
    expect(w).toHaveLength(4);
    expect(w.every((x) => x === CONFIG.ACC_WEIGHT_MIN)).toBe(true);
    const wild = volatilityWeights([0, 100, 0, 100, 0, 100]);
    expect(wild.every((x) => x === CONFIG.ACC_WEIGHT_MAX)).toBe(true);
    expect(volatilityWeights([50])).toEqual([]);
    for (let n = 2; n < 120; n += 7)
      expect(volatilityWeights(Array(n).fill(50))).toHaveLength(n - 1);
  });
  test("hand computed", () => {
    // Moves: 100 (w=1), 50 (w=1) → weighted 75, harmonic 2/(1/100+1/50)=66.67 → 70.83
    expect(
      aggregateAccuracy([
        { color: "w", accuracy: 100, weight: 1 },
        { color: "w", accuracy: 50, weight: 1 },
        { color: "w", accuracy: 0, weight: 1, excluded: true },
      ]),
    ).toBeCloseTo((75 + 200 / 3) / 2, 10);
    expect(aggregateAccuracy([])).toBeUndefined();
  });
});
