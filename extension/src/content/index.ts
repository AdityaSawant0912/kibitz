/// <reference path="../chrome.d.ts" />
// Content script entry. Before game over it runs only the detector: no engine, no board reading,
// no requests. Spec §9.2 guarantees 1–3; enforced by tests/ext/*.test.ts and scripts/check-ext-bundle.ts.
import { startDetector, type GameKind } from "./detector";

export { EXTENSION_NAME } from "../../../src/lib/core/app";

/** Indirection so tests can assert this is never called while a game is in progress. */
export const loaders = {
  afterGame: () => import("./after-game"),
  prefs: () => import("../prefs"),
  toast: () => import("./toast"),
};

/** URL says so, or (bare /game/<id>) the clocks count days, which only daily games do. */
function isDaily(kind: GameKind, root: Document): boolean {
  if (kind !== "unknown") return kind === "daily";
  return [...root.querySelectorAll(".clock-component")].some((c) =>
    /day/i.test(c.textContent ?? ""),
  );
}

export function main(root: Document = document) {
  // Runs for the page's lifetime (SPA navigation reuses it), so the cleanup is not kept.
  return startDetector({
    root,
    onGameOver: async ({ id, kind, result }) => {
      const [{ scrapePgn, players }, { loadPrefs }, { showToast }] = await Promise.all([
        loaders.afterGame(),
        loaders.prefs(),
        loaders.toast(),
      ]);
      const names = players(root);
      if (!names) return; // unrecognised page: do nothing rather than guess
      const open = () =>
        chrome.runtime
          .sendMessage({
            type: "open-review",
            gameId: isDaily(kind, root) ? `daily-${id}` : id, // same id space as the app
            players: names,
            pgn: scrapePgn(root, result) ?? undefined,
          })
          .catch(() => {}); // extension reloaded/updated: nothing to do
      const prefs = await loadPrefs();
      if (prefs.mode === "auto") open();
      else showToast({ label: "Game over.", action: "Review this game", onAction: open });
    },
  });
}

if (typeof chrome !== "undefined" && chrome.runtime?.id) main();
