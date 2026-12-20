import { fmtAcc } from "./format";

export function AccuracyRing({
  value,
  size = 88,
  label,
}: {
  value?: number;
  size?: number;
  label: string;
}) {
  const r = 40;
  const c = 2 * Math.PI * r;
  const v = value ?? 0;
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role="img"
      aria-label={`${label}: ${fmtAcc(value)}`}
    >
      <circle cx="50" cy="50" r={r} fill="none" stroke="var(--line)" strokeWidth="8" />
      <circle
        cx="50"
        cy="50"
        r={r}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={`${(v / 100) * c} ${c}`}
        transform="rotate(-90 50 50)"
        className="transition-[stroke-dasharray] duration-[var(--dur-slow)]"
      />
      <text
        x="50"
        y="57"
        textAnchor="middle"
        className="fill-[var(--fg)] font-mono text-[22px] font-semibold tabular-nums"
      >
        {fmtAcc(value)}
      </text>
    </svg>
  );
}
