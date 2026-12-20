/// <reference path="../chrome.d.ts" />
// Content script entry. Before game over it runs only the detector: no engine, no board reading,
// no requests. Spec §9.2 guarantees 1–3; enforced by tests/ext/*.test.ts and scripts/check-ext-bundle.ts.
import { startDetector } from "./detector";

export const EXTENSION_NAME = "Kibitz for chess.com";

/** Indirection so tests can assert this is never called while a game is in progress. */
export const loaders = {
  afterGame: () => import("./after-game"),
  prefs: () => import("../prefs"),
  toast: () => import("./toast"),
};

export function main(root: Document = document) {
  // Runs for the page's lifetime (SPA navigation reuses it), so the cleanup is not kept.
  return startDetector({
    root,
    onGameOver: async ({ id, result }) => {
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
            gameId: id,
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
