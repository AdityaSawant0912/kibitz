import type { MoveReview } from "@/lib/core/types";
import { fmtClock } from "./format";

/** Seconds spent per move, White up / Black down, blunders marked. */
export function TimeChart({
  moves,
  onSelect,
}: {
  moves: MoveReview[];
  onSelect: (position: number) => void;
}) {
  const spent = moves.map((m) => m.timeSpentMs);
  if (!spent.some((v) => v !== undefined))
    return <p className="text-sm text-fg-dim">No clock data in this game.</p>;
  const max = Math.max(1, ...spent.map((v) => v ?? 0));
  const n = moves.length;
  return (
    <div>
      <div
        className="relative h-48 w-full rounded-[var(--radius)] border border-line bg-panel-2"
        role="img"
        aria-label="Time spent per move"
      >
        <div className="absolute inset-x-0 top-1/2 border-t border-line-strong" />
        {moves.map((m, i) => {
          const v = m.timeSpentMs;
          if (v === undefined) return null;
          const h = (v / max) * 48;
          const bad = m.label === "blunder" || m.label === "mistake";
          return (
            <button
              key={i}
              type="button"
              tabIndex={-1}
              onClick={() => onSelect(i + 1)}
              title={`${m.san}: ${fmtClock(v)}s`}
              className="absolute"
              style={{
                left: `${(i / n) * 100}%`,
                width: `${Math.max(0.4, 100 / n - 0.3)}%`,
                height: `${h}%`,
                [m.color === "w" ? "bottom" : "top"]: "50%",
                background: bad
                  ? `var(--label-${m.label})`
                  : m.color === "w"
                    ? "var(--eval-white)"
                    : "var(--fg-faint)",
              }}
            />
          );
        })}
      </div>
      <p className="mt-2 flex justify-between font-mono text-xs text-fg-faint">
        <span>White ↑</span>
        <span>longest {fmtClock(max)}s</span>
        <span>Black ↓</span>
      </p>
    </div>
  );
}
