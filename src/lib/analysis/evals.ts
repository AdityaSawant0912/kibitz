import { evalsKey } from "@/lib/core/keys";
import type { EngineSettings, ParsedGame, PositionEval } from "@/lib/core/types";
import { analyzeGame, type AnalyzeOptions } from "@/lib/engine/analyzeGame";
import type { EnginePool } from "@/lib/engine/pool";
import type { KibitzDb } from "@/lib/db";

export interface EvalsResult {
  evals: PositionEval[];
  engineName: string;
  fromCache: boolean;
}

/** Cached evals if present; otherwise run the engine and persist (spec R12). */
export async function getOrAnalyzeEvals(
  database: KibitzDb,
  pool: EnginePool,
  game: ParsedGame,
  settings: EngineSettings,
  opts: Omit<AnalyzeOptions, "depth" | "movetimeMs" | "multipv"> = {},
): Promise<EvalsResult> {
  const engineName = await pool.warm();
  const key = evalsKey(game.id, engineName, settings);
  const hit = await database.evals.get(key);
  if (hit && hit.evals.length === game.plies.length + 1) {
    return { evals: hit.evals, engineName, fromCache: true };
  }
  const evals = await analyzeGame(pool, game, { ...opts, ...settings });
  await database.evals.put({ key, gameId: game.id, evals, createdAt: Date.now() });
  return { evals, engineName, fromCache: false };
}
