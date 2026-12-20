// Browser entry: lazily created shared pool. Import only from post-game UI (spec §9.2).
import { defaultPoolSize, EnginePool } from "./pool";
import { workerPort } from "./uci";

import { ENGINE_PACKAGE_VERSION } from "./version";

/** Versioned path so the immutable cache header is safe across engine bumps. */
export const ENGINE_URL = `/engine/${ENGINE_PACKAGE_VERSION}/stockfish-19-lite-single.js`;
export { ENGINE_PACKAGE_VERSION };

let pool: EnginePool | null = null;

export function getPool(size?: number, hashMb?: number): EnginePool {
  const want = size ?? defaultPoolSize();
  // Hash is fixed per worker at init: rebuild an idle pool when it changes.
  if (pool && hashMb !== undefined && hashMb !== pool.hashMb && !pool.busy) {
    pool.terminate();
    pool = null;
  }
  if (!pool)
    pool = new EnginePool({ size: want, hashMb, createPort: () => workerPort(ENGINE_URL) });
  else if (want !== pool.size && !pool.busy) pool.resize(want);
  return pool;
}

export { analyzeGame, gamePositions } from "./analyzeGame";
export { EnginePool, defaultPoolSize } from "./pool";
export { UciEngine, workerPort } from "./uci";
