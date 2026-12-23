"use client";
// Accessible input layer over the SVG board: one button per square (keyboard + click), plus
// drag and drop: the piece follows the pointer while the board hides it on its origin square.
import { useRef, useState } from "react";
import type { Color } from "@/lib/core/types";

const FILES = "abcdefgh";

/** square → FEN piece char, for a FEN's board. */
export function piecesOf(fen: string): Record<string, string> {
  const out: Record<string, string> = {};
  fen
    .split(" ")[0]
    .split("/")
    .forEach((row, r) => {
      let f = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) f += Number(ch);
        else out[`${FILES[f++]}${8 - r}`] = ch;
      }
    });
  return out;
}
const NAMES: Record<string, string> = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};

export function SquareOverlay({
  pieces,
  orientation,
  selected,
  targets,
  onSquare,
  onDrag,
  canDrag,
  onDragStart,
  onDragEnd,
}: {
  /** square → FEN piece char */
  pieces: Record<string, string>;
  orientation: Color;
  selected?: string;
  targets?: Set<string>;
  /** Click / Enter / Space on a square. */
  onSquare: (sq: string) => void;
  /** Pointer went down on `from` and up on a different square `to` (mouse or touch). */
  onDrag?: (from: string, to: string) => void;
  /** Squares whose piece can be picked up and dragged. */
  canDrag?: (sq: string) => boolean;
  /** A drag really started (pointer moved): hide the piece on `sq`, show targets. */
  onDragStart?: (sq: string) => void;
  onDragEnd?: () => void;
}) {
  const squares: string[] = [];
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 8; col++) {
      const f = orientation === "w" ? col : 7 - col;
      const r = orientation === "w" ? 7 - row : row;
      squares.push(`${FILES[f]}${r + 1}`);
    }
  const drag = useRef<{
    from: string | null;
    suppressClick: boolean;
    start: { x: number; y: number } | null;
    active: boolean;
  }>({ from: null, suppressClick: false, start: null, active: false });
  /** Floating piece under the pointer (container-relative px). */
  const [ghost, setGhost] = useState<{ code: string; x: number; y: number } | null>(null);
  const endDrag = () => {
    if (drag.current.active) onDragEnd?.();
    drag.current = { ...drag.current, from: null, start: null, active: false };
    setGhost(null);
  };
  // Square under the pointer from coordinates (touch keeps targeting the origin, so don't trust e.target).
  const at = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const col = Math.floor(((e.clientX - r.left) / r.width) * 8);
    const row = Math.floor(((e.clientY - r.top) / r.height) * 8);
    return col < 0 || col > 7 || row < 0 || row > 7 ? null : squares[row * 8 + col];
  };
  return (
    <div
      className="absolute inset-0 grid touch-none grid-cols-8 grid-rows-8"
      onPointerDown={(e) => {
        const from = at(e);
        drag.current.from = from;
        drag.current.suppressClick = false; // a mouse drag fires no button click, so clear any stale flag here
        drag.current.active = false;
        drag.current.start = from && canDrag?.(from) ? { x: e.clientX, y: e.clientY } : null;
      }}
      onPointerMove={(e) => {
        const { from, start } = drag.current;
        if (!from || !start) return;
        if (!drag.current.active) {
          if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4) return;
          drag.current.active = true;
          // Capture only now: capturing on pointerdown would retarget plain clicks away from
          // the square buttons.
          e.currentTarget.setPointerCapture(e.pointerId);
          onDragStart?.(from);
        }
        const r = e.currentTarget.getBoundingClientRect();
        const p = pieces[from];
        if (!p) return endDrag(); // the position changed and the piece is gone
        setGhost({
          code: (p === p.toUpperCase() ? "w" : "b") + p.toUpperCase(),
          x: e.clientX - r.left,
          y: e.clientY - r.top,
        });
      }}
      onPointerCancel={endDrag}
      onKeyDown={() => {
        drag.current.suppressClick = false; // keyboard activation is never part of a drag
      }}
      onPointerUp={(e) => {
        const to = at(e);
        const { from, active } = drag.current;
        if (from && to && to !== from && onDrag) {
          drag.current.suppressClick = true;
          onDrag(from, to);
        } else if (active) drag.current.suppressClick = true; // dropped back: not a click
        endDrag();
      }}
      role="group"
      aria-label="Board squares"
    >
      {squares.map((sq) => {
        const p = pieces[sq];
        const name = p
          ? `${p === p.toUpperCase() ? "white" : "black"} ${NAMES[p.toLowerCase()]}`
          : "empty";
        const isTarget = targets?.has(sq);
        return (
          <button
            key={sq}
            type="button"
            data-square={sq}
            aria-label={`${sq}, ${name}${isTarget ? ", legal move" : ""}`}
            aria-pressed={selected === sq}
            onClick={() => {
              if (drag.current.suppressClick) drag.current.suppressClick = false;
              else onSquare(sq);
            }}
            className={`relative outline-none focus-visible:z-10 focus-visible:ring-4 focus-visible:ring-[var(--focus)] focus-visible:ring-inset ${
              selected === sq ? "bg-[var(--sq-to)]" : ""
            }`}
          >
            {isTarget && (
              <span
                aria-hidden
                className={`absolute rounded-full ${p ? "inset-[6%] border-[5px] border-[rgb(10_14_21/0.35)]" : "inset-[38%] bg-[rgb(10_14_21/0.3)]"}`}
              />
            )}
          </button>
        );
      })}
      {ghost && (
        // eslint-disable-next-line @next/next/no-img-element -- tiny local SVG, follows the pointer
        <img
          src={`/pieces/cburnett/${ghost.code}.svg`}
          alt=""
          aria-hidden
          draggable={false}
          className="pointer-events-none absolute z-20 w-[12.5%] -translate-x-1/2 -translate-y-1/2 drop-shadow-lg"
          style={{ left: ghost.x, top: ghost.y }}
        />
      )}
    </div>
  );
}

/** Piece choice for a promotion, over the board. Escape or the backdrop cancels. */
export function PromotionPicker({
  color,
  onPick,
  onCancel,
}: {
  color: Color;
  onPick: (piece: "q" | "r" | "b" | "n") => void;
  onCancel: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-label="Promote to"
      className="absolute inset-0 z-30 grid place-items-center bg-black/50"
      onPointerDown={(e) => e.target === e.currentTarget && onCancel()}
      onKeyDown={(e) => e.key === "Escape" && onCancel()}
    >
      <div className="flex gap-1 rounded-[var(--radius)] border border-line bg-panel p-2 shadow-[var(--shadow)]">
        {(["q", "r", "b", "n"] as const).map((k, i) => (
          <button
            key={k}
            type="button"
            autoFocus={i === 0}
            onClick={() => onPick(k)}
            aria-label={NAMES[k]}
            className="size-16 rounded-[var(--radius-sm)] p-1 hover:bg-panel-2 focus-visible:outline-2 focus-visible:outline-[var(--focus)]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- tiny local SVG */}
            <img src={`/pieces/cburnett/${color}${k.toUpperCase()}.svg`} alt="" draggable={false} />
          </button>
        ))}
      </div>
    </div>
  );
}
