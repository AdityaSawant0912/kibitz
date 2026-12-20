// Read-only SVG chessboard: last-move highlight, engine arrows, label badge on the destination
// square, flip, coordinates. Pieces: cburnett (GPLv2+, see /licenses/cburnett.txt).
import type { Color, Label } from "@/lib/core/types";
import { boardFromFen } from "@/lib/core/phases";
import { LABEL_META, LabelGlyph } from "@/components/labels/LabelGlyph";

export interface Arrow {
  from: string;
  to: string;
  kind: "best" | "alt";
}

const FILES = "abcdefgh";
const sqIndex = (s: string) => FILES.indexOf(s[0]) + 8 * (Number(s[1]) - 1);

export interface Slide {
  from: string;
  to: string;
}

/**
 * Slides for one move (UCI `e1g1` + its SAN): the piece, plus the rook when castling.
 * `reverse` = stepping back over that move (pieces return to their origin squares).
 */
export function slidesFor(uci: string | undefined, san = "", reverse = false): Slide[] {
  if (!uci) return [];
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const out: Slide[] = [{ from, to }];
  const rank = from[1];
  if (san.startsWith("O-O"))
    out.push(
      to[0] === "g" ? { from: `h${rank}`, to: `f${rank}` } : { from: `a${rank}`, to: `d${rank}` },
    );
  return reverse ? out.map((s) => ({ from: s.to, to: s.from })) : out;
}

export function Board({
  fen,
  orientation = "w",
  lastMove,
  arrows = [],
  badge,
  coordinates = true,
  label,
  slides = [],
  hide,
}: {
  fen: string;
  orientation?: Color;
  lastMove?: { from: string; to: string };
  arrows?: Arrow[];
  badge?: { square: string; label: Label };
  coordinates?: boolean;
  /** Accessible description of the position (e.g. "After 12. Nf3, best move"). */
  label?: string;
  /** Pieces now on `to` animate in from `from` (one move's worth; restarts when `fen` changes). */
  slides?: Slide[];
  /** Square whose piece is not drawn (it is being dragged). */
  hide?: string;
}) {
  const flip = orientation === "b";
  const xy = (i: number) => {
    const f = i % 8;
    const r = Math.floor(i / 8);
    return { x: (flip ? 7 - f : f) * 100, y: (flip ? r : 7 - r) * 100 };
  };
  const { sq } = boardFromFen(fen);
  const hl = lastMove ? [sqIndex(lastMove.from), sqIndex(lastMove.to)] : [];

  return (
    <svg
      viewBox="0 0 800 800"
      className="block aspect-square w-full touch-manipulation select-none"
      role="img"
      aria-label={label ?? "Chess board"}
    >
      <defs>
        {(["best", "alt"] as const).map((k) => (
          <marker
            key={k}
            id={`arrowhead-${k}`}
            viewBox="0 0 10 10"
            refX="5"
            refY="5"
            markerWidth="3.2"
            markerHeight="3.2"
            orient="auto-start-reverse"
          >
            <path d="M0 0L10 5L0 10z" fill={`var(--arrow-${k})`} />
          </marker>
        ))}
      </defs>
      {sq.map((_, i) => {
        const { x, y } = xy(i);
        const light = (i % 8) % 2 !== Math.floor(i / 8) % 2;
        return (
          <rect
            key={`s${i}`}
            x={x}
            y={y}
            width="100"
            height="100"
            fill={light ? "var(--sq-light)" : "var(--sq-dark)"}
          />
        );
      })}
      {hl.map((i, k) => {
        const { x, y } = xy(i);
        return (
          <rect
            key={`h${k}`}
            x={x}
            y={y}
            width="100"
            height="100"
            fill={k ? "var(--sq-to)" : "var(--sq-from)"}
          />
        );
      })}
      {coordinates &&
        Array.from({ length: 8 }, (_, k) => {
          const file = flip ? 7 - k : k;
          const rank = flip ? k + 1 : 8 - k;
          // bottom row squares: colour of (file, bottom rank)
          const bottomLight = (file + (flip ? 7 : 0)) % 2 !== 0;
          const leftLight = ((flip ? 7 : 0) + (rank - 1)) % 2 !== 0;
          return (
            <g key={`c${k}`} className="font-mono" fontSize="17" fontWeight="600">
              <text
                x={k * 100 + 94}
                y={792}
                textAnchor="end"
                fill={bottomLight ? "var(--sq-coord-light)" : "var(--sq-coord-dark)"}
              >
                {FILES[file]}
              </text>
              <text
                x={6}
                y={k * 100 + 20}
                fill={leftLight ? "var(--sq-coord-light)" : "var(--sq-coord-dark)"}
              >
                {rank}
              </text>
            </g>
          );
        })}
      {sq.map((p, i) => {
        if (!p || (hide && i === sqIndex(hide))) return null;
        const { x, y } = xy(i);
        const code = (p === p.toUpperCase() ? "w" : "b") + p.toUpperCase();
        const slide = slides.find((s) => sqIndex(s.to) === i);
        const o = slide && xy(sqIndex(slide.from));
        return (
          <image
            // New key per position so the slide animation restarts on every step.
            key={slide ? `p${i}-${fen}` : `p${i}`}
            href={`/pieces/cburnett/${code}.svg`}
            x={x}
            y={y}
            width="100"
            height="100"
            className={o ? "piece-slide" : undefined}
            style={
              o
                ? ({ "--dx": `${o.x - x}px`, "--dy": `${o.y - y}px` } as React.CSSProperties)
                : undefined
            }
          />
        );
      })}
      {arrows.map((a, k) => {
        const from = xy(sqIndex(a.from));
        const to = xy(sqIndex(a.to));
        const [x1, y1, x2, y2] = [from.x + 50, from.y + 50, to.x + 50, to.y + 50];
        const len = Math.hypot(x2 - x1, y2 - y1) || 1;
        const shorten = 28; // leave room for the head
        return (
          <line
            key={`a${k}`}
            x1={x1}
            y1={y1}
            x2={x2 - ((x2 - x1) / len) * shorten}
            y2={y2 - ((y2 - y1) / len) * shorten}
            stroke={`var(--arrow-${a.kind})`}
            strokeWidth={a.kind === "best" ? 17 : 13}
            strokeLinecap="round"
            markerEnd={`url(#arrowhead-${a.kind})`}
          />
        );
      })}
      {badge &&
        (() => {
          const { x, y } = xy(sqIndex(badge.square));
          // top-right corner, nudged inward on the board edge
          const bx = Math.min(x + 58, 752);
          const by = Math.max(y - 18, 2);
          return (
            <g key={`${badge.square}-${badge.label}`} className="board-badge">
              <title>{LABEL_META[badge.label].name}</title>
              <svg x={bx} y={by} width="46" height="46" viewBox="0 0 40 40" overflow="visible">
                <circle cx="20" cy="20" r="19" fill="var(--panel)" opacity="0.9" />
                <g transform="translate(2 2)">
                  <LabelGlyph label={badge.label} size={36} />
                </g>
              </svg>
            </g>
          );
        })()}
    </svg>
  );
}
