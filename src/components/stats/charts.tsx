"use client";
// Stats charts: thin marks, recessive grid, hover readout, and a table view for every chart.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

const fmtDate = (t: number) =>
  new Date(t * 1000).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

export function ChartCard({
  title,
  note,
  table,
  children,
}: {
  title: string;
  note?: string;
  /** Same data as rows: [header, ...rows]. */
  table: ReactNode[][];
  children: ReactNode;
}) {
  const [head, ...rows] = table;
  return (
    <section className="rounded-[var(--radius-lg)] border border-line bg-panel p-4">
      <h2 className="font-display font-semibold">{title}</h2>
      {note && <p className="mt-0.5 text-xs text-fg-dim">{note}</p>}
      <div className="mt-3">{children}</div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-xs text-fg-dim hover:text-fg">
          Show as table
        </summary>
        <table className="mt-2 w-full text-left text-xs">
          <thead className="text-fg-dim">
            <tr>
              {head.map((h, i) => (
                <th key={i} className="py-1 pr-3 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums">
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-line">
                {r.map((c, j) => (
                  <td key={j} className="py-1 pr-3">
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

/** Horizontal bars, one series. `max` fixes the scale (e.g. 100 for accuracy). */
export function BarList({
  rows,
  max,
}: {
  rows: {
    key: string;
    label: ReactNode;
    value?: number;
    text: string;
    color?: string;
    sub?: string;
  }[];
  max?: number;
}) {
  const top = max ?? Math.max(1e-9, ...rows.map((r) => r.value ?? 0));
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((r) => (
        <li
          key={r.key}
          className="grid grid-cols-[7.5rem_1fr_4.5rem] items-center gap-3 text-sm"
          title={`${r.key}: ${r.text}${r.sub ? ` (${r.sub})` : ""}`}
        >
          <span className="flex min-w-0 items-center gap-1.5 truncate text-fg-dim">{r.label}</span>
          <span className="h-3 rounded-r-[4px] bg-panel-2" aria-hidden="true">
            {r.value !== undefined && (
              <span
                className="block h-full rounded-r-[4px]"
                style={{
                  width: `${Math.max(r.value > 0 ? 1 : 0, (r.value / top) * 100)}%`,
                  background: r.color ?? "var(--accent)",
                }}
              />
            )}
          </span>
          <span className="text-right font-mono text-xs tabular-nums">
            <span className="sr-only">: </span>
            {r.text}
            {r.sub && <span className="sr-only"> ({r.sub})</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Accuracy per game (dots) with a rolling mean (line). Hover/focus for a readout; click opens the review. */
export function TrendChart({
  points,
  window,
}: {
  points: { id: string; t: number; accuracy: number; rolling: number }[];
  window: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const router = useRouter();
  // viewBox = rendered width, so SVG text is real 11px at any card width.
  const [W, setW] = useState(960);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 600 ? 200 : 260;
  const pad = { l: 32, r: 8, t: 8, b: 20 };
  const lo = Math.max(0, Math.floor(Math.min(...points.map((p) => p.accuracy)) / 10) * 10 - 10);
  const x = (i: number) =>
    pad.l + (points.length === 1 ? 0.5 : i / (points.length - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / (100 - lo)) * (H - pad.t - pad.b);
  const ticks = [lo, lo + (100 - lo) / 2, 100].map(Math.round);
  const line = points
    .map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.rolling).toFixed(1)}`)
    .join("");
  const indexAt = (e: React.PointerEvent<SVGSVGElement> | React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (points.length - 1));
    return Math.max(0, Math.min(points.length - 1, i));
  };
  const h = hover !== null && hover < points.length ? points[hover] : null;

  return (
    <div className="relative" ref={box}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Accuracy over ${points.length} games; latest ${window}-game average ${points.at(-1)?.rolling.toFixed(1)}`}
        className="w-full cursor-pointer"
        // Index from the event itself: taps fire no pointermove, and points may have changed.
        // Keyboard users open games from the table view, which has links.
        onClick={(e) => router.push(`/review/${encodeURIComponent(points[indexAt(e)].id)}`)}
        onPointerLeave={() => setHover(null)}
        onPointerMove={(e) => setHover(indexAt(e))}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={pad.l}
              x2={W - pad.r}
              y1={y(t)}
              y2={y(t)}
              stroke="var(--line)"
              strokeWidth={1}
            />
            <text
              x={pad.l - 6}
              y={y(t) + 4}
              textAnchor="end"
              fontSize={11}
              fill="var(--fg-dim)"
              className="font-mono"
            >
              {t}
            </text>
          </g>
        ))}
        {h && (
          <line
            x1={x(hover!)}
            x2={x(hover!)}
            y1={pad.t}
            y2={H - pad.b}
            stroke="var(--line-strong)"
            strokeWidth={1}
          />
        )}
        {points.map((p, i) => (
          <circle
            key={p.id}
            cx={x(i)}
            cy={y(p.accuracy)}
            r={hover === i ? 5 : 3.5}
            fill="var(--fg-faint)"
            stroke="var(--panel)"
            strokeWidth={2}
          />
        ))}
        <path
          d={line}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <text x={pad.l} y={H - 4} fontSize={11} fill="var(--fg-dim)">
          {points.length ? fmtDate(points[0].t) : ""}
        </text>
        <text x={W - pad.r} y={H - 4} fontSize={11} fill="var(--fg-dim)" textAnchor="end">
          {points.length ? fmtDate(points.at(-1)!.t) : ""}
        </text>
      </svg>
      <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-fg-dim">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-[var(--fg-faint)]" /> Game accuracy
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-accent" /> {window}-game average
        </span>
        {h && (
          <span className="ml-auto font-mono tabular-nums text-fg" aria-live="off">
            {fmtDate(h.t)} · {h.accuracy.toFixed(1)} · click to open
          </span>
        )}
      </div>
    </div>
  );
}
