# Kibitz for chess.com (browser extension)

When a chess.com game ends, offers to open its review in the Kibitz web app (or opens it
automatically). The extension has **no chess engine**: the review runs in the web app tab.

## Build and install (Chrome / Brave / Edge)

```sh
pnpm ext:build                 # → extension/dist (EXT_APP_URL=http://localhost:3000 for local dev)
pnpm ext:check                 # build + fair-play bundle check + typecheck
pnpm ext:zip                   # build + check + extension/kibitz-extension.zip
```

1. Open `chrome://extensions` (Brave: `brave://extensions`).
2. Turn on **Developer mode**.
3. **Load unpacked** → choose `extension/dist`.
4. Optional: open the extension's **Options** to set your username and "ask first" vs "open right
   away". The app address is fixed at build time (`EXT_APP_URL`), so synced storage can't
   redirect reviews elsewhere.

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

| Permission                | Why                                                                                                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                 | Your options (username, mode, app address).                                                                                                                                                                |
| `https://www.chess.com/*` | Run the game-over detector. It is injected on every chess.com page because games start on `/play/online` and the URL changes to the game without a page load; it does nothing until the URL has a game id. |

No `tabs` permission (opening a tab needs none), no access to other sites, no remote code, no
analytics.

## Chrome Web Store checklist

- [ ] `pnpm ext:zip`, upload `extension/kibitz-extension.zip`.
- [ ] Single purpose: "Opens a post-game review of a finished chess.com game."
- [ ] Permission justifications: copy the table above.
- [ ] Data usage: no data collected or transmitted by the extension; the game id and the player
      names go into the review URL opened in a new tab (the move list fallback goes in the URL
      fragment, which browsers never send to servers).
- [ ] Privacy policy URL: `https://kibitz.adityasawant.dev/privacy`.
- [ ] Screenshots: `extension/store/*.jpg` (1280×800 JPEG). Regenerate with `node scripts/store-screenshots.ts` while `pnpm start` runs.
- [ ] Not affiliated with chess.com — stated in the description.

## Not in v1

The in-page overlay (accuracy panel on chess.com) and move-list badges (spec E5/E6/E8, priority S)
are not built: both need an engine near the chess.com page and DOM injection that breaks when
chess.com updates its UI. See docs/reviews/BACKLOG.md.
