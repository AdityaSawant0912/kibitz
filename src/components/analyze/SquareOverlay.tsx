"use client";
// Accessible input layer over the SVG board: one button per square (keyboard + click + drag).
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
}: {
  /** square → FEN piece char */
  pieces: Record<string, string>;
  orientation: Color;
  selected?: string;
  targets?: Set<string>;
  /** `drag` = pointer released on a different square than it went down on. */
  onSquare: (sq: string, how: "click" | "drop") => void;
}) {
  const squares: string[] = [];
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 8; col++) {
      const f = orientation === "w" ? col : 7 - col;
      const r = orientation === "w" ? 7 - row : row;
      squares.push(`${FILES[f]}${r + 1}`);
    }
  let downOn: string | null = null;
  return (
    <div
      className="absolute inset-0 grid grid-cols-8 grid-rows-8"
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
            onPointerDown={(e) => {
              downOn = sq;
              (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
            }}
            onPointerUp={() => {
              if (downOn && downOn !== sq) onSquare(sq, "drop");
              downOn = null;
            }}
            onClick={() => onSquare(sq, "click")}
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
