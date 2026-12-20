import { CLASSIFIER_VERSION } from "./config";
import type { EngineSettings } from "./types";

/** Settings that change raw evals (not classification). */
export function evalSettingsHash(s: EngineSettings): string {
  return `${s.movetimeMs ? `t${s.movetimeMs}` : `d${s.depth ?? 16}`}-m${s.multipv}`;
}

/** Cache key for raw PositionEval[] (spec §8.8). */
export const evalsKey = (gameId: string, engineVersion: string, s: EngineSettings) =>
  `${gameId}|${engineVersion}|${evalSettingsHash(s)}`;

/** Cache key for a GameReview: evals key + classifier version (bump → lazy recompute). */
export const reviewKey = (
  gameId: string,
  engineVersion: string,
  s: EngineSettings,
  cv = CLASSIFIER_VERSION,
) => `${evalsKey(gameId, engineVersion, s)}|c${cv}`;
