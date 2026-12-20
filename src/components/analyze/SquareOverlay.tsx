"use client";
// Accessible input layer over the SVG board: one button per square (keyboard + click + drag).
import { useRef } from "react";
import type { Color } from "@/lib/core/types";

const FILES = "abcdefgh";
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
}) {
  const squares: string[] = [];
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 8; col++) {
      const f = orientation === "w" ? col : 7 - col;
      const r = orientation === "w" ? 7 - row : row;
      squares.push(`${FILES[f]}${r + 1}`);
    }
  const drag = useRef<{ from: string | null; suppressClick: boolean }>({
    from: null,
    suppressClick: false,
  });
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
        drag.current.from = at(e);
        drag.current.suppressClick = false; // a mouse drag fires no button click, so clear any stale flag here
      }}
      onKeyDown={() => {
        drag.current.suppressClick = false; // keyboard activation is never part of a drag
      }}
      onPointerUp={(e) => {
        const to = at(e);
        const { from } = drag.current;
        if (from && to && to !== from && onDrag) {
          drag.current.suppressClick = true;
          onDrag(from, to);
        }
        drag.current.from = null;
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
    </div>
  );
}
