import { Chess } from "chess.js";
import type { ParsedGame, PositionEval } from "@/lib/core/types";
import type { EnginePool, Job } from "./pool";
import type { SearchResult } from "./uci";

/** Per-position watchdog (spec §6.2). */
export const DEFAULT_TIMEOUT_MS = 15_000;

export interface PositionInfo {
  index: number;
  fen: string;
  legalMoveCount: number;
  terminal?: "checkmate" | "stalemate";
}

/** Position key without move counters, so repetitions dedupe. */
export const epd = (fen: string) => fen.split(" ").slice(0, 4).join(" ");

/** n+1 positions: before ply 0 … after the last ply. */
export function gamePositions(game: ParsedGame): PositionInfo[] {
  const fens = [game.initialFen, ...game.plies.map((p) => p.fenAfter)];
  return fens.map(positionInfo);
}

export function positionInfo(fen: string, index: number): PositionInfo {
  const c = new Chess(fen);
  const legalMoveCount = c.moves().length;
  const terminal = legalMoveCount === 0 ? (c.isCheckmate() ? "checkmate" : "stalemate") : undefined;
  return { index, fen, legalMoveCount, terminal };
}

export interface AnalyzeOptions {
  depth?: number;
  movetimeMs?: number;
  multipv: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Already-known evals by position index (progressive resume). */
  known?: Map<number, PositionEval>;
  focus?: () => number;
  onProgress?: (done: number, total: number, pe: PositionEval) => void;
}

function toEval(pos: PositionInfo, r: SearchResult): PositionEval {
  return {
    fen: pos.fen,
    ply: pos.index,
    lines: r.lines,
    bestMoveUci: r.bestMove,
    legalMoveCount: pos.legalMoveCount,
    degraded: r.degraded || undefined,
  };
}

/** Analyse every distinct non-terminal position once; returns evals ordered by index. */
export async function analyzeGame(
  pool: EnginePool,
  game: ParsedGame,
  o: AnalyzeOptions,
): Promise<PositionEval[]> {
  const positions = gamePositions(game);
  const out: (PositionEval | undefined)[] = positions.map((p) =>
    p.terminal
      ? { fen: p.fen, ply: p.index, lines: [], legalMoveCount: 0, terminal: p.terminal }
      : o.known?.get(p.index),
  );
  const total = positions.length;
  let done = out.filter(Boolean).length;

  // Dedupe: first index per EPD gets analysed; duplicates copy its result.
  const firstByEpd = new Map<string, number>();
  const dupes = new Map<number, number[]>();
  const jobs: Job[] = [];
  for (const p of positions) {
    if (out[p.index]) continue;
    const k = epd(p.fen);
    const first = firstByEpd.get(k);
    if (first !== undefined) {
      dupes.set(first, [...(dupes.get(first) ?? []), p.index]);
      continue;
    }
    firstByEpd.set(k, p.index);
    jobs.push({
      index: p.index,
      fen: p.fen,
      multipv: Math.max(1, Math.min(o.multipv, p.legalMoveCount)),
    });
  }

  const focus = o.focus;
  await pool.run(
    jobs,
    { depth: o.depth, movetimeMs: o.movetimeMs, timeoutMs: o.timeoutMs ?? DEFAULT_TIMEOUT_MS },
    {
      signal: o.signal,
      priority: focus ? (i) => Math.abs(i - focus()) : undefined,
      onResult: (job, r) => {
        for (const idx of [job.index, ...(dupes.get(job.index) ?? [])]) {
          const pe = toEval(positions[idx], r);
          out[idx] = pe;
          done++;
          o.onProgress?.(done, total, pe);
        }
      },
    },
  );
  return out.map((pe, i) => {
    if (!pe) throw new Error(`Position ${i} was not analysed`);
    return pe;
  });
}
