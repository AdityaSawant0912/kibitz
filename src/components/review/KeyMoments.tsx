import type { KeyMoment, MoveReview } from "@/lib/core/types";
import { LABEL_META, LabelGlyph } from "@/components/labels/LabelGlyph";
import { moveNo } from "./format";

const KIND: Record<KeyMoment["kind"], string> = {
  swing: "Big swing",
  "missed-win": "Missed win",
  "first-blunder": "First blunder",
  "turning-point": "Turning point",
};

export function KeyMoments({
  moments,
  moves,
  current,
  onSelect,
}: {
  moments: KeyMoment[];
  moves: MoveReview[];
  current: number;
  onSelect: (position: number) => void;
}) {
  if (!moments.length) return <p className="text-sm text-fg-dim">No big swings in this game.</p>;
  return (
    <ol className="flex flex-col gap-1" aria-label="Key moments">
      {moments.map((k) => {
        const m = moves[k.ply];
        const active = current === k.ply + 1;
        return (
          <li key={k.ply}>
            <button
              type="button"
              onClick={() => onSelect(k.ply + 1)}
              aria-current={active || undefined}
              className={`flex w-full items-center gap-3 rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-[var(--focus)] ${active ? "bg-panel-2 ring-1 ring-[var(--accent)]" : "hover:bg-panel-2"}`}
            >
              <LabelGlyph label={m.label} size={20} title={LABEL_META[m.label].name} />
              <span className="font-mono tabular-nums">
                {moveNo(k.ply)} {m.san}
              </span>
              <span className="text-fg-dim">{KIND[k.kind]}</span>
              <span
                className={`ml-auto font-mono text-xs tabular-nums ${k.epDelta < 0 ? "text-[var(--label-blunder)]" : "text-[var(--label-best)]"}`}
              >
                {k.epDelta > 0 ? "+" : "−"}
                {Math.abs(k.epDelta * 100).toFixed(0)}%
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
