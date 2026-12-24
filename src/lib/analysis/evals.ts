import { evalsKey } from "@/lib/core/keys";
import type { EngineSettings, ParsedGame, PositionEval } from "@/lib/core/types";
import { analyzeGame, type AnalyzeOptions } from "@/lib/engine/analyzeGame";
import type { EnginePool } from "@/lib/engine/pool";
import { ENGINE_PACKAGE_VERSION } from "@/lib/engine/version";
import type { KibitzDb } from "@/lib/db";

export interface EvalsResult {
  evals: PositionEval[];
  engineName: string;
  fromCache: boolean;
}

/**
 * Every position has an eval, so the run is worth saving. Degraded (watchdog) evals count: the
 * same settings on the same machine would time out again, so a retry on every open never ends.
 */
export const isComplete = (evals: PositionEval[]) =>
  evals.every((e) => e.terminal || e.lines.length > 0);

/** How often a long run saves what it has so far (a reload resumes from there). */
const PARTIAL_SAVE_MS = 2000;

/**
 * Cached evals if present; otherwise run the engine and persist (spec R12). Positions are also
 * saved while the run goes (`<key>|partial`, a dense list), so a reload or cancel resumes
 * instead of starting over; the partial row is dropped once the full row is written.
 */
export async function getOrAnalyzeEvals(
  database: KibitzDb,
  pool: EnginePool,
  game: ParsedGame,
  settings: EngineSettings,
  opts: Omit<AnalyzeOptions, "depth" | "movetimeMs" | "multipv"> = {},
): Promise<EvalsResult> {
  const engineName = `${await pool.warm()}@${ENGINE_PACKAGE_VERSION}`;
  const key = evalsKey(game.id, engineName, settings);
  const total = game.plies.length + 1;
  const hit = await database.evals.get(key);
  if (hit && hit.evals.length === total) {
    return { evals: hit.evals, engineName, fromCache: true };
  }
  const partialKey = `${key}|partial`;
  const prior = (await database.evals.get(partialKey))?.evals ?? [];
  const known = new Map(prior.filter((e) => e.ply < total).map((e) => [e.ply, e]));
  for (const pe of known.values()) opts.onProgress?.(known.size, total, pe); // show them at once

  let lastSave = Date.now();
  const save = () =>
    database.evals
      .put({ key: partialKey, gameId: game.id, evals: [...known.values()], createdAt: Date.now() })
      .catch(() => {}); // best effort: a failed save only means less to resume
  let evals: PositionEval[];
  try {
    evals = await analyzeGame(pool, game, {
      ...opts,
      ...settings,
      known,
      onProgress: (done, t, pe) => {
        if (!pe.degraded) known.set(pe.ply, pe); // an interrupted run retries degraded ones
        if (Date.now() - lastSave > PARTIAL_SAVE_MS) {
          lastSave = Date.now();
          void save();
        }
        opts.onProgress?.(done, t, pe);
      },
    });
  } catch (e) {
    await save(); // cancelled / failed: keep what finished
    throw e;
  }
  if (isComplete(evals)) {
    await database.evals.put({ key, gameId: game.id, evals, createdAt: Date.now() });
    await database.evals.delete(partialKey);
  } else await save();
  return { evals, engineName, fromCache: false };
}
