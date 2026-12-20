"use client";
// Live engine for the Analyze tab: one dedicated worker, iterative deepening, MultiPV 3.
// Off until the user presses Start (spec §8.4). Never mounted outside post-game pages.
import { Chess } from "chess.js";
import { useEffect, useRef, useState } from "react";
import type { EngineLine } from "@/lib/core/types";
import { winPctFromCp } from "@/lib/core/winpct";
import { EvalBar } from "@/components/review/EvalBar";
import { useSettings } from "@/lib/settings";
import { track } from "@/lib/analytics";

type Uci = import("@/lib/engine/uci").UciEngine;

const DEPTHS = [8, 12, 16, 20, 24, 28];

function lineText(fen: string, l: EngineLine): { score: string; san: string } {
  const score =
    l.mate !== undefined
      ? `${l.mate < 0 ? "−" : ""}M${Math.abs(l.mate)}`
      : `${(l.scoreCp ?? 0) > 0 ? "+" : (l.scoreCp ?? 0) < 0 ? "−" : ""}${Math.abs((l.scoreCp ?? 0) / 100).toFixed(2)}`;
  const c = new Chess(fen);
  const sans: string[] = [];
  for (const u of l.pv.slice(0, 10)) {
    try {
      sans.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
    } catch {
      break;
    }
  }
  return { score, san: sans.join(" ") };
}

/** `fen` null = no valid position to search (e.g. while the setup editor is open). */
export function EnginePanel({ fen, orientation }: { fen: string | null; orientation: "w" | "b" }) {
  const hashMb = useSettings((s) => s.hashMb);
  const [on, setOn] = useState(false);
  const [info, setInfo] = useState<{
    fen: string;
    lines: EngineLine[];
    depth: number;
    nps: number;
  } | null>(null);
  const [error, setError] = useState<string>();
  const engine = useRef<Uci | null>(null);
  const [engineTick, setEngineTick] = useState(0);

  // Start/stop the worker with the toggle; free it on unmount.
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
  }, [on, hashMb]);

  // Re-search whenever the position changes (or the engine becomes ready).
  useEffect(() => {
    const e = engine.current;
    if (!on || !e || !fen) return;
    const ac = new AbortController();
    (async () => {
      for (const depth of DEPTHS) {
        const r = await e.search(fen, { depth, multipv: 3 }, ac.signal);
        if (ac.signal.aborted) return;
        setInfo({ fen, lines: r.lines, depth: r.depth, nps: r.nps });
      }
    })().catch((err: Error) => {
      if (!ac.signal.aborted) setError(`Engine stopped: ${err.message}`); // else: a newer position
    });
    return () => ac.abort();
  }, [fen, on, engineTick]);

  const shown = info && info.fen === fen ? info : null;
  const best = shown?.lines[0];
  const white = best
    ? winPctFromCp(best.mate !== undefined ? (best.mate > 0 ? 10000 : -10000) : (best.scoreCp ?? 0))
    : 50;

  return (
    <section
      aria-labelledby="engine-h"
      className="rounded-[var(--radius-lg)] border border-line bg-panel p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="engine-h" className="font-display font-semibold">
          Engine
        </h2>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="engine-h"
          onClick={() => {
            setOn((v) => !v);
            track("engine.toggle", { on: !on });
            setInfo(null);
            setError(undefined);
          }}
          className={`rounded-full px-4 py-1.5 text-sm font-medium ${on ? "bg-accent text-[var(--accent-fg)]" : "border border-line text-fg-dim hover:text-fg"}`}
        >
          <span aria-hidden="true">{on ? "On" : "Off"}</span>
        </button>
      </div>
      <p className="mt-1 text-xs text-fg-dim">
        Don&apos;t use engine assistance during live games.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-[var(--danger)]">
          {error}
        </p>
      )}
      {on && !fen && (
        <p className="mt-3 text-sm text-fg-dim">Paused while you edit the position.</p>
      )}
      {on && fen && (
        <div className="mt-3 grid grid-cols-[18px_1fr] gap-3">
          <div className="h-28">
            <EvalBar
              winPct={white}
              text={best ? lineText(fen, best).score : "…"}
              orientation={orientation}
            />
          </div>
          <div className="min-w-0">
            <p className="mb-2 font-mono text-xs text-fg-faint tabular-nums" aria-live="off">
              {shown
                ? `depth ${shown.depth} · ${Math.round(shown.nps / 1000)}k nodes/s`
                : "thinking…"}
            </p>
            <ol className="flex flex-col gap-1.5">
              {(shown?.lines ?? []).map((l) => {
                const t = lineText(fen, l);
                return (
                  <li key={l.multipv} className="flex gap-2 text-sm">
                    <span className="w-14 shrink-0 font-mono font-semibold tabular-nums">
                      {t.score}
                    </span>
                    <span className="truncate font-mono text-fg-dim">{t.san}</span>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      )}
    </section>
  );
}
