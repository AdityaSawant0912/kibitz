"use client";
import type { GameReview, Label, MoveReview } from "@/lib/core/types";
import { LABEL_META, LabelGlyph } from "@/components/labels/LabelGlyph";
import { moveNo } from "./format";

const MARKED: Label[] = ["brilliant", "great", "miss", "mistake", "blunder"];

/**
 * Win% area chart (White up), phase bands, clickable label markers, current-position scrubber.
 * `winPcts[i]` = White win % at position i (undefined while still analysing).
 */
export function EvalGraph({
  winPcts,
  moves,
  phases,
  current,
  onSelect,
  compact = false,
}: {
  /** Small version (Summary tab): shorter, no phase captions, smaller markers. */
  compact?: boolean;
  winPcts: (number | undefined)[];
  moves?: MoveReview[];
  phases?: GameReview["phaseBoundaries"];
  current: number;
  onSelect: (position: number) => void;
}) {
  const n = Math.max(1, winPcts.length - 1);
  const X = (i: number) => (i / n) * 1000;
  const Y = (w: number) => 200 - w * 2;
  // Unknown positions (still analysing) carry the previous value forward.
  const filled: number[] = [];
  winPcts.forEach((w, i) => filled.push(w ?? (i ? filled[i - 1] : 50)));
  const pts = filled.map((w, i) => `${X(i).toFixed(1)},${Y(w).toFixed(1)}`);
  const line = `M${pts.join("L")}`;
  const area = `${line}L1000,200L0,200Z`;
  const bands: { from: number; to: number; ph: "opening" | "middlegame" | "endgame" }[] = [];
  const mg = phases?.middlegameStartPly;
  const eg = phases?.endgameStartPly;
  bands.push({ from: 0, to: mg ?? eg ?? n, ph: "opening" });
  if (mg !== undefined) bands.push({ from: mg, to: eg ?? n, ph: "middlegame" });
  if (eg !== undefined) bands.push({ from: eg, to: n, ph: "endgame" });

  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onSelect(Math.round(((e.clientX - r.left) / r.width) * n));
  };

  return (
    <div className={`relative w-full select-none ${compact ? "h-16" : "h-28 sm:h-32 frozen:h-16"}`}>
      <div
        className="absolute inset-0 cursor-crosshair overflow-hidden rounded-[var(--radius)] border border-line bg-[var(--eval-black)]"
        onPointerDown={pick}
        onPointerMove={(e) => e.buttons === 1 && pick(e)}
        aria-hidden="true"
      >
        <svg viewBox="0 0 1000 200" preserveAspectRatio="none" className="h-full w-full">
          {bands.map((b) => (
            <rect
              key={b.ph}
              x={X(b.from)}
              y="0"
              width={X(b.to) - X(b.from)}
              height="200"
              fill={`var(--phase-${b.ph})`}
            />
          ))}
          <path d={area} fill="var(--eval-white)" opacity="0.92" />
          <line
            x1="0"
            x2="1000"
            y1="100"
            y2="100"
            stroke="var(--line-strong)"
            strokeDasharray="4 6"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={line}
            fill="none"
            stroke="var(--graph-line)"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={X(current)}
            x2={X(current)}
            y1="0"
            y2="200"
            stroke="var(--accent)"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {bands.map((b) => (
          <span
            key={b.ph}
            className="pointer-events-none absolute top-1 font-mono text-[10px] tracking-wide text-[var(--fg-dim)] uppercase"
            style={{ left: `calc(${(b.from / n) * 100}% + 6px)` }}
          >
            {!compact && b.to - b.from > n * 0.2 ? b.ph : ""}
          </span>
        ))}
      </div>
      {moves
        ?.filter((m) => MARKED.includes(m.label))
        .map((m) => {
          const pos = m.ply + 1;
          const w = winPcts[pos] ?? 50;
          const at = {
            left: `${(pos / n) * 100}%`,
            top: `${Math.min(90, Math.max(10, 100 - w))}%`,
          };
          // Compact copy: decorative markers (the full graph below has the buttons).
          if (compact)
            return (
              <span
                key={m.ply}
                aria-hidden
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                style={at}
              >
                <LabelGlyph label={m.label} size={12} />
              </span>
            );
          return (
            <button
              key={m.ply}
              type="button"
              onClick={() => onSelect(pos)}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full focus-visible:outline-2 focus-visible:outline-[var(--focus)]"
              style={at}
              aria-label={`${moveNo(m.ply)} ${m.san}: ${LABEL_META[m.label].name}`}
              title={`${moveNo(m.ply)} ${m.san} — ${LABEL_META[m.label].name}`}
            >
              <LabelGlyph label={m.label} size={16} />
            </button>
          );
        })}
    </div>
  );
}
