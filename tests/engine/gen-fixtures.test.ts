// Regenerates golden PositionEval[] fixtures with the real engine. Opt-in:
//   GEN_FIXTURES=1 pnpm test:engine gen-fixtures
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "vitest";
import { parsePgn } from "@/lib/core/pgn";
import { analyzeGame } from "@/lib/engine/analyzeGame";
import { EnginePool } from "@/lib/engine/pool";
import { nodePort } from "./nodePort";

export const GOLDEN = [
  "scholars-mate",
  "fools-mate",
  "blunderfest",
  "opera-game",
  "chesscom-1-chess-blitz",
  "chesscom-2-chess-bullet",
  "chesscom-5-chess-rapid",
  "chesscom-6-chess-timeout",
  "greek-gift",
  "miss-trap",
  "chesscom-7-brilliant-rxf1",
  "chesscom-8-brilliant-kg8",
  "chesscom-9-miss",
];
export const GOLDEN_DEPTH = 14;

const dir = join(import.meta.dirname, "..", "fixtures");

test.runIf(process.env.GEN_FIXTURES)("generate golden evals", { timeout: 900_000 }, async () => {
  const pool = new EnginePool({
    size: 6,
    createPort: nodePort,
    idleMs: 1000,
    isHidden: () => true,
  });
  const engine = await pool.warm();
  const only = process.env.GEN_ONLY?.split(",");
  for (const name of GOLDEN.filter((g) => !only || only.includes(g))) {
    const game = parsePgn(readFileSync(join(dir, "pgn", `${name}.pgn`), "utf8"));
    const evals = await analyzeGame(pool, game, { depth: GOLDEN_DEPTH, multipv: 2 });
    writeFileSync(
      join(dir, "evals", `${name}.json`),
      JSON.stringify({ engine, depth: GOLDEN_DEPTH, multipv: 2, evals }),
    );
    console.log(name, evals.length);
  }
  pool.terminate();
});
