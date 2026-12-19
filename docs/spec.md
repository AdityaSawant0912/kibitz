# SPEC — Kibitz: Self-Hosted Chess Game Review

Status: v1 spec. Companion to `plan.md` (phases, review gates, commit rules). Read both fully before writing code.
App name: **Kibitz** (a "kibitzer" is someone who watches a game and comments on the moves). Keep the name in one constant, `APP_NAME`, so it can be changed in one place. Extension name: "Kibitz for chess.com". Do not use "Review Lab" anywhere.

---

## 0. TL;DR

A free, self-owned alternative to paid game-review tools (chess.com Game Review, Lumi Chess). Two deliverables:

1. **Web app** (Next.js on Vercel). User enters a chess.com username, sees recent finished games, opens any game, and gets a full review: per-move classification labels (Brilliant, Great, Best, Excellent, Good, Book, Inaccuracy, Mistake, Miss, Blunder), accuracy (overall and per phase), eval graph, key moments, and aggregate stats across games. Plus an **Analyze tab** to paste a PGN/FEN or set up a board from scratch.
2. **Chrome extension (Manifest V3)** that runs **only on chess.com**, does **nothing** while a game is live, and once the game is over, loads the finished game and shows the review (opens the web app, and optionally overlays labels on chess.com's own page).

All analysis runs **in the user's browser** using Stockfish compiled to WebAssembly. No backend engine, no Docker, no database in v1. Vercel serves static assets and a few thin routes.

**No text commentary.** The product shows only *how good each move was* (label, eval change, accuracy). It never generates prose explanations of moves.

---

## 1. Goals / Non-goals

### Goals
- Review a typical 20–60 move game fast (target: ≤ 20 s for a 40-move game on a 4+ core laptop at the "Standard" preset; see §6.5).
- Labels and accuracy that feel familiar to chess.com / Lumi users.
- Zero-cost to run (static hosting, client-side compute).
- Fair play by construction: engine code is physically absent from live-game contexts (see §9.2).
- A rich, distinctive, polished UI. Not a template look.

### Non-goals (v1)
- No server-side engine, no Docker, no accounts, no payments.
- No move-by-move natural-language coaching.
- No lichess/other-site import in v1 (design the importer interface so it can be added; see §4.4).
- No mobile app. (Responsive web is required; the extension is desktop Chrome only.)
- No use of chess.com or Lumi branding, icons, sounds, or copy. Draw our own icon set.

---

## 2. Terminology

- **ply**: a half-move. Position index `i` = position before ply `i` (0-based); position `n` = final position.
- **mover**: the side who plays the ply being classified.
- **cp**: centipawns, from Stockfish, from the side-to-move's perspective (UCI convention). Normalize to **white-perspective** immediately on receipt.
- **EP (expected points)**: win-probability-like score in [0,1] from the mover's perspective. 1 = winning, 0.5 = even, 0 = losing.
- **PV**: principal variation (engine's best line).
- **MultiPV 2**: engine reports its top two lines; line 2 is used for Great detection and "only move" logic.

---

## 3. Feature matrix

Priority: **M** = must (v1 ships with it), **S** = should (v1 if time, otherwise v1.1), **C** = could (backlog).

### 3.1 Review core
| # | Feature | Pri |
|---|---------|-----|
| R1 | Fetch finished games for a chess.com username (public API) | M |
| R2 | Parse PGN incl. `[%clk]` clocks, result, termination, ECO if present | M |
| R3 | Stockfish WASM worker pool; analysis of every position once | M |
| R4 | Move classification: Brilliant, Great, Best, Excellent, Good, Book, Inaccuracy, Mistake, Miss, Blunder (+ Forced as informational) | M |
| R5 | Per-move accuracy and overall accuracy per player | M |
| R6 | Accuracy by phase (opening / middlegame / endgame) per player | M |
| R7 | Classification counts per player (the familiar tally table) | M |
| R8 | Eval graph (win% over plies) with label markers, click to jump | M |
| R9 | Key moments list (biggest swings, first blunder, missed wins) with next/prev | M |
| R10 | Best-move arrow + alternate line (PV1/PV2) shown on the board for the current position | M |
| R11 | Opening name + "left book at move N" indicator | M |
| R12 | Result caching in IndexedDB (never re-analyze the same game + settings) | M |
| R13 | Analysis presets: Fast / Standard / Deep, plus custom depth or ms-per-position | M |
| R14 | Progress UI (positions done / total, ETA, cancel) | M |
| R15 | Average centipawn loss (ACPL) per player | S |
| R16 | Time management view from clocks (time per move chart, time-trouble marker, blunders-in-time-trouble count) | S |
| R17 | Estimated game rating per player (heuristic mapping from accuracy/ACPL; clearly labeled "estimate") | S |
| R18 | "Retry this move" mode on mistakes/blunders: user tries to find best move, engine verifies (works post-game only) | S |
| R19 | Export: download review JSON; export annotated PGN (labels as NAGs / `[%eval]`) | S |
| R20 | Import: PGN paste, PGN file upload, FEN | M |
| R21 | Share: copy a link to `/review/[gameId]` (re-fetches from chess.com public API; no server storage) | S |
| R22 | Keyboard nav (←/→ plies, Home/End, F flip, Space play/pause autoplay, J/K next/prev key moment) | M |
| R23 | Move sound toggles (own sounds, default off) | C |

### 3.2 Analyze tab (free analysis board)
| # | Feature | Pri |
|---|---------|-----|
| A1 | Board editor: play moves from the start position or from a FEN | M |
| A2 | Paste PGN / FEN / upload `.pgn` (multi-game files → pick one) | M |
| A3 | Live engine panel: eval bar, top 2–3 lines (MultiPV), depth, nodes/s, start/stop | M |
| A4 | "Analyze whole game" button to run the same full review pipeline | M |
| A5 | Variations (branching lines) in the move list | S |
| A6 | Clear banner: "Do not use engine assistance in live games" (see §9) | M |

### 3.3 Stats (across games)
| # | Feature | Pri |
|---|---------|-----|
| S1 | Stats page for a username over analyzed games: accuracy trend line, accuracy by phase (radar or bars), label distribution | M |
| S2 | Filters: time class (bullet/blitz/rapid/daily), color, date range, rated/unrated, result | M |
| S3 | Opening performance table (ECO/opening name, games, score, avg accuracy) | S |
| S4 | Blunder rate by phase and by time remaining bucket | S |
| S5 | Best / worst games list (by accuracy), most common mistake phase | S |
| S6 | "Analyze all recent games" batch queue with pause/resume | M |
| S7 | Compare to rating peers (static reference table of typical accuracy per rating band; label as approximate) | C |

### 3.4 Extension
| # | Feature | Pri |
|---|---------|-----|
| E1 | Runs only on `chess.com` game pages; does nothing else anywhere | M |
| E2 | Detect game over via DOM; no engine code loaded before that | M |
| E3 | Resolve the finished game (archive API match; fallback: scrape moves from DOM → PGN) | M |
| E4 | Open web app review page with the game loaded | M |
| E5 | Floating overlay panel (shadow DOM) with accuracy summary + eval graph + label counts | S |
| E6 | Inject label badges next to moves in chess.com's move list (best effort, feature-flagged) | S |
| E7 | Options page: username, preset, auto-open vs. show toast, overlay on/off | M |
| E8 | Local-only analysis inside the extension (offscreen document + bundled WASM) so overlay works without opening the site | S |

### 3.5 Product polish
| # | Feature | Pri |
|---|---------|-----|
| P1 | Landing page (§8.1) | M |
| P2 | Dark theme default + light theme | M |
| P3 | Settings page: preset, workers, thresholds, board theme, piece set, animations, reduce-motion | M |
| P4 | Accessible: keyboard, focus rings, ARIA on board/move list, color-blind-safe label glyphs (shape + color, never color alone) | M |
| P5 | Offline-capable review of cached games (service worker / PWA) | C |
| P6 | Privacy page ("everything runs on your device") | M |
| P7 | `/dev/bench` benchmark page (hidden from nav) to measure NPS and time-per-game on the user's hardware | M |

---

## 4. Data sources

### 4.1 chess.com Published-Data API (public, no auth)
- Archives list: `GET https://api.chess.com/pub/player/{username}/games/archives` → `{ archives: [ "https://api.chess.com/pub/player/{u}/games/2026/12", ... ] }`.
- Month: `GET https://api.chess.com/pub/player/{username}/games/{YYYY}/{MM}` → `{ games: [ { url, pgn, time_control, end_time, rated, uuid, time_class, rules, white:{username,rating,result,uuid}, black:{...}, accuracies?, initial_setup, fen, eco? } ] }`.
- Username must be lowercased in URLs. Validate input `^[A-Za-z0-9_-]{3,25}$` before any request.
- Only `rules === "chess"` games in v1 (skip chess960, bughouse, etc.; show them greyed with a reason).
- **CORS**: verify in the first implementation spike (`curl -I -H "Origin: https://example.com"`). If `Access-Control-Allow-Origin` is present, call directly from the browser. If not, proxy through a Next.js route handler `app/api/chesscom/[...path]/route.ts` that (a) allows only `api.chess.com/pub/player/*` paths, (b) sets a descriptive `User-Agent` with a contact email from env var `CHESSCOM_CONTACT`, (c) caches with `s-maxage=300, stale-while-revalidate`, (d) never forwards cookies.
- Be polite: fetch months **serially**, newest first, stop once enough games are collected; honor `429` with exponential backoff; cache archive responses in IndexedDB (current month: TTL 2 min; past months: effectively immutable, TTL 7 days).
- The game `url` ends with the numeric game id (e.g. `https://www.chess.com/game/live/123456789`). Normalize to `{ kind: "live" | "daily", id }`.

### 4.2 Opening book
- Source: the `lichess-org/chess-openings` dataset (TSV files `a.tsv` … `e.tsv` with `eco`, `name`, `pgn`; CC0). Vendor a processed copy at build time into `public/data/openings.json` (generated by `scripts/build-openings.ts`; commit the script, not necessarily the output — decide in Phase 3 and document).
- Index by **EPD** (FEN without halfmove/fullmove counters) so transpositions match: `Map<epd, { eco, name }>`.
- A ply is **Book** if the position *after* the ply is in the index **and** all earlier plies were Book (book is a prefix; once you leave it you can't return). Cap at ply 30.
- Record `leftBookAtPly` and the last known opening name.

### 4.3 Engine
- Package: `stockfish` on npm (stockfish.js, Stockfish compiled to WASM). Use a **lite, single-threaded** build. Pin the exact version; record `engineVersion` string from `id name` in results and in the cache key.
- Why single-threaded: multi-threaded WASM needs cross-origin isolation (COOP/COEP headers) and a SharedArrayBuffer, which is awkward on Vercel static + impossible to rely on inside extension pages. Parallelism comes from **one worker per core, each analyzing different positions** — positions are independent, so this scales near-linearly.
- License: Stockfish is GPLv3. Keep the repo public (or otherwise comply), keep the license text in `/public/licenses`, and add a visible "Powered by Stockfish (GPLv3)" link in the footer and the privacy page.
- Serve the `.wasm` and worker JS from `/public/engine/` with immutable caching headers (configure in `next.config.ts` `headers()`).

### 4.4 Importer interface (future-proofing)
```ts
interface GameSource {
  id: "chesscom" | "pgn" | "lichess";           // only chesscom + pgn in v1
  listGames(query: unknown, opts: { limit: number; before?: number }): Promise<GameSummary[]>;
  loadGame(ref: GameRef): Promise<ParsedGame>;
}
```

---

## 5. Domain model (TypeScript, in `src/lib/core/types.ts`)

```ts
export type Color = "w" | "b";
export type Phase = "opening" | "middlegame" | "endgame";

export type Label =
  | "brilliant" | "great" | "best" | "excellent" | "good"
  | "book" | "inaccuracy" | "mistake" | "miss" | "blunder"
  | "forced";                       // only legal move; excluded from accuracy

export interface ParsedGame {
  id: string;                       // chess.com uuid or hash of PGN
  source: "chesscom" | "pgn";
  url?: string;
  white: { name: string; rating?: number };
  black: { name: string; rating?: number };
  result: "1-0" | "0-1" | "1/2-1/2" | "*";
  termination?: string;             // "checkmate" | "resigned" | "timeout" | ...
  timeControl?: string;             // "600" | "180+2" | "1/86400"
  timeClass?: "bullet" | "blitz" | "rapid" | "daily";
  endTime?: number;                 // unix seconds
  initialFen: string;               // standard start unless [SetUp]
  plies: ParsedPly[];
}

export interface ParsedPly {
  index: number;                    // 0-based ply index
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  clockMs?: number;                 // remaining time after the move, from %clk
}

export interface EngineLine {
  multipv: 1 | 2 | 3;
  depth: number;
  scoreCp?: number;                 // white-perspective; undefined if mate
  mate?: number;                    // white-perspective; +N = white mates in N
  pv: string[];                     // UCI moves
}

export interface PositionEval {
  fen: string;
  ply: number;                      // position index (0..n)
  lines: EngineLine[];              // sorted by multipv
  bestMoveUci?: string;
  legalMoveCount: number;
}

export interface MoveReview {
  ply: number;
  color: Color;
  san: string;
  uci: string;
  label: Label;
  epBefore: number;                 // mover perspective
  epAfter: number;                  // mover perspective
  epLoss: number;                   // >= 0
  accuracy: number;                 // 0..100
  cpBefore?: number; cpAfter?: number;   // white-perspective, for display
  bestMoveUci?: string;
  bestMoveSan?: string;
  phase: Phase;
  sacrifice?: boolean;              // material sacrificed (for brilliant)
  isOnlyMove?: boolean;             // for great
  clockMs?: number;
}

export interface GameReview {
  schemaVersion: 1;
  gameId: string;
  engine: { name: string; version: string; depth: number; movetimeMs?: number; multipv: number };
  settingsHash: string;
  createdAt: number;
  moves: MoveReview[];
  summary: Record<Color, {
    accuracy: number;               // overall
    accuracyByPhase: Partial<Record<Phase, number>>;
    acpl: number;
    counts: Record<Label, number>;
    estimatedRating?: number;
  }>;
  phaseBoundaries: { middlegameStartPly?: number; endgameStartPly?: number };
  opening?: { eco?: string; name?: string; leftBookAtPly?: number };
  keyMoments: { ply: number; kind: "swing" | "missed-win" | "first-blunder" | "turning-point"; epDelta: number }[];
}
```

Cache key: `${gameId}|${engine.version}|${settingsHash}` where `settingsHash` covers depth/movetime, multipv, and the classification thresholds version. Bump `CLASSIFIER_VERSION` whenever classification logic changes so stale reviews are recomputed.

---

## 6. Analysis pipeline

### 6.1 Steps
1. Parse PGN → `ParsedGame` (use `chess.js`; handle comments, NAGs, `[%clk]`, `[SetUp]/[FEN]`, result tokens, multi-game files).
2. Build the list of `n+1` positions (before ply 0 … after last ply). Dedupe identical FENs (repetitions) within the game.
3. Skip positions with 0 legal moves (checkmate/stalemate): eval is fixed (mate = decisive, stalemate = 0).
4. Dispatch each remaining position to the worker pool. Each position is analyzed **once**; ply `i` classification uses the eval of position `i` (best play) and position `i+1` (after the move played).
5. Normalize all scores to white-perspective; convert to EP.
6. Classify each ply (§7). Compute accuracy (§7.4), phases (§7.5), key moments (§7.7), summary.
7. Persist to IndexedDB; render.

### 6.2 UCI settings per worker
```
uci
setoption name Threads value 1
setoption name Hash value 16          # MB; 16–32 is ample for per-position game review
setoption name MultiPV value 2
isready
# per position:
ucinewgame (only between games, not between positions — keep hash warm within a game)
position fen <fen>
go depth <D>          # or: go movetime <ms>
# collect "info ... multipv k score cp|mate ... pv ..." until "bestmove"
```
- Keep only the **last** `info` line per `multipv` at the final depth.
- If the position has exactly one legal move, set `MultiPV 1` for it (UCI engines cap MultiPV at the number of legal moves) and mark `isOnlyMove`.
- Use a per-position **watchdog timeout** (e.g. 15 s) → send `stop`, take whatever best info exists; mark `degraded: true` in dev logs.

### 6.3 Worker pool
- `poolSize = clamp(navigator.hardwareConcurrency - 1, 1, 8)` by default; user-overridable in Settings.
- Work queue with **ordered results** (store by position index). Prioritize the positions near the *current view* when the user opens a game before analysis finishes (progressive review: board is usable immediately; labels fill in as they arrive).
- Cancellation: `AbortSignal` → `stop` each worker, drop queue.
- Reuse workers across games; terminate on page hide after 60 s idle to free memory.
- Memory budget: ~250–300 MB per worker is the pessimistic estimate for engine + WASM heap + hash; **measure it** in `/dev/bench` and record the real number in the README. Default pool size must be capped so that estimated memory < 1.5 GB.

### 6.4 Presets
| Preset | Depth | Notes |
|---|---|---|
| Fast | 12 | Quick pass, noisier labels |
| **Standard (default)** | 16 | Good balance |
| Deep | 20 | Slow; best for important games |
Also support fixed `movetime` (ms per position) as an alternative mode. Display the preset's measured average seconds-per-game from the user's own machine after the first run (store in localStorage).

### 6.5 Performance targets (verify; do not assume)
Reference points found during research (native or desktop, not WASM): a 30-move game at depth 18 took about 11 s on one core of a desktop PC; a separate 47-position run at depth 18 with MultiPV 3 on 7 threads took about 81 s (≈ 1.7 s/position). WASM is typically slower than native, so treat these as a floor, not a promise. Targets for Standard (depth 16, MultiPV 2):
- 40-move game, 4 workers: ≤ 20 s; 8 workers: ≤ 12 s.
- 60-move game, 4 workers: ≤ 30 s.
- Time to first label visible: ≤ 3 s.
`/dev/bench` must report: NPS per worker, positions/second, total time for a fixed fixture game at each preset, and peak JS heap (`performance.memory` where available). Phase 2 acceptance requires recording these numbers in `docs/perf.md`.

---

## 7. Classification, accuracy, phases

All thresholds live in one file `src/lib/core/config.ts`, exported as a frozen object, with `CLASSIFIER_VERSION`. Tests must import constants rather than hardcode numbers.

### 7.1 Score → Expected points
White-perspective cp → Lichess-style win percent:

```
winPct(cp) = 50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)       // 0..100
EP = winPct / 100
```
- Clamp cp to ±1000 before the formula.
- Mate scores: mate for a side → EP = 1 for that side (cp = ±10000 pre-clamp equivalent); keep `mate` in the data for display ("M3").
- Mover-perspective: `epBefore = EP(position i)` from mover's side, `epAfter = EP(position i+1)` from mover's side (i.e. `1 - EP_white` when mover is black, consistently).
- `epLoss = max(0, epBefore_best - epAfter)` where `epBefore_best` is the EP of the engine's best line (PV1) for the position before the move. (Position `i` PV1 eval is the "ideal" outcome; `epAfter` is what the played move actually achieved.)

### 7.2 Loss bands (EP lost vs the best move, mover perspective)
These are the commonly reported chess.com cut-offs (third-party repos restate them as chess.com's published values; treat as tunable defaults):

| Label | EP loss |
|---|---|
| Best | played move == PV1 move, or loss < 0.005 |
| Excellent | ≤ 0.02 |
| Good | ≤ 0.05 |
| Inaccuracy | ≤ 0.10 |
| Mistake | ≤ 0.20 |
| Blunder | > 0.20 |

Chess.com's help center describes this as an **Expected Points model** (1.00 winning, 0.50 even, 0.00 losing). Do not claim our numbers are identical to chess.com's; ours are an independent implementation tuned to feel similar.

### 7.3 Special labels (evaluated in this order; first match wins)
1. **Forced**: only one legal move. Excluded from accuracy and counts-of-quality (still shown, neutral grey).
2. **Book**: in-book prefix per §4.2.
3. **Brilliant**: all must hold
   - move is Best or Excellent (`epLoss ≤ 0.02`);
   - **sacrifice**: simulate the engine's PV from the position *after* the move for up to 4 plies (stop early at a quiet position: last ply was not a capture/check); using `chess.js`, compare mover's material balance (P=1, N=3, B=3, R=5, Q=9; mover minus opponent) at the end vs before the move; sacrifice if the balance dropped by **≥ 2** and the move itself is not a pure recapture/exchange that restores material within that horizon;
   - the sacrificed material includes a piece (not only pawns);
   - `epAfter ≥ 0.50` (still fine after) and `epBefore ≤ 0.90` (not already totally winning);
   - not a promotion, not the first 8 plies, not Book.
   Config keys: `BRILLIANT_MIN_SAC`, `BRILLIANT_MIN_EP_AFTER`, `BRILLIANT_MAX_EP_BEFORE`, `BRILLIANT_PV_PLIES`.
4. **Great**: move is Best or Excellent **and** at least one of
   - **only-move**: PV2 EP is at least `GREAT_GAP = 0.15` lower than PV1 EP (i.e. every alternative loses a lot), and `epBefore` is not already ≥ 0.95;
   - **turning point**: the move changes the outcome bucket (losing ≤ 0.35 → equal-or-better ≥ 0.45, or equal 0.35–0.65 → winning ≥ 0.70) *after the opponent's previous ply was not a blunder they gave away for free*.
   Not Brilliant. Not a trivial recapture where the capture is the only legal-looking move for both engines' PVs (heuristic: if the move is a capture on the square the opponent just captured on, require the only-move condition with gap ≥ 0.25).
5. **Miss**: the opponent's previous ply was labeled Mistake or Blunder (epLoss ≥ 0.10), the best move from the current position would have reached `EP ≥ 0.75`, and the played move loses ≥ `MISS_MIN_LOSS = 0.10` (i.e. would otherwise be Inaccuracy/Mistake). Replaces Inaccuracy/Mistake; **Blunder stays Blunder**.
6. Otherwise label by the loss bands in §7.2.

A move whose eval comes from a degraded/timeout analysis gets its label capped at Good unless the band says worse (never award Brilliant/Great from a degraded analysis).

### 7.4 Accuracy
Per-move accuracy (Lichess-style mapping from win-percent drop, using win% in 0..100):

```
Δ = max(0, winPct_before_best_for_mover - winPct_after_for_mover)     // percentage points
acc = clamp( 103.1668100711649 * exp(-0.04354415386753951 * Δ) - 3.166924740191411 + 1, 0, 100 )
```
(Port constants from the open-source Lichess implementation `AccuracyPercent` in `lila`; the agent must re-read the source to confirm constants before freezing them, and note the commit hash in code comments.)

Game accuracy per player — Lichess's published method, which we reuse:
1. Slide a window over the win% series of the whole game (window size scales with game length; clamp roughly 2–8).
2. Volatility of each window = standard deviation of win% in the window (clamp weights to a sensible range, e.g. 0.5–12).
3. Volatility-weighted mean of that player's move accuracies, using those weights.
4. Harmonic mean of that player's move accuracies.
5. **Game accuracy = average of (3) and (4).**
Rationale (documented in UI tooltip): quiet positions count less, and bad moves are punished more by the harmonic mean.
Exclude **Forced** moves, and exclude the final move if the game ended by resignation on a decided position (config `EXCLUDE_TRAILING_RESIGN`).

ACPL (S): mean of `max(0, cpBestMoverPerspective - cpAfterMoverPerspective)` with each cp clamped to ±1000, excluding forced moves.

### 7.5 Phases and accuracy by phase
Chess.com's Game Review displays a precision score per game stage (opening, middlegame, endgame); Lichess Insights also detects the three phases. We implement our own detector:

- Use the Divider-style rules below (do not use a fixed move number).
- Port the logic of the scalachess `Divider` (read the source to confirm, document it in a code comment):
  - count major+minor pieces (R, B, N, Q) of both sides;
  - **Endgame** starts when major+minor ≤ 6;
  - **Middlegame** starts when major+minor ≤ 10, or the back ranks are sparse, or the "mixedness" score of the board crosses its threshold; also never before ply 10 unless the above triggers earlier by a queen trade pattern;
  - otherwise **Opening**.
- Phase of a ply = phase of the position *before* it is played.
- Per-phase accuracy for each player: same volatility-weighted + harmonic average as §7.4 but restricted to that player's moves in that phase. If a player has fewer than 3 moves in a phase, show "—".
- Show per-phase accuracy as a three-bar chart (White vs Black) plus a "weakest phase" chip.

### 7.6 Estimated rating (S, heuristic)
Map overall accuracy (and optionally ACPL) to an Elo estimate via a monotone piecewise-linear table stored in config; show with a "≈" and a tooltip: "rough estimate, not a rating". Do not claim equivalence with chess.com's estimate.

### 7.7 Key moments
Return up to 8, sorted by ply:
- biggest EP swings (|ΔEP| ≥ 0.20) per side,
- first Blunder per side,
- Misses where best move reaches EP ≥ 0.75,
- the turning point (largest sign change of EP − 0.5).
Each with `kind` and `epDelta`. UI jumps to the ply on click, and `J/K` cycle through them.

### 7.8 Determinism
Multi-threaded engines are nondeterministic, and even single-threaded results depend on hash state. For reproducibility: one thread per worker, fixed depth (not movetime) in tests, `ucinewgame` at the start of each game. Unit tests must **not** call the real engine except in a small, separate integration suite with tolerance (see §12).

---

## 8. Web app

### 8.1 Pages and routes (Next.js App Router, TypeScript strict)
| Route | Purpose |
|---|---|
| `/` | Landing page |
| `/games` | Username entry → recent games list (also `/games/[username]`) |
| `/review/[gameId]` | Full review page |
| `/analyze` | Analyze tab: PGN/FEN/board-from-scratch + live engine |
| `/stats/[username]` | Aggregate analytics |
| `/settings` | Preferences |
| `/privacy` | Privacy + fair-play + licenses |
| `/dev/bench` | Benchmarks (not linked in nav) |
| `/api/chesscom/[...path]` | Only if CORS requires it (see §4.1) |

All pages are client-heavy; use server components only for static shell/metadata. No cookies, no tracking, no third-party scripts.

#### Landing page (`/`)
Sections, in order:
1. **Hero**: bold headline ("Review every game. Locally."), sub-line, username input with a single primary CTA ("Review my games"), secondary link "Paste a PGN". Right side: an **animated board** that plays a short built-in famous-style tactical sequence (own PGN, public-domain game) with label badges popping in (Brilliant!, Blunder) to demonstrate the product. Pauses under `prefers-reduced-motion`.
2. **How it works** in 3 steps (Fetch → Analyze on your device → Review).
3. **What you get**: feature grid (move labels, accuracy by phase, eval graph, key moments, stats, extension).
4. **Privacy / speed strip**: "Runs in your browser. No servers. No account." with live NPS/benchmark teaser (from `/dev/bench` stored value if present).
5. **Extension section**: screenshot/mock of the overlay, "Install" button (placeholder link until published; also "Load unpacked" instructions).
6. **FAQ** (fair play, accuracy vs chess.com, how fast, data stored, engine license).
7. Footer: links, Stockfish credit, license, GitHub.

### 8.2 Review page layout (desktop ≥ 1100 px)
```
┌─────────────────────────────────────────────────────────────┐
│ Header: players, ratings, result, opening (ECO + name), time │
├───────────────┬───────────────────────┬─────────────────────┤
│ Eval bar +    │  Board (flippable)    │ Right panel (tabs): │
│ player strips │  best-move arrow      │  Summary | Moves    │
│ (clocks)      │  label badge on dest. │  Key moments | Time │
│               │  square               │                     │
├───────────────┴───────────────────────┴─────────────────────┤
│ Eval graph (win%) with label markers, phase bands, scrubber  │
└─────────────────────────────────────────────────────────────┘
```
- **Summary tab**: for each player — accuracy (big number with ring), accuracy by phase (3 bars), label tally table (icon + count), ACPL, estimated rating, opening name, "left book at move N".
- **Moves tab**: two-column SAN list; each move with a label glyph; hover tooltip shows `Δ win%` and best move SAN. Click to jump. Current move highlighted. **No prose.**
- **Key moments tab**: list with kind icon and swing; click jumps.
- **Time tab** (S): per-move time chart for both sides from `[%clk]`, time-trouble threshold line.
- Board: arrow for best move (PV1) in green, PV2 in blue (toggle), square highlights for from/to of the last move, a **label badge** (own icon) on the destination square of the last move.
- Mobile (<768 px): board on top, tabs below, eval graph collapsible, swipe left/right to step plies.
- Progressive loading: board and move list render immediately; labels, graph and accuracy fill in as analysis completes; progress pill with ETA and Cancel.

### 8.3 Games list (`/games/[username]`)
- Cards or dense table (toggle): opponent, color dot, result chip, time class icon, rating change if available, date, accuracy (if cached or if chess.com `accuracies` field present — mark "chess.com" source and visually distinguish from ours), opening, "Review" / "Reviewed ✓".
- Filters: time class, color, result, rated, date range; text search for opponent.
- "Analyze all shown" batch button (queue UI; pause/resume; concurrency 1 game at a time using the full pool).
- Infinite scroll by month (serial fetching), skeleton loaders, friendly empty/error states (unknown user, rate limit, offline).

### 8.4 Analyze tab (`/analyze`)
- Left: board (play moves, drag pieces, undo, flip, reset, "setup position" editor with piece palette, FEN field).
- Right: input area (paste PGN/FEN, drop `.pgn`), move list with variations (S), engine panel (eval bar, 3 lines, depth, NPS, Start/Stop), button **"Run full review"** which uses the review pipeline and routes to the same review UI.
- Engine panel is off by default; user clicks to start. Persistent small notice (§9.1).

### 8.5 Stats page
- Header: username, avatar (from chess.com profile API if available; else initials), games analyzed count.
- Cards: avg accuracy, avg per-phase accuracy, blunders/game, miss rate, best-ever accuracy game.
- Charts: accuracy over time (line with rolling mean), label distribution (stacked bars by time class), phase weakness (grouped bars), opening table, time-trouble blunder heatmap (S).
- Everything computed client-side from the IndexedDB review cache; clear message when few games are analyzed with a CTA to batch-analyze.

### 8.6 Settings
Preset, custom depth/movetime, pool size, hash MB, MultiPV (2 default), classification threshold overrides (advanced, with reset), theme (dark/light/system), board theme, piece set, coordinates on/off, animations on/off, sound on/off, data management (export all reviews as JSON, import, clear cache, show storage used).

### 8.7 Design system
Direction: **"chess lab"** — editorial and instrument-like, not a generic dashboard. Dark by default.

- **Typography**: display `Space Grotesk` (or `Sora`), body `Inter`, numerals/code `JetBrains Mono`. Load via `next/font`, subset, `display: swap`. Tabular numerals for all scores and clocks.
- **Color tokens** (CSS variables; define in `src/styles/tokens.css`; both themes):
  - surfaces: `--bg` near-black blue-slate, `--panel`, `--panel-2`, `--line`
  - text: `--fg`, `--fg-dim`
  - accent: one signature hue (electric lime or teal) for primary actions and the eval bar
  - **label colors** (also paired with distinct glyph *shapes* for color-blind safety):
    | Label | Hue | Glyph idea |
    |---|---|---|
    | Brilliant | cyan/teal | double-star burst |
    | Great | blue | single bold "!" in a hex |
    | Best | green | star |
    | Excellent | light green | thumbs-up chevron |
    | Good | soft green/grey | check |
    | Book | warm tan | open book |
    | Inaccuracy | yellow | "?!" |
    | Mistake | orange | "?" |
    | Miss | red-orange | crossed target |
    | Blunder | red | "??" |
    | Forced | grey | arrow-in-box |
  - **Draw all glyphs ourselves** as inline SVG components in `src/components/labels/`. Do not copy chess.com or Lumi artwork.
- **Components**: board (use `react-chessboard` + `chess.js`, or a custom SVG board if the library blocks badges/arrows needs), eval bar (animated), eval graph (Recharts or visx; area chart with phase bands and clickable markers), accuracy ring (SVG), tally table, move list, key-moment list, progress pill, toasts, command palette (`⌘K`: go to games, analyze, settings) (S).
- **Motion**: Framer Motion for page transitions, badge pop, eval bar easing; all disabled under `prefers-reduced-motion` and the in-app toggle.
- **Layout**: CSS grid, container queries where useful, 8-px spacing scale. Real empty states and skeletons everywhere.
- **Charts**: follow clear data-viz rules — direct labels over legends where possible, accessible contrast in both themes, tooltips with keyboard access, no chart junk.
- Piece set: ship one permissively licensed set (record license in `/public/licenses`). Board themes: 4 (classic wood, slate, green, mono).
- **Accessibility**: WCAG AA contrast; focus-visible rings; ARIA roles for move list (`role="listbox"`/grid as appropriate); screen-reader announcement of current move + label; full keyboard control.

### 8.8 State and storage
- `zustand` (or React context + reducers) for UI state; **Dexie** (IndexedDB) for: `games`, `reviews`, `archives` (fetch cache), `settings`.
- Schema versioning with Dexie migrations. Reviews store `schemaVersion` and `classifierVersion`; mismatched versions are recomputed lazily when the user opens a game (the raw per-position evals are stored separately so re-classification does **not** require re-running the engine). Store `PositionEval[]` in a `evals` table keyed by `gameId|engineVersion|settingsHash`.
- Size guard: warn at 200 MB; provide "clear old reviews".

### 8.9 Vercel / Next config
- Next.js latest stable, App Router, TypeScript `strict`, ESLint, Prettier.
- `vercel.json` (initial commit; see plan Phase 0): **deploy only the default branch `main`**.
- `next.config.ts`: headers for `/engine/*` (long-lived immutable cache, correct `application/wasm` MIME), `poweredByHeader: false`, strict CSP in report-only first, then enforced (allow `'wasm-unsafe-eval'`, `worker-src 'self' blob:`).
- No environment secrets required in v1. Optional: `CHESSCOM_CONTACT` for the proxy User-Agent.

---

## 9. Fair play and compliance

### 9.1 Principles
- The product is for **post-game** analysis only. Chess.com's fair-play rules prohibit engine assistance during live games; the user explicitly requires that nothing in this project can run during a live game.
- Show a persistent, plain notice on `/analyze` and in the extension's options: "Don't use engine assistance during live games."

### 9.2 Hard guarantees (must be enforced in code and tests)
1. The extension's content script bundle contains **no engine code and no engine loader** in its initial chunk. The engine/analysis chunk is dynamically imported only after `gameOver === true` has been detected **and** confirmed by at least two independent signals (e.g. result banner present **and** game-clock stopped / move list final / archive shows the game as finished).
2. The content script **never** reads the board state to compute moves on a live game. Before game over it only runs a lightweight observer for the game-over signal.
3. No analysis is started for URLs that look like in-progress games unless game-over is confirmed.
4. Unit test: a mock DOM in "game in progress" state ⇒ the analysis entrypoint is never imported (assert via a spy on the dynamic import).
5. Extension options page states these guarantees in plain language.
6. The web app's engine UI is only reachable from `/review`, `/analyze`, `/stats` (all post-hoc). The `/api` proxy (if any) only proxies finished-game archives.

### 9.3 Terms and API etiquette
- Use only the public Published-Data API; no scraping of authenticated endpoints, no cookies, no login automation.
- Send a descriptive User-Agent from the proxy; throttle; cache.
- Disclaimer in footer: "Not affiliated with chess.com or Lumi Chess."
- Do not copy their copy, icons, or sounds.

---

## 10. Chrome extension (Manifest V3)

### 10.1 Tooling and structure
```
extension/
  manifest.json (or generated by WXT)
  src/
    content/detector.ts        # tiny; no engine; DOM observers for game-over
    content/overlay/           # shadow-DOM panel (S)
    background/service-worker.ts
    options/                   # options page (React or vanilla)
    offscreen/                 # offscreen document hosting engine pool (S)
  build config (WXT or Vite + crxjs)
```
Shared code is imported from `src/lib/core` and `src/lib/engine` via a path alias; the Next build must ignore `extension/`.

### 10.2 Manifest essentials
- `manifest_version: 3`
- `host_permissions`: `https://www.chess.com/*`, `https://api.chess.com/*`
- `permissions`: `storage`, `offscreen` (only if E8), `tabs` not required (use `chrome.tabs.create` which needs no permission).
- `content_scripts.matches`: chess.com game URL patterns only (e.g. `https://www.chess.com/game/live/*`, `https://www.chess.com/game/daily/*`, `https://www.chess.com/live*`, `https://www.chess.com/play/*`). **The agent must verify the real URL patterns by loading chess.com pages in a browser** (Claude in Chrome is available) and write the findings to `docs/extension-notes.md`.
- `content_security_policy.extension_pages`: `script-src 'self' 'wasm-unsafe-eval'; object-src 'self'`.
- `web_accessible_resources`: only what the overlay needs, scoped to chess.com.
- No remote code, no `eval`, no analytics.

### 10.3 Game-over detection
Selectors will change; so:
- Keep **all selectors in one file** `selectors.ts` as arrays of fallbacks, each documented with the date last verified.
- Signals (need ≥ 2 to confirm):
  1. A game-over modal/banner/result element appears (inspect real DOM; e.g. a container with the result header and "New Game"/"Rematch"/"Game Review" buttons).
  2. The result text in the move list footer / header (`1-0`, `0-1`, `½-½`) is present.
  3. The player clocks stop updating for ≥ 3 s while no move is made, and the URL still points to the game.
  4. (After confirmation) the current-month archive lists a game whose `url` ends with this game id.
- Use `MutationObserver` on a narrow container (not `document.body` subtree if avoidable) with debounce; disconnect once game over is confirmed or the page navigates (handle SPA navigation via `popstate`/URL polling).
- Handle: resign, timeout, abandon, draw agreement, checkmate, stalemate, and **spectating/finished-game pages** (opening an old game: treat as already over).

### 10.4 Resolving the game
Order of attempts after game over:
1. Parse the game id from the URL.
2. Fetch the current month archive (and previous month if within the first minutes of a new month); find the game by `url` suffix. Retry with backoff (2 s, 4 s, 8 s … up to ~2 min) because archives lag.
3. Fallback: build a PGN by scraping the SAN move list from the DOM plus player names/result. Mark source `"dom"` and warn in UI that clocks may be missing.
4. If all fail, show a toast with "Paste PGN manually" linking to `/analyze`.

### 10.5 What happens next
- **v1 (E4)**: open `https://<app-domain>/review/<gameId>?src=ext` in a new tab (domain configurable in options; default from build env). The web app fetches and analyzes.
- **E5/E8 overlay**: render a shadow-DOM side panel (collapsible, draggable) that shows accuracy for both players, three-phase bars, tally, mini eval graph, and "Open full review" button. Analysis runs in an **offscreen document** with its own worker pool (MV3 service workers cannot host long-lived WASM workers reliably).
- **E6 badges**: inject small label glyphs into chess.com's move list rows by matching move text + index; wrap in try/catch, disable automatically if the structure isn't recognized; never touch the board or game controls; remove on navigation. Provide a feature flag in options. Document clearly that DOM injection is best-effort and may break when chess.com updates its UI.

### 10.6 Options page
Username (optional, used to highlight "you"), auto-open vs. toast, preset, overlay on/off, badges on/off, app domain, "Clear extension data", and the fair-play statement.

---

## 11. Repository layout (single Next.js app at repo root — keeps Vercel config trivial)

```
/
├─ vercel.json
├─ package.json, pnpm-lock.yaml (or package-lock), tsconfig.json
├─ next.config.ts, eslint config, prettier config, .editorconfig, .gitignore, .nvmrc
├─ README.md
├─ docs/
│  ├─ plan.md   spec.md
│  ├─ perf.md   extension-notes.md
│  └─ reviews/  TEMPLATE.md  BACKLOG.md  phase-0.md … phase-N.md
├─ public/
│  ├─ engine/   (stockfish wasm + worker)
│  ├─ data/     (openings.json)
│  └─ licenses/
├─ scripts/     (build-openings.ts, copy-engine.ts, fixtures tools)
├─ src/
│  ├─ app/                (routes)
│  ├─ components/         (ui, board, charts, labels, layout)
│  ├─ lib/
│  │  ├─ core/            (pure TS: types, config, pgn, winpct, classify, accuracy, phases, book, keymoments)
│  │  ├─ engine/          (uci client, worker, pool)
│  │  ├─ chesscom/        (api client, normalizers)
│  │  ├─ db/              (dexie schema)
│  │  └─ stats/           (aggregations)
│  └─ styles/
├─ tests/
│  ├─ unit/  fixtures/  e2e/
└─ extension/             (separate build; excluded from Next build)
```
`src/lib/core` must stay **pure** (no DOM, no React, no Node-only APIs) so it runs in Next, workers, the extension, and Vitest.

---

## 12. Testing strategy

- **Unit (Vitest)**: `winPct`, EP conversion, mate handling, loss bands, accuracy mapping, game accuracy (hand-computed fixtures), phase detection (golden positions), book matching with transpositions, PGN parsing (clocks, comments, FEN start, multi-game), chess.com response normalizers, cache key/versioning, sacrifice detector (curated positions).
- **Golden fixtures**: store 8–12 finished games (own PGNs or public-domain) with pre-computed `PositionEval[]` JSON so the classifier tests don't need the engine. Include: a brilliant sacrifice, an only-move great, a missed win, a blunder-fest, a short mate, a long endgame, a resignation, a timeout.
- **Engine integration (Vitest, node, slow, optional in CI)**: run the real engine on 3 fixture positions at depth 12; assert bestmove/eval within tolerance windows (not exact).
- **E2E (Playwright)**: landing → enter username (mocked API via route interception) → games list → open review → labels appear → key navigation works; Analyze tab paste PGN; offline cached review opens; extension detector tests against saved HTML snapshots of chess.com game-over DOM (in `tests/fixtures/dom/`).
- **Fair-play tests**: §9.2 item 4.
- **A11y**: `axe` checks on main pages in Playwright.
- **Type/lint**: `tsc --noEmit`, ESLint, Prettier check — all green on every phase gate.
- **CI** (GitHub Actions; runs on *all* branches — CI is not deployment): install, typecheck, lint, unit tests, build. E2E on `main` and PRs.

---

## 13. Security, privacy, robustness

- All user input validated (username regex, PGN size limit e.g. 1 MB, FEN validated via chess.js).
- No `dangerouslySetInnerHTML`; PGN comments sanitized/ignored.
- Proxy route (if used): strict allow-list, no open redirects, timeouts, response size cap.
- Extension: minimal permissions, no remote code, message passing validated (origin + schema).
- Privacy: nothing leaves the device except requests to `api.chess.com`; state this on `/privacy`; no cookies, no analytics.
- Errors: error boundaries per route; engine crash ⇒ restart worker and re-queue the position (max 2 retries).
- Observability: dev-only console logger with levels; no telemetry.

---

## 14. Acceptance criteria (v1 "done")

1. Fresh clone → `pnpm i && pnpm dev` works; `pnpm build` passes; all tests green.
2. Enter a real chess.com username → recent games listed (or a friendly error).
3. Open a 40-move game → board usable instantly; labels progressively appear; completes within the §6.5 target on a 4-core machine; result cached; second open is instant.
4. Review shows: all labels incl. Brilliant/Great/Miss logic per §7.3, accuracy overall + per phase, tally table, eval graph with markers, key moments, opening + left-book marker, best-move arrow.
5. Analyze tab: paste PGN, paste FEN, build a position from scratch, live engine lines, "Run full review".
6. Stats page works over ≥ 5 analyzed games with filters.
7. Extension: loads unpacked; on a live chess.com game does **nothing visible and loads no engine chunk** (verified by test + manual check of the network/Sources panel); on game over detects within ~2 s, resolves the game, opens the review (E4); overlay (E5/E8) works or is cleanly feature-flagged off with documented reason.
8. `vercel.json` makes only `main` deploy; verified by pushing a non-main branch and observing no deployment (user does this; plan documents the check).
9. Every phase has a committed caveman review file with all P0/P1 findings fixed (see plan.md).
10. README documents setup, architecture, how classification works, fair-play guarantees, benchmarks, and known limitations (DOM injection fragility, engine strength vs native, label differences vs chess.com/Lumi).

---

## 15. Known risks and open questions (agent: resolve and record in docs)

1. **CORS on chess.com API** — decide direct vs. proxy in Phase 1.
2. **Stockfish WASM build choice** — confirm the npm package version, file layout, and that the lite single-thread build works in both a Next.js worker and an MV3 extension page. Record in `docs/perf.md`.
3. **Chess.com DOM** — selectors for game over and move list; verify on live pages; keep fallbacks.
4. **Label parity** — our Brilliant/Great heuristics will not match chess.com/Lumi exactly. Build a small calibration harness (`scripts/calibrate.ts`) that compares our labels with chess.com's own `accuracies` field (when present in the API response) and any labels the user supplies, and report agreement rates. Tune thresholds in `config.ts`, bump `CLASSIFIER_VERSION`.
5. **Accuracy parity** — our accuracy uses the Lichess method; chess.com's formula is not public, so numbers will differ by a few points. Say so in the UI tooltip.
6. **Memory on low-end devices** — adaptive pool size; allow 1 worker.
7. **GPL** — repo must remain compliant (public repo + license notices).
8. **Hosting domain** — extension needs the final Vercel domain; make it a build-time env var and an options-page override.
