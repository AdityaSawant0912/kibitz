"use client";
// Global batch-queue indicator (header). Also restores the persisted queue on first load.
import Link from "next/link";
import { useEffect } from "react";
import { useQueue } from "@/lib/analysis/queue-store";

// The queue module (Dexie, analysis) loads after first paint, not in every page's initial JS.
const queue = () => import("@/lib/analysis/queue");
import { applyAppearance, useSettings } from "@/lib/settings";

export function QueueIndicator() {
  const { rows, paused, current } = useQueue();
  const theme = useSettings((s) => s.theme);
  const board = useSettings((s) => s.board);
  const animations = useSettings((s) => s.animations);

  useEffect(() => {
    void queue().then((q) => q.restoreQueue());
  }, []);
  useEffect(() => {
    applyAppearance({ theme, board, animations });
    if (theme !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: light)");
    const on = () => applyAppearance({ theme, board, animations });
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [theme, board, animations]);

  const left = rows.filter((r) => r.status === "pending" || r.status === "running").length;
  if (!left) return null;
  const pct = current ? Math.round((current.done / Math.max(1, current.total)) * 100) : 0;
  return (
    <div className="flex items-center gap-2 rounded-full border border-line bg-panel py-1 pr-1 pl-3 text-xs">
      <Link
        href={current ? `/review/${encodeURIComponent(current.gameId)}` : "/games"}
        className="font-mono tabular-nums text-fg-dim hover:text-fg"
      >
        <span className="sr-only">Batch analysis: </span>
        {paused ? "Paused" : `Analyzing ${pct}%`} · {left} left
      </Link>
      <button
        type="button"
        onClick={() => void queue().then((q) => (paused ? q.resumeQueue() : q.pauseQueue()))}
        className="rounded-full px-2 py-0.5 text-fg-dim hover:bg-panel-2 hover:text-fg"
      >
        {paused ? "Resume" : "Pause"}
      </button>
    </div>
  );
}
