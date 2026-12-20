// Move-label glyphs (spec §8.7). Drawn for Kibitz: each label has its own *shape* as well as
// colour, so labels never rely on colour alone. 20×20 viewBox.
import type { Label } from "@/lib/core/types";

export const LABEL_META: Record<Label, { name: string; symbol: string }> = {
  brilliant: { name: "Brilliant", symbol: "!!" },
  great: { name: "Great", symbol: "!" },
  best: { name: "Best", symbol: "★" },
  excellent: { name: "Excellent", symbol: "" },
  good: { name: "Good", symbol: "" },
  book: { name: "Book", symbol: "" },
  inaccuracy: { name: "Inaccuracy", symbol: "?!" },
  mistake: { name: "Mistake", symbol: "?" },
  miss: { name: "Miss", symbol: "×" },
  blunder: { name: "Blunder", symbol: "??" },
  forced: { name: "Forced", symbol: "" },
};

const INK = "var(--label-glyph)";

/** Container shape + inner mark per label. */
function Shape({ label }: { label: Label }) {
  const fill = `var(--label-${label})`;
  switch (label) {
    case "brilliant": // 8-point burst with two sparks
      return (
        <>
          <path
            fill={fill}
            d="M10 .6l2.2 3.1 3.7-1.1.4 3.8 3.5 1.6-1.8 3.4 1.8 3.4-3.5 1.6-.4 3.8-3.7-1.1L10 19.4l-2.2-3.1-3.7 1.1-.4-3.8L.2 12l1.8-3.4L.2 5.2l3.5-1.6.4-3.8 3.7 1.1z"
          />
          <path fill={INK} d="M7.6 5.5h1.9l-.3 6H7.9zM10.5 5.5h1.9l-.3 6h-1.3z" />
          <circle fill={INK} cx="8.55" cy="13.6" r="1.05" />
          <circle fill={INK} cx="11.45" cy="13.6" r="1.05" />
        </>
      );
    case "great": // hexagon with one bold "!"
      return (
        <>
          <path fill={fill} d="M10 .8l8 4.6v9.2l-8 4.6-8-4.6V5.4z" />
          <path fill={INK} d="M8.9 5h2.2l-.35 7h-1.5z" />
          <circle fill={INK} cx="10" cy="14.4" r="1.25" />
        </>
      );
    case "best": // circle with five-point star
      return (
        <>
          <circle fill={fill} cx="10" cy="10" r="9.4" />
          <path
            fill={INK}
            d="M10 4.2l1.7 3.6 3.9.5-2.9 2.7.7 3.9L10 13l-3.4 1.9.7-3.9-2.9-2.7 3.9-.5z"
          />
        </>
      );
    case "excellent": // circle with double up-chevron
      return (
        <>
          <circle fill={fill} cx="10" cy="10" r="9.4" />
          <path
            fill="none"
            stroke={INK}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M6.2 9.6L10 6l3.8 3.6M6.2 13.8L10 10.2l3.8 3.6"
          />
        </>
      );
    case "good": // circle with check
      return (
        <>
          <circle fill={fill} cx="10" cy="10" r="9.4" />
          <path
            fill="none"
            stroke={INK}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M5.8 10.4l2.8 2.8 5.6-6"
          />
        </>
      );
    case "book": // rounded square with open book
      return (
        <>
          <rect fill={fill} x=".8" y=".8" width="18.4" height="18.4" rx="4.5" />
          <path
            fill="none"
            stroke={INK}
            strokeWidth="1.6"
            strokeLinejoin="round"
            d="M10 6.4c-1.6-1.1-3.6-1.4-5.4-1v8.8c1.8-.4 3.8-.1 5.4 1 1.6-1.1 3.6-1.4 5.4-1V5.4c-1.8-.4-3.8-.1-5.4 1zM10 6.4v8.8"
          />
        </>
      );
    case "inaccuracy": // circle "?!"
      return (
        <>
          <circle fill={fill} cx="10" cy="10" r="9.4" />
          <path
            fill="none"
            stroke={INK}
            strokeWidth="1.9"
            strokeLinecap="round"
            d="M4.6 7.4c0-1.6 1.2-2.6 2.6-2.6s2.6 1 2.6 2.4c0 1.8-2.4 2-2.4 4"
          />
          <circle fill={INK} cx="7.4" cy="14.6" r="1.1" />
          <path fill={INK} d="M12.6 4.9h2.1l-.35 7h-1.4z" />
          <circle fill={INK} cx="13.65" cy="14.6" r="1.1" />
        </>
      );
    case "mistake": // rounded square "?"
      return (
        <>
          <rect fill={fill} x=".8" y=".8" width="18.4" height="18.4" rx="4.5" />
          <path
            fill="none"
            stroke={INK}
            strokeWidth="2.1"
            strokeLinecap="round"
            d="M7.1 7.3c0-1.8 1.3-2.9 2.9-2.9s2.9 1.1 2.9 2.7c0 2-2.7 2.3-2.7 4.5"
          />
          <circle fill={INK} cx="10.2" cy="15" r="1.25" />
        </>
      );
    case "miss": // circle crossed target
      return (
        <>
          <circle fill={fill} cx="10" cy="10" r="9.4" />
          <circle fill="none" stroke={INK} strokeWidth="1.5" cx="10" cy="10" r="5.2" />
          <circle fill={INK} cx="10" cy="10" r="1.5" />
          <path stroke={INK} strokeWidth="1.8" strokeLinecap="round" d="M4.6 15.4L15.4 4.6" />
        </>
      );
    case "blunder": // octagon "??"
      return (
        <>
          <path fill={fill} d="M6.2.8h7.6l5.4 5.4v7.6l-5.4 5.4H6.2L.8 13.8V6.2z" />
          <path
            fill="none"
            stroke={INK}
            strokeWidth="1.8"
            strokeLinecap="round"
            d="M3.9 7.3c0-1.5 1.1-2.5 2.4-2.5s2.4.9 2.4 2.3c0 1.7-2.2 1.9-2.2 3.8M11.3 7.3c0-1.5 1.1-2.5 2.4-2.5s2.4.9 2.4 2.3c0 1.7-2.2 1.9-2.2 3.8"
          />
          <circle fill={INK} cx="6.5" cy="14.6" r="1.1" />
          <circle fill={INK} cx="13.9" cy="14.6" r="1.1" />
        </>
      );
    case "forced": // square with arrow in
      return (
        <>
          <rect fill={fill} x=".8" y=".8" width="18.4" height="18.4" rx="3" />
          <path
            fill="none"
            stroke={INK}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M5 10h9M10.6 6.4L14.2 10l-3.6 3.6"
          />
        </>
      );
  }
}

export function LabelGlyph({
  label,
  size = 20,
  title,
  className,
}: {
  label: Label;
  size?: number;
  /** Accessible name; omit when a visible text label sits next to the glyph. */
  title?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
    >
      <Shape label={label} />
    </svg>
  );
}
