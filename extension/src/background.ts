/// <reference path="./chrome.d.ts" />
// Service worker: opens the review tab. No engine, no network requests of its own.
import { parseOpenReview, reviewUrl } from "./messages";
import { loadPrefs } from "./prefs";
import { EXTENSION_NAME } from "../../src/lib/core/app";

chrome.runtime.onMessage.addListener((message, sender) => {
  // Only our own content script on chess.com may ask (spec §10: message validation).
  if (sender.id !== chrome.runtime.id) return;
  let host = "";
  try {
    host = new URL(sender.tab?.url ?? "").hostname;
  } catch {
    return;
  }
  if (host !== "www.chess.com") return;
  const m = parseOpenReview(message);
  if (!m) return;
  loadPrefs()
    .then((p) => chrome.tabs.create({ url: reviewUrl(p.appUrl, m, p.username), active: true }))
    .catch((e) => console.error(`${EXTENSION_NAME}: couldn't open the review`, e));
});
