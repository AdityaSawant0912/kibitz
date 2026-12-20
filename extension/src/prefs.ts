/// <reference path="./chrome.d.ts" />
// Extension options (chrome.storage.sync). Shared by content script, service worker, options page.
export interface Prefs {
  username: string; // optional: whose archive to search first
  mode: "toast" | "auto"; // ask first, or open the review tab right away
  appUrl: string; // web app origin
}

declare const __APP_URL__: string; // injected at build time (EXT_APP_URL)
export const DEFAULT_PREFS: Prefs = { username: "", mode: "toast", appUrl: __APP_URL__ };

/** Only https origins, or http on localhost for development. */
export function validAppUrl(v: string): string | null {
  try {
    const u = new URL(v);
    const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
    if (u.protocol === "https:" || (u.protocol === "http:" && local)) return u.origin;
  } catch {
    /* fall through */
  }
  return null;
}

export async function loadPrefs(): Promise<Prefs> {
  const raw = await chrome.storage.sync.get(["username", "mode", "appUrl"]);
  return {
    username: typeof raw.username === "string" ? raw.username : DEFAULT_PREFS.username,
    mode: raw.mode === "auto" ? "auto" : "toast",
    appUrl: (typeof raw.appUrl === "string" && validAppUrl(raw.appUrl)) || DEFAULT_PREFS.appUrl,
  };
}
