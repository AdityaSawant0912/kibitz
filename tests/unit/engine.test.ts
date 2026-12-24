import "fake-indexeddb/auto";
import { describe, expect, test } from "vitest";
import { getOrAnalyzeEvals } from "@/lib/analysis/evals";
import { getOrBuildReview } from "@/lib/analysis/review";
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
  test("a stopped search's last lines don't count for the next one", async () => {
    const [old, next] = ["8/8/8/8/8/8/8/k5QK w - - 0 1", "8/8/8/8/8/8/8/k6K w - - 0 1"];
    const f = fakeEngineFactory({
      delayMs: 5,
      depth: (fen) => (fen === old ? 20 : 8),
      score: (fen) => (fen === old ? 900 : 0),
    });
    const e = new UciEngine(f.create());
    await e.init();
    const ac = new AbortController();
    const stopped = e.search(old, { depth: 28, multipv: 1 }, ac.signal).catch(() => "stopped");
    ac.abort();
    const r = await e.search(next, { depth: 8, multipv: 1 });
    expect(await stopped).toBe("stopped");
    expect(r.lines).toMatchObject([{ depth: 8, scoreCp: 0 }]);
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
  test("watchdog past Standard depth is a good eval, not degraded", async () => {
    const f = fakeEngineFactory({ delayMs: 10_000, depth: () => 22 });
    const e = new UciEngine(f.create());
    await e.init();
    const fen = "8/8/8/8/8/8/8/k6K w - - 0 1";
    const r = await e.search(fen, { depth: 30, multipv: 1, timeoutMs: 20 });
    expect(r).toMatchObject({ depth: 22, degraded: false });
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

  test("shared pool: a second run waits its turn (review during a batch), abort while waiting", async () => {
    const f = fakeEngineFactory({ delayMs: 1 });
    const pool = new EnginePool({ size: 2, createPort: f.create });
    const short = parsePgn("1. e4 e5 2. Nf3 *");
    const [a, b] = await Promise.all([
      analyzeGame(pool, game, { depth: 5, multipv: 2 }),
      analyzeGame(pool, short, { depth: 5, multipv: 2 }),
    ]);
    expect(a).toHaveLength(gamePositions(game).length);
    expect(b).toHaveLength(4);
    const ac = new AbortController();
    const first = analyzeGame(pool, game, { depth: 5, multipv: 2 });
    const waiting = analyzeGame(pool, short, { depth: 5, multipv: 2, signal: ac.signal });
    ac.abort();
    await expect(waiting).rejects.toBeTruthy();
    await expect(first).resolves.toHaveLength(gamePositions(game).length);
    await expect(analyzeGame(pool, short, { depth: 5, multipv: 2 })).resolves.toHaveLength(4);
    pool.terminate();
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

describe("lifecycle (phase 2 review)", () => {
  const game = parsePgn(fixture("pgn", "scholars-mate.pgn"));

  test("crash during init → respawn, run completes", async () => {
    const f = fakeEngineFactory({ crashOnInit: 1 });
    const pool = new EnginePool({ size: 1, createPort: f.create });
    const evals = await analyzeGame(pool, game, { depth: 5, multipv: 2 });
    expect(evals).toHaveLength(8);
    expect(f.stats.spawned).toBe(2);
    pool.terminate();
  });

  test("init crash on every spawn → rejects, pool reusable", async () => {
    const f = fakeEngineFactory({ crashOnInit: 99 });
    const pool = new EnginePool({ size: 2, createPort: f.create, maxRetries: 1 });
    await expect(analyzeGame(pool, game, { depth: 5, multipv: 2 })).rejects.toThrow(/crashed/i);
    expect(pool.busy).toBe(false);
    pool.terminate();
  });

  test("createPort throws → run rejects and pool is not stuck busy", async () => {
    const f = fakeEngineFactory({ throwOnCreate: true });
    const pool = new EnginePool({ size: 1, createPort: f.create });
    await expect(analyzeGame(pool, game, { depth: 5, multipv: 2 })).rejects.toThrow(/no workers/);
    expect(pool.busy).toBe(false);
  });

  test("terminate mid-search rejects pending search", async () => {
    const f = fakeEngineFactory({ delayMs: 10_000 });
    const e = new UciEngine(f.create());
    await e.init();
    const p = e.search("8/8/8/8/8/8/8/k6K w - - 0 1", { depth: 30, multipv: 1 });
    e.terminate();
    await expect(p).rejects.toThrow(/crashed/i);
  });

  test("hung worker after stop → rejected within grace", async () => {
    const f = fakeEngineFactory({ delayMs: 60_000, ignoreStop: true });
    const e = new UciEngine(f.create());
    await e.init();
    const ac = new AbortController();
    const p = e.search("8/8/8/8/8/8/8/k6K w - - 0 1", { depth: 30, multipv: 1 }, ac.signal);
    ac.abort();
    const t0 = Date.now();
    await expect(p).rejects.toBeTruthy();
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(e.isDead).toBe(true);
  });

  test("already-aborted signal → no search sent", async () => {
    const f = fakeEngineFactory();
    const e = new UciEngine(f.create());
    await e.init();
    const ac = new AbortController();
    ac.abort();
    await expect(
      e.search("8/8/8/8/8/8/8/k6K w - - 0 1", { depth: 5, multipv: 1 }, ac.signal),
    ).rejects.toBeTruthy();
    expect(f.stats.searches).toBe(0);
  });

  test("warm during run does not disturb it", async () => {
    const f = fakeEngineFactory({ delayMs: 5 });
    const pool = new EnginePool({ size: 2, createPort: f.create });
    const p = analyzeGame(pool, game, { depth: 5, multipv: 2 });
    await pool.warm();
    await expect(p).resolves.toHaveLength(8);
    expect(f.stats.spawned).toBe(2);
    pool.terminate();
  });

  test("a run cut short by the watchdog is saved: second open = zero engine calls", async () => {
    const database = new KibitzDb(`test-${Math.random()}`);
    const f = fakeEngineFactory({ delayMs: 10_000 });
    const pool = new EnginePool({ size: 2, createPort: f.create });
    const settings = { depth: 30, multipv: 1 };
    const a = await getOrAnalyzeEvals(database, pool, game, settings, { timeoutMs: 10 });
    expect(a.evals.some((e) => e.degraded)).toBe(true);
    await getOrBuildReview(database, game, a.evals, a.engineName, settings, {});
    expect(await database.reviews.count()).toBe(1); // what the stats page counts
    const before = f.stats.searches;
    const b = await getOrAnalyzeEvals(database, pool, game, settings, { timeoutMs: 10 });
    expect(b.fromCache).toBe(true);
    expect(f.stats.searches).toBe(before);
    pool.terminate();
    database.close();
  });
  test("evals with an unsearched position (no lines) are not saved as complete", async () => {
    const database = new KibitzDb(`test-${Math.random()}`);
    const f = fakeEngineFactory({ delayMs: 10_000, noInfo: true });
    const pool = new EnginePool({ size: 2, createPort: f.create });
    const settings = { depth: 30, multipv: 1 };
    const r = await getOrAnalyzeEvals(database, pool, game, settings, { timeoutMs: 10 });
    await getOrBuildReview(database, game, r.evals, r.engineName, settings, {});
    expect(await database.reviews.count()).toBe(0);
    const keys = (await database.evals.toCollection().primaryKeys()) as string[];
    expect(keys.filter((k) => !k.endsWith("|partial"))).toEqual([]);
    pool.terminate();
    database.close();
  });
});

test("interrupted run resumes from the saved partial instead of starting over", async () => {
  const database = new KibitzDb(`test-${Math.random()}`);
  const f = fakeEngineFactory({ delayMs: 20 });
  const pool = new EnginePool({ size: 1, createPort: f.create });
  const g = parsePgn(fixture("pgn", "chesscom-2-chess-bullet.pgn"));
  const ac = new AbortController();
  let seen = 0;
  await expect(
    getOrAnalyzeEvals(
      database,
      pool,
      g,
      { depth: 5, multipv: 2 },
      {
        signal: ac.signal,
        onProgress: () => ++seen === 6 && ac.abort(),
      },
    ),
  ).rejects.toBeTruthy();
  const before = f.stats.searches;
  const r = await getOrAnalyzeEvals(database, pool, g, { depth: 5, multipv: 2 });
  expect(r.evals).toHaveLength(g.plies.length + 1);
  // The second run skipped what the first one finished.
  expect(f.stats.searches - before).toBeLessThan(
    gamePositions(g).filter((p) => !p.terminal).length,
  );
  const keys = (await database.evals.toCollection().primaryKeys()) as string[];
  expect(keys.some((k) => k.endsWith("|partial"))).toBe(false); // dropped once complete
  pool.terminate();
  database.close();
});

describe("re-review (phase 2)", () => {
  test("default watchdog applied", async () => {
    const { DEFAULT_TIMEOUT_MS } = await import("@/lib/engine/analyzeGame");
    expect(DEFAULT_TIMEOUT_MS).toBe(15_000);
    const pool = new EnginePool({ size: 1, createPort: fakeEngineFactory().create });
    const seen: unknown[] = [];
    const orig = pool.run.bind(pool);
    pool.run = (jobs, limits, o) => {
      seen.push(limits.timeoutMs);
      return orig(jobs, limits, o);
    };
    await analyzeGame(pool, parsePgn("1. e4 *"), { depth: 5, multipv: 1 });
    expect(seen).toEqual([15_000]);
    pool.terminate();
  });
  test("hung worker after stop is terminated (no CPU leak)", async () => {
    const f = fakeEngineFactory({ delayMs: 60_000, ignoreStop: true });
    const e = new UciEngine(f.create());
    await e.init();
    const ac = new AbortController();
    const p = e.search("8/8/8/8/8/8/8/k6K w - - 0 1", { depth: 30, multipv: 1 }, ac.signal);
    ac.abort();
    await expect(p).rejects.toBeTruthy();
    expect(f.stats.alive).toBe(0);
  });
  test("second crash during respawn still within budget → completes", async () => {
    const game = parsePgn(fixture("pgn", "scholars-mate.pgn"));
    const pos = gamePositions(game);
    // spawn 1 ok, crashes on pos 2; spawn 2 crashes at init; spawn 3 ok.
    let spawned = 0;
    const base = fakeEngineFactory({ crashOnFen: pos[2].fen, crashTimes: 1 });
    const flaky = fakeEngineFactory({ crashOnInit: 99 });
    const pool = new EnginePool({
      size: 1,
      maxRetries: 3,
      createPort: () => (++spawned === 2 ? flaky.create() : base.create()),
    });
    const evals = await analyzeGame(pool, game, { depth: 5, multipv: 2 });
    expect(evals).toHaveLength(8);
    pool.terminate();
  });
  test("one worker fails hard → siblings stop, run rejects promptly", async () => {
    const game = parsePgn(fixture("pgn", "chesscom-2-chess-bullet.pgn"));
    const pos = gamePositions(game);
    const f = fakeEngineFactory({ crashOnFen: pos[1].fen, crashTimes: 99, delayMs: 5 });
    const pool = new EnginePool({ size: 3, createPort: f.create, maxRetries: 1 });
    await expect(analyzeGame(pool, game, { depth: 5, multipv: 2 })).rejects.toThrow(/crashed/i);
    expect(f.stats.searches).toBeLessThan(pos.length);
    expect(pool.busy).toBe(false);
    pool.terminate();
  });
  test("idle termination only when hidden", async () => {
    let hidden = false;
    const f = fakeEngineFactory();
    const pool = new EnginePool({
      size: 1,
      createPort: f.create,
      idleMs: 10,
      isHidden: () => hidden,
    });
    await pool.warm();
    await new Promise((r) => setTimeout(r, 40));
    expect(pool.workerCount).toBe(1);
    hidden = true;
    await new Promise((r) => setTimeout(r, 40));
    expect(pool.workerCount).toBe(0);
  });
});
