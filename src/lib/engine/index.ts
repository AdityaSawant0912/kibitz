// Browser entry: lazily created shared pool. Import only from post-game UI (spec §9.2).
import { defaultPoolSize, EnginePool } from "./pool";
import { workerPort } from "./uci";

export const ENGINE_URL = "/engine/stockfish-19-lite-single.js";
/** Pinned npm version (package.json). Part of the cache key alongside `id name`. */
export const ENGINE_PACKAGE_VERSION = "19.0.2";

let pool: EnginePool | null = null;

export function getPool(size?: number): EnginePool {
  if (!pool)
    pool = new EnginePool({
      size: size ?? defaultPoolSize(),
      createPort: () => workerPort(ENGINE_URL),
    });
  else if (size && size !== pool.size) pool.resize(size);
  return pool;
}

export { analyzeGame, gamePositions } from "./analyzeGame";
export { EnginePool, defaultPoolSize } from "./pool";
export { UciEngine, workerPort } from "./uci";
