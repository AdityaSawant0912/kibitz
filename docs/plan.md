# PLAN — Kibitz (self-hosted chess game review)

Companion to `spec.md`. **Read `spec.md` fully before starting.** This file says *what order to build in* and *how to gate each phase*. The spec says *what to build*.

---

## 🎯 GOAL (read this first)

Build **Kibitz**: a free, self-owned replacement for paid chess game-review tools (chess.com Game Review, Lumi Chess).

1. A **Next.js web app** (deployed on Vercel) where the owner enters a chess.com username, sees recent finished games, and opens a full review: move labels (Brilliant, Great, Best, Excellent, Good, Book, Inaccuracy, Mistake, Miss, Blunder), overall and per-phase accuracy, eval graph, key moments, opening/book exit, and aggregate stats across games. Also an **Analyze tab** to paste a PGN/FEN or set up a position from scratch, with a live engine panel.
2. A **Chrome extension (MV3)** that runs **only on chess.com**, does **nothing while a game is live**, and once the game is over, loads the finished game and shows the review (opens the web app; and, where feasible, overlays results on chess.com's own page).
3. All engine work runs **in the user's browser** via Stockfish WASM. No server engine, no Docker, no database in v1.
4. **No text commentary on moves.** Only labels, numbers and charts.
5. **Fair play is non-negotiable**: no engine code can load or run during a live game (spec §9.2).
6. The design must be **rich and distinctive** (spec §8.7), not a template.

**Definition of done**: every acceptance criterion in `spec.md` §14 passes, every phase has a committed review file with all P0/P1 findings fixed, and the README documents setup, architecture, benchmarks and limitations.

**Operating mode**: the owner will be away. Work autonomously through all phases in order. Make reasonable decisions, record each in `docs/decisions.md` (one line each: decision, why), and keep going. Stop and write a note in `docs/BLOCKERS.md` only for things you truly cannot do (e.g. needs the owner's Vercel/GitHub login, or a decision that is irreversible and could reasonably go either way).

---

## Ground rules

### Git, branches, deploys
- The owner sets up the Git remote and the Vercel project. You: `git init` if needed, commit locally, **push only if `origin` already exists**. Never force-push. Never run `vercel deploy`/`vercel --prod`. Never edit Vercel project settings.
- **Only `main` deploys.** This is enforced by `vercel.json` in the very first commit (Phase 0).
- Work on a branch per phase: `phase-1-data`, `phase-2-engine`, … Open/merge into `main` **only after** the phase gate passes (below). Merging to `main` triggers a production deploy, so `main` must always build and pass tests.
- Commit style: Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`). Small, atomic commits. One merge commit (or squash) per phase with message `phase N: <title>`.
- Never commit secrets, `.env*` (except `.env.example`), build output, or `node_modules`.

### Tooling defaults (override only with a recorded decision)
- Node LTS (record in `.nvmrc`), **pnpm**, Next.js latest stable (App Router), TypeScript `strict`, ESLint, Prettier, Vitest, Playwright, Tailwind CSS (+ CSS variables for tokens), Framer Motion, Dexie, Zustand, `chess.js`, `react-chessboard` (or custom SVG board), Recharts or visx, `stockfish` (npm; lite single-thread WASM build; pin version).
- `src/lib/core` is **pure TypeScript** (no DOM/React/Node-only APIs).
- Prefer the browser tools available to you (Claude in Chrome) to verify real chess.com pages and to look at the UI you build. Take screenshots of the finished pages and keep them in `docs/screenshots/`.

### Research that must happen early (record answers in docs)
- Does `api.chess.com` send CORS headers? (spec §4.1) → `docs/decisions.md`
- Which `stockfish` npm build and file layout works in a Next worker **and** in an MV3 extension page? → `docs/perf.md`
- Real chess.com URL patterns and DOM for game-over and move list. → `docs/extension-notes.md`
- Read the Lichess `AccuracyPercent` source and scalachess `Divider` source to confirm constants/logic referenced in spec §7.4–7.5; cite commit hashes in code comments.

---

## The caveman code review gate (applies to EVERY phase)

At the end of each phase, before merging to `main`:

1. **Run a caveman-style code review** of everything changed in the phase (`git diff main...HEAD`). If the `caveman` skill is available, use it; otherwise follow the style rules below. Prefer a **fresh reviewer context** (a separate subagent that did not write the code) so the author is not grading its own work.
2. **Caveman style**: terse, blunt, fragments, no filler, no praise. Example: `bug. winPct no clamp. cp 20000 → NaN. clamp ±1000. fix.` / `smell. god function 140 lines. split.` / `ok.` for clean files. Technical accuracy stays full; only the words shrink.
3. **Review checklist** (cover all): correctness vs `spec.md`; edge cases (mate scores, 1 legal move, empty PGN, 0-move game, repetition, promotions, en passant, castling); error handling; types (`any`, unsafe casts); performance (re-renders, worker leaks, memory); security (input validation, XSS, proxy abuse, extension permissions); accessibility; fair-play guarantees (spec §9.2); dead code; test gaps; naming; docs drift.
4. **Record** the review in `docs/reviews/phase-N.md` using `docs/reviews/TEMPLATE.md` (a table: ID, severity, file:line, caveman note, status, fix commit SHA).
5. **Severity**: `P0` = broken/security/fair-play violation; `P1` = wrong behavior, missing required feature, flaky test; `P2` = smell/perf/readability; `P3` = nit.
6. **Fix rule**: all **P0 and P1 are fixed** before the gate passes. P2 fixed unless costly — then moved to `docs/reviews/BACKLOG.md` with a reason. P3 optional.
7. **Re-review** the fixes (second caveman pass, short) until the review returns zero P0/P1. Append the re-review result to the same phase file.
8. **Gate checklist** (all must be true): `pnpm typecheck && pnpm lint && pnpm test && pnpm build` green; phase acceptance criteria met; review file committed with every P0/P1 marked `fixed` + SHA; docs updated (README/spec drift noted in `docs/decisions.md`).
9. **Tracked from the first commit**: the review structure (`docs/reviews/TEMPLATE.md`, `BACKLOG.md`, and a stub `phase-0.md`) is created in the **initial commit**, so every later review is tracked in Git from day one.

---

## Phase 0 — Bootstrap and the initial commit

**Purpose**: give the owner a repo they can push and connect to Vercel immediately.

Tasks
1. Scaffold a Next.js app **at the repo root** (App Router, TypeScript, ESLint, Tailwind, `src/` dir, import alias `@/*`). Use `pnpm`.
2. Add `vercel.json` at the root with exactly this behavior — **only `main` deploys, every other branch does not**:
   ```json
   {
     "$schema": "https://openapi.vercel.sh/vercel.json",
     "git": {
       "deploymentEnabled": {
         "main": true,
         "**": false
       }
     },
     "ignoreCommand": "[ -n \"$VERCEL_GIT_COMMIT_REF\" ] && [ \"$VERCEL_GIT_COMMIT_REF\" != \"main\" ]"
   }
   ```
   Notes: `git.deploymentEnabled` takes minimatch branch patterns, and when a branch matches several rules, one `true` is enough to deploy, so `main` still deploys while `**` turns everything else off. The `ignoreCommand` is a second safety net: exit code 0 means "skip this build", so any build whose branch name is set and is not `main` is skipped. Add `docs/decisions.md` entry explaining both layers. In the README "Deploying" section, tell the owner to verify once: push a throwaway branch `test/no-deploy` and confirm Vercel shows no deployment (and that the Vercel project's Production Branch is `main`).
3. Add: `.gitignore`, `.nvmrc`, `.editorconfig`, Prettier config, `.env.example` (documenting optional `CHESSCOM_CONTACT`), `LICENSE` (GPL-3.0 — compatible with bundling Stockfish; note in decisions), `README.md` (what it is, scripts, deploy notes, fair-play statement, "work in progress").
4. Scripts in `package.json`: `dev`, `build`, `start`, `lint`, `typecheck` (`tsc --noEmit`), `test` (Vitest), `test:e2e`, `format`, `format:check`.
5. Minimal home page placeholder that renders "Kibitz" and a build-time constant `APP_NAME`; `app/layout.tsx` with `next/font`, metadata, theme tokens file `src/styles/tokens.css` (full tokens come in Phase 4).
6. Create `docs/` with `plan.md` and `spec.md` (copies of these files), `docs/decisions.md`, `docs/BLOCKERS.md` (empty header), `docs/perf.md` (empty header), `docs/extension-notes.md` (empty header), and `docs/reviews/{TEMPLATE.md,BACKLOG.md,phase-0.md}`.
7. Add GitHub Actions CI (`.github/workflows/ci.yml`): install, typecheck, lint, test, build, on **all branches** and PRs (CI is not deployment).
8. Set up Vitest with one trivial passing test, and Playwright config with one smoke test (home page renders).
9. Make sure `extension/` is excluded from Next's `tsconfig`/ESLint (create the empty folder with a README).

Acceptance
- `pnpm i && pnpm dev` works; `pnpm build` passes; all scripts pass.
- `vercel.json` present and valid JSON in the first commit.
- First commit contains: Next.js app, `vercel.json`, docs (plan/spec), review tracking files, CI.
- Commit message: `chore: bootstrap Kibitz (Next.js app, vercel.json main-only deploys, docs, review tracking)`.

Review gate: caveman review of the scaffold (config correctness, `vercel.json` validity, no secrets, scripts, CI). Fill `docs/reviews/phase-0.md`, fix P0/P1 in follow-up commits. **The review stub and template are in the initial commit; the phase-0 findings land in the next commit(s) on `main`.**

---

## Phase 1 — Core domain and chess.com data

Tasks
1. `src/lib/core/types.ts` (spec §5), `config.ts` (all thresholds, `CLASSIFIER_VERSION`, presets), `winpct.ts` (spec §7.1) with unit tests.
2. `src/lib/core/pgn.ts`: PGN → `ParsedGame` using `chess.js`; parse `[%clk]`, `[SetUp]/[FEN]`, results, multi-game PGN splitting; size/validity limits; robust errors. Fixtures: 8+ PGNs including chess.com-style PGNs with clock comments.
3. `src/lib/chesscom/`: typed client (`listArchives`, `getMonth`), username validation, normalizers (live/daily id extraction, time class, result mapping incl. timeout/resign/abandon/agreed draw), serial month fetching with backoff on 429, in-memory cache now (IndexedDB in Phase 2).
4. **CORS spike**: test direct browser fetch. If blocked, implement the allow-listed proxy route (spec §4.1).
5. Minimal temporary UI at `/games/[username]` listing games (will be redesigned in Phase 5).
6. Fixtures: recorded API responses (anonymized or public) for tests; mock via MSW or fetch stubs.

Acceptance
- Typing a real username lists real recent games (manual check with browser tools; save a screenshot).
- All parsing tests pass; invalid usernames/PGNs rejected with clear errors.
- No `any` in `src/lib/core` and `src/lib/chesscom`.

Review gate: caveman review. Focus: PGN edge cases, API error handling, input validation, proxy abuse.

---

## Phase 2 — Engine layer, pool, cache, benchmark

Tasks
1. Select and vendor the Stockfish WASM build into `public/engine/` via `scripts/copy-engine.ts` (postinstall or prebuild). Pin version. Headers in `next.config.ts` (spec §8.9).
2. `src/lib/engine/uci.ts`: typed UCI client over a Worker (init handshake, `setoption`, `position`, `go depth|movetime`, parsing `info` with `multipv`, `score cp|mate`, `pv`; normalize to white-perspective; resolve on `bestmove`; watchdog timeout; crash recovery).
3. `src/lib/engine/pool.ts`: worker pool (spec §6.3) with ordered results, priority queue, cancellation via `AbortSignal`, progress events, adaptive pool size, idle termination.
4. `src/lib/engine/analyzeGame.ts`: builds positions from `ParsedGame`, dedupes FENs, handles terminal positions and single-legal-move positions, returns `PositionEval[]` (no classification yet).
5. Dexie DB (`src/lib/db`): tables `games`, `evals`, `archives`, `settings`, `reviews` (reviews filled in Phase 3). Cache keys per spec §8.8. Wire archive caching.
6. `/dev/bench`: fixture game run at Fast/Standard/Deep, NPS per worker, positions/sec, total time, JS heap if available, pool size sweep (1…max). Persist last result in localStorage for the landing page teaser.
7. Write measured numbers (machine description, preset, pool size, seconds) to `docs/perf.md`, compare with the §6.5 targets, and if targets are missed, tune (hash size, depth defaults, pool size) and record why.
8. Engine integration test (node or Playwright) at depth 12 with tolerances.

Acceptance
- A 40-move fixture game fully analyzed in the browser within the §6.5 target (or documented deviation + tuned defaults).
- Cancelling mid-run stops all workers within 1 s; no leaked workers (check `performance`/worker count in test).
- Re-opening the same game reads from cache with zero engine calls (assert in test).

Review gate: caveman review. Focus: worker lifecycle/leaks, race conditions, ordering bugs, perspective/sign errors (the classic: cp sign flips with side to move), mate handling, memory.

---

## Phase 3 — Classification, accuracy, phases, book

Tasks
1. `winpct`/EP finished and tested; `classify.ts` implementing spec §7.2–7.3 in the exact precedence order; `sacrifice.ts` (material delta over PV horizon); `keymoments.ts`.
2. `accuracy.ts`: per-move and game accuracy (volatility-weighted + harmonic mean), ACPL, excluded-move rules (forced, trailing resignation).
3. `phases.ts`: Divider-style phase detection; per-phase accuracy.
4. `book.ts` + `scripts/build-openings.ts`: build the EPD-indexed openings file from the Lichess openings dataset; transposition-safe prefix logic; `leftBookAtPly`; opening name.
5. `review.ts`: orchestrates `ParsedGame + PositionEval[] → GameReview`. Pure and deterministic. Re-classification from cached `PositionEval[]` without re-running the engine when `CLASSIFIER_VERSION` changes.
6. **Golden fixtures** (spec §12): ≥ 8 games with precomputed evals and expected labels for specific plies (brilliant, great, miss, blunder, book exit, etc.). Hand-verify at least the Brilliant/Great/Miss cases and write the reasoning in the fixture README.
7. `scripts/calibrate.ts`: compare our overall accuracy with chess.com's `accuracies` field (when the API provides it) across ≥ 30 recent games of the owner's username; output agreement stats and mean absolute difference to `docs/calibration.md`. Tune thresholds only with a recorded reason; bump `CLASSIFIER_VERSION`.
8. Property tests (fast-check or equivalent): accuracy monotonic in loss; EP in [0,1]; labels never "better" when loss increases; mate-for-mover never produces Blunder unless mate is thrown away.

Acceptance
- Reviewing a fixture game produces labels, accuracy, phases, key moments, opening — all matching golden expectations.
- Calibration report committed; differences vs chess.com documented honestly.
- 100% of public functions in `src/lib/core` have unit tests; coverage for `core` ≥ 90% lines.

Review gate: caveman review. Focus: sign/perspective errors, threshold boundaries (≤ vs <), Brilliant false positives (recaptures, forced sequences), double counting, division by zero (empty phases), float formatting.

---

## Phase 4 — Design system and review UI

Tasks
1. Design tokens (`src/styles/tokens.css`) for dark + light; typography with `next/font`; spacing, radius, shadows; motion tokens; label color/glyph set as own SVG components (spec §8.7).
2. Base components: Button, Input, Tabs, Tooltip, Toast, Card, Chip, Progress pill, Skeleton, Kbd, Dialog, Switch/Select, Command palette (S).
3. Board component with arrows, last-move highlight, **label badge on destination square**, flip, coordinates, board themes (4) and one permissively licensed piece set (license in `/public/licenses`).
4. Eval bar (animated), eval graph with phase bands and clickable label markers, accuracy ring, per-phase bars, tally table, move list (SAN + glyph + tooltip with Δwin% and best move), key-moments list, time chart (S).
5. `/review/[gameId]` page per spec §8.2: progressive loading while analysis runs, cancel, keyboard shortcuts (spec R22), mobile layout with swipe, empty/error states.
6. State management and persistence wired to Dexie.
7. Playwright e2e for the happy path with mocked API + prerecorded evals; axe a11y checks; screenshot into `docs/screenshots/`.

Acceptance
- A real game from the owner's account reviews end to end with correct visuals in dark and light themes at 1440 px, 1024 px and 390 px widths (take screenshots at each).
- Labels never rely on color alone. Keyboard-only navigation works. `prefers-reduced-motion` honored.
- Lighthouse: Accessibility ≥ 95; no layout shift on load; review page interactive in < 2 s before analysis completes.

Review gate: caveman review. Focus: a11y, re-render storms, large-list performance, memory leaks from listeners, visual regressions, hard-coded colors outside tokens.

---

## Phase 5 — Landing, games, Analyze tab, settings

Tasks
1. **Landing page** (spec §8.1): hero with animated demo board and badge pops, how-it-works, features, privacy/speed strip (uses `/dev/bench` result if present), extension section, FAQ, footer with Stockfish credit and disclaimers.
2. **Games page** redesign (spec §8.3): cards/table toggle, filters, search, month-by-month infinite scroll, batch "Analyze all shown" queue with pause/resume and a global queue indicator.
3. **Analyze tab** (spec §8.4): playable board from scratch or FEN, setup-position editor, paste/upload PGN/FEN, multi-game PGN chooser, live engine panel (MultiPV 3, eval bar, depth, NPS, start/stop), "Run full review" → review UI. Variations (S).
4. **Settings** (spec §8.6) incl. data export/import and clear cache; threshold override panel (advanced).
5. `/privacy` page (fair play, what is stored, licenses, Stockfish GPL).
6. Global nav, footer, 404, error boundaries, SEO metadata, OG image (generated by us), favicon/app icon (our own mark).

Acceptance
- A first-time visitor can: land → enter username → pick a game → see the review, without reading docs.
- Analyze tab handles: valid PGN, invalid PGN (clear error), FEN, 5-game PGN, setup-from-scratch.
- Batch analysis of 10 games completes, is pausable, survives a page reload (queue state in IndexedDB).

Review gate: caveman review. Focus: input handling, queue state races, UX dead-ends, copy tone, a11y, SEO, bundle size (engine must not be in the initial JS bundle of marketing pages).

---

## Phase 6 — Stats dashboard

Tasks
1. `src/lib/stats/`: pure aggregations from cached `GameReview`s: accuracy trend (rolling mean), label distribution, phase weakness, opening table, blunder-by-time-bucket, best/worst games.
2. `/stats/[username]` per spec §8.5 with filters (time class, color, date range, rated, result), good empty states, "analyze more games" CTA.
3. Unit tests for every aggregation with synthetic reviews; e2e test with seeded IndexedDB.
4. Performance: 500 reviews aggregate in < 200 ms (memoized, off the main thread if needed).

Acceptance
- With ≥ 5 analyzed games the page shows meaningful charts; filters change results correctly; numbers reconcile with individual review pages (spot-check test).

Review gate: caveman review. Focus: aggregation math (weighted vs unweighted means), filter edge cases, empty datasets, chart a11y, timezone handling for date ranges.

---

## Phase 7 — Chrome extension

Tasks
1. Set up the extension build (WXT or Vite + crxjs) in `extension/`, importing shared code via alias. Scripts: `ext:dev`, `ext:build`, `ext:zip`. Manifest per spec §10.2.
2. **Verify real chess.com pages** with browser tools: URL patterns (live, daily, finished/archived game view), game-over DOM, move list DOM. Save sanitized HTML snapshots in `tests/fixtures/dom/` and notes in `docs/extension-notes.md`.
3. `detector.ts` (tiny, no engine): `selectors.ts` with fallback arrays; ≥ 2-signal game-over confirmation; SPA navigation handling; debounce; cleanup.
4. Game resolution (spec §10.4): archive match with backoff; DOM-scrape fallback to PGN; manual-paste fallback toast.
5. **E4**: open `/review/<gameId>?src=ext` in a new tab (app domain from build env + options override). Web app handles the `src=ext` landing (fetch + analyze + review) and handles "archive not ready yet" with retries.
6. **Fair-play enforcement tests** (spec §9.2): dynamic-import spy test; bundle inspection script (`scripts/check-ext-bundle.ts`) that fails CI if the content script's initial chunk contains engine/WASM references; manual verification steps documented in the README.
7. Options page (spec §10.6), toast UI, extension icons (own design).
8. **E5/E8 overlay** (S): shadow-DOM panel + offscreen document hosting the worker pool; shows accuracy, phase bars, tally, mini eval graph, open-full-review button. Feature flag on/off.
9. **E6 badges** (S, flagged): inject label glyphs into chess.com's move list, best-effort, auto-disable on unrecognized DOM, never touching the board or controls. If this proves too brittle after a reasonable attempt, ship it disabled-by-default and document why in `docs/decisions.md`.
10. Document install: "Load unpacked" steps, packaging zip, and a Chrome Web Store checklist (privacy policy text, permission justifications).

Acceptance
- On a live game: nothing visible, no engine chunk fetched (verify in Network panel via browser tools and by test).
- At game over: detected within ~2 s, game resolved, review tab opens with the right game.
- Works for: checkmate, resignation, timeout, draw, abandoned, and opening an already-finished game.

Review gate: caveman review. Focus: fair-play guarantees (P0 if violated), permissions minimality, selector fragility, memory leaks from observers, message validation, CSP, SPA navigation edge cases.

---

## Phase 8 — Hardening, performance, docs, release prep

Tasks
1. Full pass on: error states (offline, API down, 429, unknown user, invalid PGN, engine crash), empty states, loading states.
2. Performance: bundle analysis (engine and charts lazy-loaded), image/font optimization, Lighthouse ≥ 90 on landing, ≥ 95 a11y everywhere.
3. Security: CSP enforced (not report-only), headers audit, dependency audit (`pnpm audit`), license audit script (list all dependency licenses; flag GPL/AGPL/unknown).
4. Cross-browser smoke: latest Chrome (primary), Firefox and Safari for the web app (extension is Chrome only).
5. README final: architecture diagram (Mermaid), setup, scripts, deploy notes, extension install, fair-play, benchmarks, calibration summary, known limitations (DOM fragility, WASM speed vs native, labels not identical to chess.com/Lumi), contribution notes, license notices.
6. Cleanup `docs/BLOCKERS.md`, `docs/decisions.md`, `docs/reviews/BACKLOG.md`; ensure every phase review file is complete.
7. Final **whole-repo caveman review** (not just a diff): `docs/reviews/final.md`; fix all P0/P1.
8. Tag `v1.0.0`.

Acceptance: spec §14 criteria 1–10 all verified and ticked in `docs/acceptance.md` with evidence (command output, screenshot paths, test names).

---

## Order of work and parallelism

Strict order: 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8. Within a phase, independent tasks can be parallelized (e.g. Phase 4 components vs. charts). Never start a phase before the previous gate passed.

## Per-phase working loop (for the agent)

1. `git switch -c phase-N-<slug>` from up-to-date `main`.
2. Create tasks from the phase list; implement with tests first for pure logic.
3. Run `pnpm typecheck && pnpm lint && pnpm test && pnpm build` frequently.
4. Run the **caveman review gate**; fix; re-review.
5. Update docs and `docs/decisions.md`.
6. Merge to `main` with message `phase N: <title>`; push if `origin` exists.
7. Move on.

## Things the agent must NOT do

- No engine code reachable from any live-game context (spec §9.2).
- No scraping of authenticated chess.com endpoints, no cookies, no login automation.
- No chess.com/Lumi artwork, copy or sounds.
- No natural-language move commentary.
- No telemetry/analytics/third-party scripts.
- No changes to Vercel project settings; no manual deploys; no force-push.
- No silently skipping a review gate or leaving P0/P1 findings open.
