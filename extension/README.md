# Kibitz for chess.com (browser extension)

When a chess.com game ends, offers to open its review in the Kibitz web app (or opens it
automatically). The extension has **no chess engine**: the review runs in the web app tab.

## Install (Chrome / Brave / Edge)

[Kibitz for chess.com on the Chrome Web Store](https://chromewebstore.google.com/detail/kibitz-for-chesscom/pmjhjkjlomlhmnciljinkknnfhnicaac)

Optional: open the extension's **Options** to set your username and "ask first" vs "open right away".

## Build and load unpacked (development)

```sh
pnpm ext:build                 # → extension/dist (EXT_APP_URL=http://localhost:3000 for local dev)
pnpm ext:check                 # build + fair-play bundle check + typecheck
pnpm ext:zip                   # build + check + extension/kibitz-extension.zip
```

1. Open `chrome://extensions` (Brave: `brave://extensions`).
2. Turn on **Developer mode**.
3. **Load unpacked** → choose `extension/dist`.

The app address is fixed at build time (`EXT_APP_URL`), so synced storage can't redirect reviews
elsewhere.

## Fair play (spec §9.2) — how it's enforced

- The content script is only the game-over detector (`src/content/detector.ts`, ~5 KB). It never
  reads the board and makes no network requests.
- It acts only when **two independent signals** agree: the visible game-over panel, the result in
  the move list (`1-0` / `0-1` / `½-½`), or running clocks that stopped for 3 s (static clocks,
  like a daily game's "3 days", never count).
- `tests/ext/fairplay.test.ts`: with an in-progress page (clocks ticking, even with a stray result
  text) the post-game module is never imported and nothing is sent.
- `scripts/check-ext-bundle.ts` fails the build on: any file beyond the expected set, engine markers
  (Stockfish, WASM, UCI, workers) in any script, network or code-loading calls (`fetch`, XHR,
  WebSocket, `eval`) or large blobs in the content script, and any manifest permission, match
  pattern or CSP different from the exact allowlist.

### Manual check

1. Start a game on chess.com with DevTools → Network open on the game tab.
2. While playing: no requests from the extension, no prompt.
3. After the game ends: a small "Review this game" prompt appears; clicking it opens a new tab on
   the app. The game tab itself still makes no engine requests.

## Permissions

Text for the Chrome Web Store "Privacy practices" tab (copy as is).

**Single purpose**

> When a chess.com game you played or watched has finished, offers to open a free move-by-move
> review of that game in the Kibitz web app in a new tab. It does nothing while a game is in
> progress and contains no chess engine.

**`storage`**

> Saves the two options from the extension's settings page: your chess.com username (optional,
> used to show the review from your side of the board) and whether to ask before opening the
> review or open it right away. Stored with chrome.storage.sync; nothing else is stored.

**Host permission `https://www.chess.com/*`**

> Runs a small script on chess.com that watches for the end of a game (the result appearing and
> the clocks stopping) so it can offer the review. It must run on all chess.com pages because
> games start on chess.com/play/online and the address changes to the game without a page load;
> the script stays idle until the address contains a game id. It does not read the board during
> a game, makes no network requests, and does not access any other site.

**Remote code**

> No. All code is in the extension package; the content security policy allows only the
> extension's own scripts.

Not requested: `tabs` (opening a tab needs none), `scripting`, `webRequest`, `offscreen`, access to
other sites. No analytics. `scripts/check-ext-bundle.ts` fails the build if any of this changes.

## Chrome Web Store checklist

- [ ] `pnpm ext:zip`, upload `extension/kibitz-extension.zip`.
- [ ] Single purpose and permission justifications: copy from "Permissions" above.
- [ ] Data usage: the extension collects and sells nothing. When you open a review, the new tab's
      address carries the game id and the players' usernames to kibitz.adityasawant.dev (public
      chess.com data); the move list goes in the URL fragment, which browsers never send to servers.
      Tick no data categories; certify the three "I do not sell / use / transfer" statements.
- [ ] Privacy policy URL: `https://kibitz.adityasawant.dev/privacy`.
- [ ] Screenshots: `extension/store/*.jpg` (1280×800 JPEG). Regenerate with
      `node scripts/store-screenshots.ts` while `pnpm start` runs.
- [ ] Not affiliated with chess.com — stated in the description.

## Not in v1

The in-page overlay (accuracy panel on chess.com) and move-list badges (spec E5/E6/E8, priority S)
are not built: both need an engine near the chess.com page and DOM injection that breaks when
chess.com updates its UI. See docs/reviews/BACKLOG.md.
