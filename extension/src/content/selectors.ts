// All chess.com DOM selectors in one place, each an array of fallbacks (first match wins).
// Last verified: 2026-12-20 (see docs/extension-notes.md). Update the date when re-verifying.
export const SELECTORS = {
  gameOverModal: [".game-over-modal-shell-container", "[class*='game-over-modal']"],
  gameOverTitle: [".game-over-modal-title-component", "[class*='game-over-modal-title']"],
  resultRow: [".move-list-row.result-row .game-result", ".game-result"],
  clock: [".clock-component .clock-time-monospace", ".clock-component"],
  plies: [".main-line-row [data-node]", "[data-node].main-line-ply"],
  plyText: [".node-highlight-content"],
  figurine: ["[data-figurine]"],
  // NB: `.cc-user-username-white/black` is a text colour, not the side. Sides come from the
  // page title ("Chess: White vs Black - id - Chess.com") or from which clock is black.
  topName: [
    ".player-top .cc-user-username-component",
    ".player-component.player-top [class*='username']",
  ],
  bottomName: [
    ".player-bottom .cc-user-username-component",
    ".player-component.player-bottom [class*='username']",
  ],
  topClock: [".clock-component.clock-top"],
} as const;

export type SelectorKey = keyof typeof SELECTORS;

export function q(root: ParentNode, key: SelectorKey): Element | null {
  for (const s of SELECTORS[key]) {
    const el = root.querySelector(s);
    if (el) return el;
  }
  return null;
}

export function qa(root: ParentNode, key: SelectorKey): Element[] {
  for (const s of SELECTORS[key]) {
    const els = root.querySelectorAll(s);
    if (els.length) return [...els];
  }
  return [];
}
