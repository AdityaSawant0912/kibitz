import type { MoveReview } from "@/lib/core/types";
import { LABEL_META, LabelGlyph } from "@/components/labels/LabelGlyph";
import { moveNo } from "./format";

/** "12.3 s" or "1:05". */
const dur = (ms: number) => {
  if (ms < 59_950) return `${(ms / 1000).toFixed(1)} s`;
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/**
 * Time spent per move, White up / Black down. Mistakes and blunders carry their glyph (not just
 * colour). The bars are a visual aid; the same information is in the list below for AT/keyboard.
 */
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
  const slowest = moves
    .filter((m) => m.timeSpentMs !== undefined)
    .sort((a, b) => b.timeSpentMs! - a.timeSpentMs!)
    .slice(0, 5);
  const bad = (m: MoveReview) => m.label === "blunder" || m.label === "mistake";
  return (
    <div>
      <div
        className="relative h-48 w-full rounded-[var(--radius)] border border-line bg-panel-2"
        aria-hidden="true"
      >
        <div className="absolute inset-x-0 top-1/2 border-t border-line-strong" />
        {moves.map((m, i) => {
          const v = m.timeSpentMs;
          if (v === undefined) return null;
          const h = (v / max) * 46;
          const left = `${(i / n) * 100}%`;
          const up = m.color === "w";
          return (
            <div key={i}>
              <div
                className="absolute cursor-pointer"
                onClick={() => onSelect(i + 1)}
                title={`${moveNo(m.ply)} ${m.san}: ${dur(v)}`}
                style={{
                  left,
                  width: `${Math.max(0.4, 100 / n - 0.3)}%`,
                  height: `${h}%`,
                  [up ? "bottom" : "top"]: "50%",
                  background: bad(m)
                    ? `var(--label-${m.label})`
                    : up
                      ? "var(--eval-white)"
                      : "var(--fg-faint)",
                }}
              />
              {bad(m) && (
                <span
                  className="absolute -translate-x-1/4"
                  style={{ left, [up ? "bottom" : "top"]: `calc(50% + ${h}% + 2px)` }}
                >
                  <LabelGlyph label={m.label} size={12} />
                </span>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-2 flex justify-between font-mono text-xs text-fg-faint" aria-hidden="true">
        <span>White ↑</span>
        <span>longest {dur(max)}</span>
        <span>Black ↓</span>
      </p>
      <h3 className="mt-5 mb-2 text-xs font-semibold tracking-wide text-fg-dim uppercase">
        Longest thinks
      </h3>
      <ol className="flex flex-col gap-0.5 text-sm">
        {slowest.map((m) => (
          <li key={m.ply}>
            <button
              type="button"
              onClick={() => onSelect(m.ply + 1)}
              className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2 py-1 text-left hover:bg-panel-2"
            >
              <LabelGlyph label={m.label} size={16} title={LABEL_META[m.label].name} />
              <span className="font-mono tabular-nums">
                {moveNo(m.ply)} {m.san}
              </span>
              <span className="ml-auto font-mono text-xs text-fg-dim tabular-nums">
                {dur(m.timeSpentMs!)}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
