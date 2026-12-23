"use client";
import { memo, useEffect, useRef } from "react";
import type { MoveReview, ParsedPly } from "@/lib/core/types";
import { LABEL_META, LabelGlyph } from "@/components/labels/LabelGlyph";

/** Two-column SAN list. `current` = position index (ply p is the move into position p+1). */
export const MoveList = memo(function MoveList({
  plies,
  moves,
  current,
  onSelect,
}: {
  plies: ParsedPly[];
  moves?: MoveReview[];
  current: number;
  onSelect: (position: number) => void;
}) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // Scroll this list only: scrollIntoView would also scroll the page.
    const list = ref.current;
    const el = list?.querySelector('[aria-current="true"]');
    if (!list || !el) return;
    const box = list.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (r.top < box.top) list.scrollTop -= box.top - r.top;
    else if (r.bottom > box.bottom) list.scrollTop += r.bottom - box.bottom;
  }, [current]);

  const rows = Math.ceil(plies.length / 2);
  const cell = (ply: number) => {
    const p = plies[ply];
    if (!p) return <span />;
    const m = moves?.[ply];
    const active = current === ply + 1;
    const delta = m ? ((m.epAfter - m.epBefore) * 100).toFixed(1) : undefined;
    const tip = m
      ? `${LABEL_META[m.label].name} · Δ ${delta}%${m.bestMoveSan && m.bestMoveSan !== m.san ? ` · best ${m.bestMoveSan}` : ""}`
      : undefined;
    return (
      <button
        type="button"
        onClick={() => onSelect(ply + 1)}
        aria-current={active || undefined}
        tabIndex={active || (current === 0 && ply === 0) ? 0 : -1}
        title={tip}
        aria-label={`${p.san}${m ? `, ${LABEL_META[m.label].name}` : ""}`}
        className={`flex w-full items-center gap-1.5 rounded-[var(--radius-sm)] px-2 py-1 text-left font-mono text-sm tabular-nums transition-colors duration-[var(--dur-fast)] focus-visible:outline-2 focus-visible:outline-[var(--focus)] ${
          active ? "bg-accent text-[var(--accent-fg)]" : "hover:bg-panel-2"
        }`}
      >
        <span className="size-4 shrink-0">{m && <LabelGlyph label={m.label} size={16} />}</span>
        {p.san}
      </button>
    );
  };
  return (
    <ol
      ref={ref}
      onKeyDown={(e) => {
        // ↑/↓ jump a full move inside the list (←/→ are handled page-wide).
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        onSelect(Math.max(0, Math.min(plies.length, current + (e.key === "ArrowDown" ? 2 : -2))));
      }}
      className="max-h-[60vh] overflow-y-auto pr-1 frozen:max-h-full"
      aria-label="Moves"
    >
      {Array.from({ length: rows }, (_, r) => (
        <li key={r} className="grid grid-cols-[2.5rem_1fr_1fr] items-center gap-1">
          <span className="text-right font-mono text-xs text-fg-faint tabular-nums">{r + 1}.</span>
          {cell(2 * r)}
          {cell(2 * r + 1)}
        </li>
      ))}
    </ol>
  );
});
