import "fake-indexeddb/auto";
import { describe, expect, test } from "vitest";
import { getOrAnalyzeEvals } from "@/lib/analysis/evals";
import { evalsKey, reviewKey } from "@/lib/core/keys";
import { parsePgn } from "@/lib/core/pgn";
import { KibitzDb } from "@/lib/db";
import { analyzeGame, epd, gamePositions } from "@/lib/engine/analyzeGame";
import { EnginePool } from "@/lib/engine/pool";
import { parseInfo, toWhitePerspective, UciEngine } from "@/lib/engine/uci";
import { fakeEngineFactory } from "./fakeEngine";
import { fixture } from "./helpers";

describe("parseInfo", () => {
  test("cp line", () => {
    const i = parseInfo(
      "info depth 16 seldepth 22 multipv 2 score cp -34 nodes 123 nps 4567 hashfull 3 time 9 pv e7e5 g1f3",
    )!;
    expect(i).toMatchObject({
      depth: 16,
      multipv: 2,
      scoreCp: -34,
      nodes: 123,
      nps: 4567,
      bound: false,
      pv: ["e7e5", "g1f3"],
    });
  });
  test("mate and bounds", () => {
    expect(parseInfo("info depth 9 multipv 1 score mate -3 pv a1a2")).toMatchObject({ mate: -3 });
    expect(parseInfo("info depth 9 score cp 20 lowerbound pv a1a2")?.bound).toBe(true);
    expect(parseInfo("info string NNUE enabled")).toBeNull();
    expect(parseInfo("bestmove e2e4")).toBeNull();
  });
  test("white perspective flips for black to move", () => {
    const i = parseInfo("info depth 9 multipv 1 score cp 50 pv a7a6")!;
    expect(toWhitePerspective(i, "b").scoreCp).toBe(-50);
    expect(toWhitePerspective(i, "w").scoreCp).toBe(50);
    const m = parseInfo("info depth 9 multipv 1 score mate 2 pv a7a6")!;
    expect(toWhitePerspective(m, "b").mate).toBe(-2);
  });
});

describe("UciEngine", () => {
  test("handshake + search normalizes to white", async () => {
    const f = fakeEngineFactory({ score: () => 30 });
    const e = new UciEngine(f.create());
    await e.init();
    expect(e.name).toBe("FakeFish 1");
    const r = await e.search("8/8/8/8/8/8/8/k6K b - - 0 1", { depth: 5, multipv: 2 });
    expect(r.lines.map((l) => l.scoreCp)).toEqual([-30, 20]);
    expect(r.bestMove).toBe("e2e4");
    expect(r.degraded).toBe(false);
  });
  test("watchdog marks degraded", async () => {
    const f = fakeEngineFactory({ delayMs: 10_000 });
    const e = new UciEngine(f.create());
    await e.init();
    const r = await e.search("8/8/8/8/8/8/8/k6K w - - 0 1", {
      depth: 30,
      multipv: 1,
      timeoutMs: 20,
    });
    expect(r.degraded).toBe(true);
    expect(r.lines).toHaveLength(1);
  });
});

describe("pool", () => {
  const game = parsePgn(fixture("pgn", "chesscom-2-chess-bullet.pgn"));

  test("ordered results, each position once, progress, no leak", async () => {
    const f = fakeEngineFactory({ delayMs: 1 });
    const pool = new EnginePool({ size: 3, createPort: f.create });
    const seen: number[] = [];
    const evals = await analyzeGame(pool, game, {
      depth: 5,
      multipv: 2,
      onProgress: (d) => seen.push(d),
    });
    expect(evals.map((e) => e.ply)).toEqual(gamePositions(game).map((p) => p.index));
    const distinct = new Set(
      gamePositions(game)
        .filter((p) => !p.terminal)
        .map((p) => epd(p.fen)),
    ).size;
    expect(f.stats.searches).toBe(distinct);
    expect(seen.at(-1)).toBe(evals.length);
    expect(f.stats.spawned).toBe(3);
    pool.terminate();
    expect(f.stats.alive).toBe(0);
    expect(pool.workerCount).toBe(0);
  });

  test("repetitions deduped", async () => {
    const rep = parsePgn("1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 *");
    const f = fakeEngineFactory();
    const pool = new EnginePool({ size: 2, createPort: f.create });
    const evals = await analyzeGame(pool, rep, { depth: 5, multipv: 2 });
    expect(evals).toHaveLength(9);
    expect(f.stats.searches).toBe(4);
    expect(evals[8].lines).toEqual(evals[0].lines);
    pool.terminate();
  });

  test("single legal move → MultiPV 1; terminal not searched", async () => {
    const g = parsePgn('[SetUp "1"]\n[FEN "7k/8/8/8/8/8/6q1/7K w - - 0 1"]\n\n1. Kxg2 *');
    expect(gamePositions(g)[0].legalMoveCount).toBe(1);
    const f1 = fakeEngineFactory();
    const p1 = new EnginePool({ size: 1, createPort: f1.create });
    expect((await analyzeGame(p1, g, { depth: 5, multipv: 2 }))[0].lines).toHaveLength(1);
    p1.terminate();
    const mate = parsePgn("1. f3 e5 2. g4 Qh4# 0-1");
    const f = fakeEngineFactory();
    const pool = new EnginePool({ size: 1, createPort: f.create });
    const evals = await analyzeGame(pool, mate, { depth: 5, multipv: 2 });
    expect(evals[4]).toMatchObject({ terminal: "checkmate", lines: [], legalMoveCount: 0 });
    expect(f.stats.searches).toBe(4);
    pool.terminate();
  });

  test("cancel rejects quickly and drops the queue", async () => {
    const f = fakeEngineFactory({ delayMs: 50 });
    const pool = new EnginePool({ size: 2, createPort: f.create });
    const ac = new AbortController();
    const p = analyzeGame(pool, game, { depth: 5, multipv: 2, signal: ac.signal });
    setTimeout(() => ac.abort(), 60);
    const t0 = Date.now();
    await expect(p).rejects.toBeTruthy();
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(f.stats.searches).toBeLessThan(10);
    pool.terminate();
  });

  test("crash → respawn and retry", async () => {
    const pos = gamePositions(game);
    const f = fakeEngineFactory({ crashOnFen: pos[3].fen, crashTimes: 1 });
    const pool = new EnginePool({ size: 1, createPort: f.create });
    const evals = await analyzeGame(pool, game, { depth: 5, multipv: 2 });
    expect(evals[3].lines.length).toBeGreaterThan(0);
    expect(f.stats.spawned).toBe(2);
    pool.terminate();
  });

  test("priority: focused positions first", async () => {
    const f = fakeEngineFactory();
    const pool = new EnginePool({ size: 1, createPort: f.create });
    const order: number[] = [];
    await analyzeGame(pool, game, {
      depth: 5,
      multipv: 2,
      focus: () => 40,
      onProgress: (_d, _t, pe) => order.push(pe.ply),
    });
    expect(order[0]).toBe(40);
    pool.terminate();
  });
});

describe("evals cache", () => {
  test("second open = zero engine calls", async () => {
    const database = new KibitzDb(`test-${Math.random()}`);
    const game = parsePgn(fixture("pgn", "scholars-mate.pgn"));
    const f = fakeEngineFactory();
    const pool = new EnginePool({ size: 2, createPort: f.create });
    const a = await getOrAnalyzeEvals(database, pool, game, { depth: 5, multipv: 2 });
    expect(a.fromCache).toBe(false);
    const before = f.stats.searches;
    const b = await getOrAnalyzeEvals(database, pool, game, { depth: 5, multipv: 2 });
    expect(b.fromCache).toBe(true);
    expect(f.stats.searches).toBe(before);
    expect(b.evals).toEqual(a.evals);
    const c = await getOrAnalyzeEvals(database, pool, game, { depth: 6, multipv: 2 });
    expect(c.fromCache).toBe(false);
    pool.terminate();
    database.close();
  });
  test("keys", () => {
    expect(evalsKey("g", "SF 19", { depth: 16, multipv: 2 })).toBe("g|SF 19|d16-m2");
    expect(evalsKey("g", "SF 19", { movetimeMs: 500, multipv: 2 })).toBe("g|SF 19|t500-m2");
    expect(reviewKey("g", "SF 19", { depth: 16, multipv: 2 }, 7)).toBe("g|SF 19|d16-m2|c7");
  });
});
