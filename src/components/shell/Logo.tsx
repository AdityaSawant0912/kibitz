/** Kibitz mark: a knight's-move "L" of three squares with a spark — our own. */
export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" fill="var(--accent)" />
      <path fill="var(--accent-fg)" d="M7 6h3.5v8.5H17V18H7z" />
      <circle cx="16.5" cy="8" r="2" fill="var(--accent-fg)" />
    </svg>
  );
}
