"use client";
import { Chess } from "chess.js";
import { useState } from "react";
import type { Color, EngineLine } from "@/lib/core/types";
import { EvalBar } from "@/components/review/EvalBar";
import { evalText, whiteWin } from "@/components/review/format";
import { track } from "@/lib/analytics";
import { useLiveEngine, type LiveEngine } from "./useLiveEngine";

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

export function EngineCard({
  live,
  action,
  children,
}: {
  live: LiveEngine;
  /** Right of the heading (e.g. an on/off switch). */
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby="engine-h"
      className="rounded-[var(--radius-lg)] border border-line bg-panel p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="engine-h" className="font-display font-semibold">
          Engine
        </h2>
        {action}
      </div>
      <p className="mt-1 text-xs text-fg-dim">
        Don&apos;t use engine assistance during live games.
      </p>
      {live.error && (
        <p role="alert" className="mt-2 text-sm text-[var(--danger)]">
          {live.error}{" "}
          <button type="button" onClick={live.restart} className="underline underline-offset-2">
            Restart engine
          </button>
        </p>
      )}
      {children}
    </section>
  );
}

/** "depth 16 · 370k nodes/s", or what is happening instead. */
export function EngineStatus({ live }: { live: LiveEngine }) {
  const pe = live.current;
  return (
    <p className="font-mono text-xs text-fg-faint tabular-nums" aria-live="off">
      {pe?.terminal
        ? pe.terminal === "checkmate"
          ? "Checkmate"
          : "Stalemate"
        : pe
          ? `depth ${pe.lines[0]?.depth ?? 0} · ${Math.round(live.nps / 1000)}k nodes/s`
          : live.error
            ? "stopped"
            : "thinking…"}
    </p>
  );
}

/** Up to three best lines. Keeps the height of three so the page doesn't jump. */
export function EngineLines({ live }: { live: LiveEngine }) {
  const pe = live.current;
  return (
    <ol className="flex min-h-18 flex-col gap-1.5">
      {pe?.lines.map((l) => {
        const t = lineText(pe.fen, l);
        return (
          <li key={l.multipv} className="flex gap-2 text-sm">
            <span className="w-14 shrink-0 font-mono font-semibold tabular-nums">{t.score}</span>
            <span className="truncate font-mono text-fg-dim">{t.san}</span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Analyze tab: off until the user presses the switch (spec §8.4), with its own eval bar.
 * `fen` null = no valid position to search (e.g. while the setup editor is open).
 */
export function EnginePanel({ fen, orientation }: { fen: string | null; orientation: Color }) {
  const [on, setOn] = useState(false);
  const live = useLiveEngine(fen, on);
  return (
    <EngineCard
      live={live}
      action={
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="engine-h"
          onClick={() => {
            setOn((v) => !v);
            track("engine.toggle", { on: !on });
            live.restart();
          }}
          className={`rounded-full px-4 py-1.5 text-sm font-medium ${on ? "bg-accent text-[var(--accent-fg)]" : "border border-line text-fg-dim hover:text-fg"}`}
        >
          <span aria-hidden="true">{on ? "On" : "Off"}</span>
        </button>
      }
    >
      {on && !fen && (
        <p className="mt-3 text-sm text-fg-dim">Paused while you edit the position.</p>
      )}
      {on && fen && (
        <div className="mt-3 grid grid-cols-[18px_1fr] gap-3">
          <div className="h-28">
            <EvalBar
              winPct={whiteWin(live.current ?? live.last)}
              text={evalText(live.current)}
              orientation={orientation}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <EngineStatus live={live} />
            <EngineLines live={live} />
          </div>
        </div>
      )}
    </EngineCard>
  );
}
