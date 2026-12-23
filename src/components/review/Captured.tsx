import type { Color } from "@/lib/core/types";

const NAMES = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen" };
type Piece = keyof typeof NAMES;

/**
 * Pieces `by` has captured, as small icons, and "+N" when that side is ahead (never "−N").
 * Icons shrink in a narrow `@container` so the player's name keeps its room.
 */
export function Captured({ by, pieces, lead }: { by: Color; pieces: string[]; lead: number }) {
  const groups = (Object.keys(NAMES) as Piece[])
    .map((type) => ({ type, count: pieces.filter((p) => p === type).length }))
    .filter((g) => g.count > 0);
  const label = groups.map((g) => `${g.count} ${NAMES[g.type]}${g.count > 1 ? "s" : ""}`);
  return (
    <>
      {groups.length > 0 && (
        // Board-square background: both piece colours stay readable in every theme.
        <span
          role="img"
          aria-label={`Captured by ${by === "w" ? "White" : "Black"}: ${label.join(", ")}`}
          className="flex shrink-0 gap-0.5 rounded bg-[var(--sq-dark)] px-0.5"
        >
          {groups.map((g) => (
            <span key={g.type} className="flex">
              {Array.from({ length: g.count }, (_, i) => (
                // eslint-disable-next-line @next/next/no-img-element -- tiny static SVG
                <img
                  key={i}
                  src={`/pieces/cburnett/${by === "w" ? "b" : "w"}${g.type.toUpperCase()}.svg`}
                  alt=""
                  className={`size-4.5 max-w-none @max-md:size-3.5 ${i ? "-ml-2.5 @max-md:-ml-2.25" : ""}`}
                />
              ))}
            </span>
          ))}
        </span>
      )}
      {lead > 0 && (
        <span className="shrink-0 font-mono text-xs font-semibold text-fg-dim tabular-nums">
          +{lead}
          <span className="sr-only"> {lead === 1 ? "point" : "points"} ahead</span>
        </span>
      )}
    </>
  );
}
