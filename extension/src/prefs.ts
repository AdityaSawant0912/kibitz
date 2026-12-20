/// <reference path="./chrome.d.ts" />
// Extension options (chrome.storage.sync). Shared by content script, service worker, options page.
export interface Prefs {
  username: string; // optional: whose archive to search first
  mode: "toast" | "auto"; // ask first, or open the review tab right away
  appUrl: string; // web app origin: fixed at build time (EXT_APP_URL), not user-editable
}

declare const __APP_URL__: string; // injected at build time (EXT_APP_URL)
export const DEFAULT_PREFS: Prefs = { username: "", mode: "toast", appUrl: __APP_URL__ };

export async function loadPrefs(): Promise<Prefs> {
  const raw = await chrome.storage.sync.get(["username", "mode"]);
  return {
    username: typeof raw.username === "string" ? raw.username : DEFAULT_PREFS.username,
    mode: raw.mode === "auto" ? "auto" : "toast",
    // Never from storage: synced storage must not be able to redirect reviews elsewhere.
    appUrl: DEFAULT_PREFS.appUrl,
  };
}
