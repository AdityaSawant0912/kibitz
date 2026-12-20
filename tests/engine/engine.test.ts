// Slow integration suite: real Stockfish WASM in Node, depth 12, tolerance windows (spec §12).
import { afterAll, describe, expect, test } from "vitest";
import { START_FEN } from "@/lib/core/config";
import { parsePgn } from "@/lib/core/pgn";
import { analyzeGame } from "@/lib/engine/analyzeGame";
import { EnginePool } from "@/lib/engine/pool";
import { UciEngine } from "@/lib/engine/uci";
import { nodePort } from "./nodePort";

const engine = new UciEngine(nodePort());
afterAll(() => engine.terminate());

describe("stockfish lite-single", () => {
  test("handshake reports name", async () => {
    await engine.init();
    expect(engine.name).toMatch(/Stockfish/);
  });

  test("start position ≈ equal, multipv 2", async () => {
    const r = await engine.search(START_FEN, { depth: 12, multipv: 2 });
    expect(r.lines).toHaveLength(2);
    expect(r.lines[0].depth).toBe(12);
    expect(Math.abs(r.lines[0].scoreCp ?? 999)).toBeLessThan(80);
    expect(r.bestMove).toMatch(/^[a-h][1-8][a-h][1-8]$/);
  });

  test("black to move, black winning → negative white-perspective score", async () => {
    // White has only a king; black has queen + king.
    const r = await engine.search("4k3/8/8/8/8/8/3q4/7K b - - 0 1", { depth: 12, multipv: 1 });
    const l = r.lines[0];
    expect(l.mate !== undefined ? l.mate < 0 : (l.scoreCp ?? 0) < -500).toBe(true);
  });

  test("mate in 1 found", async () => {
    // Scholar's mate setup: Qxf7#.
    const r = await engine.search(
      "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
      {
        depth: 12,
        multipv: 1,
      },
    );
    expect(r.bestMove).toBe("h5f7");
    expect(r.lines[0].mate).toBe(1);
  });
});

describe("pool + analyzeGame", () => {
  test("analyzes a short game, terminal position fixed, ordered", async () => {
    const pool = new EnginePool({
      size: 2,
      createPort: nodePort,
      idleMs: 1000,
      isHidden: () => true,
    });
    const game = parsePgn("1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0");
    const evals = await analyzeGame(pool, game, { depth: 10, multipv: 2 });
    expect(evals).toHaveLength(8);
    expect(evals.map((e) => e.ply)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(evals[7].terminal).toBe("checkmate");
    expect(evals[6].lines[0].mate).toBe(1); // white to move, mate in 1 → +1 white-perspective
    pool.terminate();
    expect(pool.workerCount).toBe(0);
  });

  test("cancel stops within 1 s", async () => {
    const pool = new EnginePool({
      size: 1,
      createPort: nodePort,
      idleMs: 1000,
      isHidden: () => true,
    });
    await pool.warm();
    const ac = new AbortController();
    const game = parsePgn("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7");
    const p = analyzeGame(pool, game, { depth: 30, multipv: 2, signal: ac.signal });
    await new Promise((r) => setTimeout(r, 300));
    const t0 = Date.now();
    ac.abort();
    await expect(p).rejects.toBeTruthy();
    expect(Date.now() - t0).toBeLessThan(1000);
    pool.terminate();
  });
});
