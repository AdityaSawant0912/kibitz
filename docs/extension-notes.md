# Extension notes

Verified on 2026-12-19 in Brave, logged out, on a public finished game
(`https://www.chess.com/game/live/190175188928`). Selectors live in
`extension/src/content/selectors.ts` with fallbacks; re-verify when chess.com ships UI changes.

## URL patterns

| Page                          | Pattern                                                                   | Notes                                                                 |
| ----------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Finished / archived live game | `/game/live/<numericId>`                                                  | Title: `Chess: <white> vs <black> - <id> - Chess.com`                 |
| Daily game                    | `/game/daily/<numericId>`                                                 | Same viewer component                                                 |
| Playing a live game           | starts on `/play/online`; URL then switches **without a page load** (SPA) | Content script must already be injected: match all of `www.chess.com` |
| Other shapes (2026-12-20)     | `/game/<id>` redirects to `/live/game/<id>`; `/daily/game/<id>`           | `/game/<id>`: kind unknown, daily if the clocks count days            |
| Analysis board                | `/analysis/...`                                                           | Not matched (no game id)                                              |

Game id = last path segment, digits only. It matches the tail of the Published-Data API `url`.

## DOM (finished game)

| Signal                  | Selector                                                                                                                       | Example                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Game-over modal         | `.game-over-modal-shell-container`, title `.game-over-modal-title-component`                                                   | "Black Won", subtitle "By Resignation"                                                                                 |
| Result row in move list | `.move-list-row.result-row .game-result`                                                                                       | `0-1`                                                                                                                  |
| Board                   | `wc-chess-board`                                                                                                               |                                                                                                                        |
| Move list               | `wc-simple-move-list`, plies `.main-line-row [data-node]` (`data-node="0-<ply>"`)                                              | SAN text in `.node-highlight-content`; piece letter in `[data-figurine]` (`<span data-figurine="R">` + `ec1` → `Rec1`) |
| Clocks                  | `.clock-component` (`.clock-white` / `.clock-black`), running side has `.clock-player-turn`; time text `.clock-time-monospace` |                                                                                                                        |
| Players                 | `.player-component.player-top/.player-bottom`, name `.cc-user-username-component`                                              | `.cc-user-username-white/black` is the **text colour**, not the side                                                   |
| Sides                   | page title `Chess: <white> vs <black> - <id> - Chess.com`; else `.clock-top` has `.clock-black` or `.clock-white`              |                                                                                                                        |

In-progress state: no modal, no `.result-row`, a clock's text changes every second. A live game
as a spectator couldn't be opened from `/tv` (it is a stream page), so the in-progress state is
defined by the absence of the signals above plus ticking clocks; covered by DOM fixtures in tests.

## Confirmation rule (spec §9.2)

Game over = at least 2 of: (1) modal present, (2) result row with `1-0` / `0-1` / `½-½`,
(3) clocks unchanged for ≥ 3 s. Opening an archived game satisfies (1)+(2) immediately.

## Real-page check (2026-12-19)

The built content script, run on the finished game above with a stubbed `chrome` object:
confirmed game over within ~1 s and produced one message with id `190175188928`, players
`[Luxeix, Hikaru]` and a 33-move PGN ending `0-1`.
