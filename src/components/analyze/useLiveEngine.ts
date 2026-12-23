"use client";
// Live engine for one position: a dedicated worker, iterative deepening, MultiPV 3.
// Never mounted outside post-game pages.
import { useEffect, useMemo, useRef, useState } from "react";
import type { PositionEval } from "@/lib/core/types";
import { positionInfo } from "@/lib/engine/analyzeGame";
import { useSettings } from "@/lib/settings";

type Uci = import("@/lib/engine/uci").UciEngine;

const DEPTHS = [8, 12, 16, 20, 24, 28];

export type LiveEngine = ReturnType<typeof useLiveEngine>;

/** `on` keeps the worker alive; `fen` null = nothing to search right now. */
export function useLiveEngine(fen: string | null, on: boolean) {
  const hashMb = useSettings((s) => s.hashMb);
  const [info, setInfo] = useState<{ pe: PositionEval; nps: number } | null>(null);
  const [error, setError] = useState<string>();
  const engine = useRef<Uci | null>(null);
  const [engineTick, setEngineTick] = useState(0);
  const [run, setRun] = useState(0);
  const pos = useMemo(() => (fen ? positionInfo(fen, 0) : null), [fen]);

  // Start/stop the worker; free it on unmount (and when Next hides the page).
  useEffect(() => {
    if (!on) return;
    let alive = true;
    (async () => {
      const { UciEngine, workerPort, ENGINE_URL } = await import("@/lib/engine");
      const e = new UciEngine(workerPort(ENGINE_URL));
      try {
        await e.init({ hashMb: Math.min(hashMb, 64) });
      } catch (err) {
        e.terminate();
        throw err;
      }
      if (alive) engine.current = e;
      else e.terminate();
      setEngineTick((t) => t + 1);
    })().catch((e: Error) => alive && setError(`Engine failed to start: ${e.message}`));
    return () => {
      alive = false;
      engine.current?.terminate();
      engine.current = null;
    };
  }, [on, hashMb, run]);

  // Re-search whenever the position changes (or the engine becomes ready).
  useEffect(() => {
    const e = engine.current;
    if (!on || !e || !pos || pos.terminal) return;
    const ac = new AbortController();
    (async () => {
      for (const depth of DEPTHS) {
        const multipv = Math.min(3, pos.legalMoveCount);
        const r = await e.search(pos.fen, { depth, multipv }, ac.signal);
        if (ac.signal.aborted) return;
        const { fen, legalMoveCount } = pos;
        setInfo({ pe: { fen, ply: 0, lines: r.lines, legalMoveCount }, nps: r.nps });
      }
    })().catch((err: Error) => {
      if (!ac.signal.aborted) setError(`Engine stopped: ${err.message}`); // else: a newer position
    });
    return () => ac.abort();
  }, [pos, on, engineTick]);

  let current: PositionEval | undefined;
  if (on && pos?.terminal) current = { ...pos, ply: 0, lines: [] };
  else if (on && info?.pe.fen === fen) current = info?.pe;
  return {
    /** Eval of `fen`; undefined until the first depth is in. */
    current,
    /** Latest eval of any position: lets a bar hold its height until `current` arrives. */
    last: info?.pe,
    nps: info?.nps ?? 0,
    error,
    /** Fresh worker (after a crash). */
    restart: () => {
      setInfo(null);
      setError(undefined);
      setRun((r) => r + 1);
    },
  };
}
