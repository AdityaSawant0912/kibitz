# Kibitz

Free chess game review that runs in your browser. Enter a chess.com username, pick a finished
game, and get move labels, accuracy (overall and by phase), an eval graph, key moments and the
best move for every position. Stockfish runs as WebAssembly **on your machine**: no server engine,
no account, no tracking.

Live: <https://kibitz.adityasawant.dev> · Extension:
[Chrome Web Store](https://chromewebstore.google.com/detail/kibitz-for-chesscom/pmjhjkjlomlhmnciljinkknnfhnicaac)
([source](extension/README.md))

## Features

- **Review**: board with best-move arrows, move labels (Brilliant, Great, Best, Excellent, Good,
  Book, Inaccuracy, Mistake, Miss, Blunder, Forced), accuracy and ACPL per player and per phase,
  eval graph with phase bands, key moments, time per move, captured pieces and
  material lead, opening name and where book ended.
  Progressive: the board works at once and labels appear as positions finish. A live engine shows
  three lines for the position on the board, your own side lines included.
- **Games**: your chess.com games as cards or a table, with filters (dates included), search,
  infinite scroll by month, and batch analysis of ticked games or everything shown
  (a queue that survives reloads, with pause/resume).
- **Analyze**: paste or upload PGN/FEN (multi-game files too), play moves, set up any position,
  live engine with three lines (off until you press it), then "Run full review".
- **Stats**: trends across analyzed games: accuracy over time, by phase, label mix, mistakes by
  clock, openings, best and toughest games, with filters.
- **Extension** (Chrome/Brave/Edge): offers a review the moment a chess.com game ends.
- Dark/light themes, four board themes, keyboard control, WCAG 2.1 AA checked with axe.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[Next.js app<br/>review · games · analyze · stats]
    Q[Batch queue]
    POOL[Engine pool<br/>Stockfish 19 WASM workers]
    CORE[core: classify · accuracy · phases · book]
    DB[(IndexedDB<br/>games · evals · reviews)]
    UI --> POOL --> CORE --> DB
    Q --> POOL
    UI <--> DB
  end
  API[chess.com Published-Data API<br/>public, read-only] --> UI
  EXT[Extension content script<br/>game-over detector only] -- "opens /review/id?src=ext" --> UI
```

| Path                    | What                                                                                                                   |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `src/lib/core/`         | Pure logic: win%, classification (`classify.ts`), accuracy, phases, book, key moments, PGN. Thresholds in `config.ts`. |
| `src/lib/engine/`       | UCI wrapper, worker pool (parallel positions, abort, watchdog, respawn).                                               |
| `src/lib/analysis/`     | Evals cache → engine → review cache; review session hook; batch queue.                                                 |
| `src/lib/chesscom/`     | Published-Data API client (validation, caching, 429 backoff).                                                          |
| `src/lib/stats/`        | Cross-game aggregations.                                                                                               |
| `src/app/`              | Pages (App Router). `src/components/` UI.                                                                              |
| `extension/`            | MV3 extension (see its README).                                                                                        |
| `public/engine/19.0.2/` | Stockfish build, copied from `node_modules` on install.                                                                |

## How classification works

Every position is analysed with MultiPV 2. Scores become **expected points** (EP, 0–1) with the
Lichess win% curve (`50 + 50·(2/(1+e^(−0.00368·cp)) − 1)`). A move's label comes from how much EP
it loses against the engine's best move:

| Label      | EP lost                            |
| ---------- | ---------------------------------- |
| Best       | ≤ 0.005 (or the engine's own move) |
| Excellent  | ≤ 0.02                             |
| Good       | ≤ 0.05                             |
| Inaccuracy | ≤ 0.10                             |
| Mistake    | ≤ 0.20                             |
| Blunder    | > 0.20                             |

Special labels (full rules in [`docs/spec.md`](docs/spec.md) §7.3, code in
`src/lib/core/classify.ts`):

- **Brilliant**: a best-or-near-best move that sacrifices material (the line loses ≥ 2 points
  including a piece, while the alternative doesn't), leaves you at least equal, and wasn't already
  winning without it. Never on recaptures or promotions.
- **Great**: the only good move. The second-best line is ≥ 0.20 EP worse and drops you a whole
  outcome bucket (win → draw or draw → loss).
- **Miss**: the opponent just blundered and you didn't punish it.
- **Book**: still in the opening database (ECO, from lichess-org/chess-openings, CC0).
- **Forced**: the only legal move.

Accuracy uses the published Lichess formula (per-move accuracy from win% loss, combined with a
volatility-weighted mean and a harmonic mean). chess.com's formula isn't public.

## Benchmarks and calibration

- **Speed** ([`docs/perf.md`](docs/perf.md)): a 40-move game at the Standard preset (depth 16)
  took 9.7 s with 8 workers and 17.5 s with 4 on a 16-core desktop; expect roughly 1.5–2× that on
  a typical 4-core laptop. Reviews are cached: reopening is instant.
- **Accuracy vs chess.com** ([`docs/calibration.md`](docs/calibration.md)): 30 games, mean
  absolute difference 4.8 points, ours about 3 points higher on average, 60% within ±5, rank
  correlation 0.78.

## Fair play

Kibitz is for **post-game** review only. Don't use engine assistance during live games.

- The engine loads only on post-game pages (review, analyze, stats) or for a batch you started.
- The extension contains **no engine**. Its content script only watches for the game to end, never
  reads the board, and acts only when two independent signals agree. Enforced by
  `tests/ext/fairplay.test.ts` (post-game module never imported mid-game) and
  `scripts/check-ext-bundle.ts` (fails on any engine code in the bundle).
- Only chess.com's public Published-Data API is used: no scraping, no cookies, no login.

## Setup

Requires Node 24 (`.nvmrc`) and pnpm.

```sh
pnpm install          # also copies the Stockfish build into public/engine/
pnpm dev              # http://localhost:3000
```

| Command                                    | What                                                                                                                             |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm build` / `pnpm start`                | Production build / serve                                                                                                         |
| `pnpm typecheck`                           | `next typegen` + `tsc --noEmit`                                                                                                  |
| `pnpm lint` / `pnpm format:check`          | ESLint / Prettier                                                                                                                |
| `pnpm test`                                | Unit + extension tests (Vitest)                                                                                                  |
| `pnpm test:engine`                         | Tests that run real Stockfish in Node                                                                                            |
| `pnpm test:e2e`                            | Playwright: all flows on Chromium (+ axe); smoke, analyze and errors also on Firefox and WebKit (`pnpm exec playwright install`) |
| `pnpm test:coverage`                       | Coverage for `src/lib/core` (≥ 90% lines, 100% functions)                                                                        |
| `pnpm calibrate`                           | Accuracy vs chess.com (`CAL_USER`, `CAL_GAMES`, `CAL_DEPTH`)                                                                     |
| `pnpm ext:build` / `ext:check` / `ext:zip` | Extension build / fair-play check / store zip                                                                                    |
| `pnpm audit:licenses`                      | License audit → `docs/licenses.md` (fails on unreviewed copyleft)                                                                |

## Deploying

Vercel, production domain `kibitz.adityasawant.dev`. **Only `main` deploys**: `vercel.json`
disables other branches and its `ignoreCommand` skips any non-`main` build as a second guard.

Verify once after connecting the repo:

1. In Vercel project settings, Production Branch is `main`.
2. Push a throwaway branch: `git switch -c test/no-deploy && git push -u origin test/no-deploy`.
3. Confirm Vercel shows no deployment for it, then delete the branch.

Env vars (optional, see `.env.example`): `NEXT_PUBLIC_APP_URL`. (The API allows CORS, so the proxy and its `CHESSCOM_CONTACT` from spec §4.1 were never needed.)

## Known limitations

- **Labels aren't chess.com's or Lumi's.** Same idea, open formulas, different engine depth and
  thresholds: expect some moves to be labelled differently and accuracy a few points off.
- **Browser engine is slower than native.** Single-threaded WASM Stockfish in parallel workers;
  depth 16 by default. Deep (depth 20) is available but slow on laptops.
- **The extension depends on chess.com's page structure.** Selectors live in one file with
  fallbacks (`extension/src/content/selectors.ts`); a chess.com redesign can break game-over
  detection until they are updated. If the public archive lags, the review page retries for about
  two minutes, then uses the move list read from the page (no clocks).
- **chess.com only**, standard chess only (Chess960 and variants are listed but not analysed).
- Reviews live in this browser's storage; export/import them in Settings.

## Contributing

Pure logic goes in `src/lib/core` with tests first; thresholds only in `config.ts` (bump
`CLASSIFIER_VERSION` when output can change). Run `pnpm typecheck && pnpm lint && pnpm test &&
pnpm build` before a PR. Decisions are logged in [`docs/decisions.md`](docs/decisions.md); each
phase's review is in [`docs/reviews/`](docs/reviews/).

## License

GPL-3.0 (see `LICENSE`). Stockfish is GPL-3.0 (`public/licenses/stockfish-GPL-3.0.txt`). Piece
set cburnett (GPLv2+, `public/licenses/cburnett-pieces.txt`). Openings data from
lichess-org/chess-openings (CC0). Dependency licenses: [`docs/licenses.md`](docs/licenses.md).
Not affiliated with chess.com or Lumi Chess.
