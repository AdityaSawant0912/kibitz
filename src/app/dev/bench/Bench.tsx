"use client";

import { useState } from "react";
import { DEFAULT_MULTIPV, PRESETS, type PresetId } from "@/lib/core/config";
import { parsePgn } from "@/lib/core/pgn";
import {
  analyzeGame,
  defaultPoolSize,
  ENGINE_URL,
  EnginePool,
  gamePositions,
  workerPort,
} from "@/lib/engine";
import { BENCH_PGN } from "@/lib/engine/benchGame";

export interface BenchResult {
  preset: PresetId;
  depth: number;
  poolSize: number;
  positions: number;
  seconds: number;
  firstResultMs: number;
  positionsPerSec: number;
  npsPerWorker: number;
  heapMb?: number;
  engine: string;
  at: number;
}

export const BENCH_KEY = "kibitz.bench";

async function runOnce(
  preset: PresetId,
  poolSize: number,
  signal: AbortSignal,
): Promise<BenchResult> {
  const game = parsePgn(BENCH_PGN);
  const pool = new EnginePool({ size: poolSize, createPort: () => workerPort(ENGINE_URL) });
  try {
    const engine = await pool.warm();
    const depth = PRESETS[preset].depth;
    const t0 = performance.now();
    let first = 0;
    await analyzeGame(pool, game, {
      depth,
      multipv: DEFAULT_MULTIPV,
      signal,
      onProgress: () => {
        if (!first) first = performance.now() - t0;
      },
    });
    const seconds = (performance.now() - t0) / 1000;
    const positions = gamePositions(game).length;
    const mem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    return {
      preset,
      depth,
      poolSize,
      positions,
      seconds,
      firstResultMs: first,
      positionsPerSec: positions / seconds,
      npsPerWorker: 0,
      heapMb: mem ? mem.usedJSHeapSize / 1e6 : undefined,
      engine,
      at: Date.now(),
    };
  } finally {
    pool.terminate();
  }
}

async function measureNps(signal: AbortSignal): Promise<number> {
  const pool = new EnginePool({ size: 1, createPort: () => workerPort(ENGINE_URL) });
  try {
    await pool.warm();
    const r = await pool.run(
      [
        {
          index: 0,
          fen: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
          multipv: 1,
        },
      ],
      { movetimeMs: 2000 },
      { signal },
    );
    return r.get(0)?.nps ?? 0;
  } finally {
    pool.terminate();
  }
}

export function Bench() {
  const [rows, setRows] = useState<BenchResult[]>([]);
  const [status, setStatus] = useState<string>("");
  const [busy, setBusy] = useState<AbortController | null>(null);
  const max =
    typeof navigator !== "undefined" ? Math.min(navigator.hardwareConcurrency || 2, 8) : 4;

  async function run(plan: { preset: PresetId; pool: number }[]) {
    const ac = new AbortController();
    setBusy(ac);
    try {
      setStatus("Measuring single-worker NPS…");
      const nps = await measureNps(ac.signal);
      for (const p of plan) {
        if (ac.signal.aborted) break;
        setStatus(`${PRESETS[p.preset].label}, ${p.pool} worker(s)…`);
        const r = { ...(await runOnce(p.preset, p.pool, ac.signal)), npsPerWorker: nps };
        setRows((rs) => [...rs, r]);
        if (p.preset === "standard") localStorage.setItem(BENCH_KEY, JSON.stringify(r));
      }
      setStatus("Done.");
    } catch (e) {
      setStatus(ac.signal.aborted ? "Cancelled." : `Error: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  const def = defaultPoolSize();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {(Object.keys(PRESETS) as PresetId[]).map((p) => (
          <button
            key={p}
            disabled={!!busy}
            onClick={() => run([{ preset: p, pool: def }])}
            className="border-line bg-panel rounded-md border px-3 py-2 disabled:opacity-50"
          >
            {PRESETS[p].label} (d{PRESETS[p].depth}, {def}w)
          </button>
        ))}
        <button
          disabled={!!busy}
          onClick={() =>
            run(
              Array.from({ length: max }, (_, i) => ({ preset: "standard" as const, pool: i + 1 })),
            )
          }
          className="border-line bg-panel rounded-md border px-3 py-2 disabled:opacity-50"
        >
          Pool sweep 1…{max} (Standard)
        </button>
        {busy && (
          <button
            onClick={() => busy.abort()}
            className="rounded-md border border-red-500 px-3 py-2"
          >
            Cancel
          </button>
        )}
      </div>
      <p role="status" className="text-fg-dim font-mono text-sm" data-testid="bench-status">
        {status}
      </p>
      <table className="w-full font-mono text-sm tabular-nums" data-testid="bench-table">
        <thead className="text-fg-dim text-left">
          <tr>
            <th>preset</th>
            <th>workers</th>
            <th>positions</th>
            <th>total s</th>
            <th>first ms</th>
            <th>pos/s</th>
            <th>kN/s/worker</th>
            <th>heap MB</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.at} className="border-line border-t">
              <td>{r.preset}</td>
              <td>{r.poolSize}</td>
              <td>{r.positions}</td>
              <td>{r.seconds.toFixed(1)}</td>
              <td>{Math.round(r.firstResultMs)}</td>
              <td>{r.positionsPerSec.toFixed(2)}</td>
              <td>{Math.round(r.npsPerWorker / 1000)}</td>
              <td>{r.heapMb?.toFixed(0) ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows[0] && <p className="text-fg-dim text-xs">Engine: {rows[0].engine}</p>}
    </div>
  );
}
