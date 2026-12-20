import type { Color } from "@/lib/core/types";

/** Vertical eval bar: white share = white win %. Animated via CSS (token durations). */
export function EvalBar({
  winPct,
  text,
  orientation,
}: {
  winPct: number;
  text: string;
  orientation: Color;
}) {
  const white = Math.min(100, Math.max(0, winPct));
  const whiteOnBottom = orientation === "w";
  const leadingWhite = white >= 50;
  return (
    <div
      className="relative h-full w-full overflow-hidden rounded-[var(--radius-sm)] bg-[var(--eval-black)]"
      role="meter"
      aria-label="Evaluation"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(white)}
      aria-valuetext={`${text} (White ${Math.round(white)}%)`}
    >
      <div
        className="absolute inset-x-0 bg-[var(--eval-white)] transition-[height] duration-[var(--dur-slow)] ease-[var(--ease-out)]"
        style={{ height: `${white}%`, [whiteOnBottom ? "bottom" : "top"]: 0 }}
      />
      <span
        className={`absolute inset-x-0 text-center font-mono text-[9px] font-semibold tracking-tighter tabular-nums sm:text-[10px] ${
          leadingWhite ? "text-[var(--eval-black)]" : "text-[var(--eval-white)]"
        } ${leadingWhite === whiteOnBottom ? "bottom-1" : "top-1"}`}
      >
        {text}
      </span>
    </div>
  );
}
