"use client";
import { useEffect, useState } from "react";

export function ProgressPill({
  done,
  total,
  startedAt,
  onCancel,
}: {
  done: number;
  total: number;
  startedAt: number;
  onCancel: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const rate = done > 2 ? (now - startedAt) / done : 0;
  const eta = rate ? Math.max(0, Math.round(((total - done) * rate) / 1000)) : undefined;
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="flex items-center gap-3 rounded-full border border-line bg-panel py-1 pr-1 pl-3 text-sm shadow-[var(--shadow)]">
      <div
        role="progressbar"
        aria-label="Analysis progress"
        aria-valuetext={`${done} of ${total} positions`}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 w-24 overflow-hidden rounded-full bg-panel-2"
      >
        <div
          className="h-full bg-accent transition-[width] duration-[var(--dur)]"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="font-mono text-xs tabular-nums text-fg-dim" aria-hidden="true">
        {done}/{total}
        {eta !== undefined && ` · ~${eta}s`}
      </span>
      <button
        type="button"
        onClick={onCancel}
        className="rounded-full px-3 py-1 text-xs font-medium text-fg-dim hover:bg-panel-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-[var(--focus)]"
      >
        Cancel
      </button>
    </div>
  );
}
