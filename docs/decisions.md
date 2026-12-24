# Decisions

One line each: decision — why.

- Only `main` deploys, two layers: `vercel.json` `git.deploymentEnabled` (`main: true`, `**: false`; one matching `true` is enough, so `main` wins) plus `ignoreCommand` that exits 0 (skip) when `VERCEL_GIT_COMMIT_REF` is set and not `main` — belt and braces in case one layer is ignored or misconfigured.
- License GPL-3.0 — Stockfish (bundled as WASM) is GPLv3; repo must stay public/compliant.
- Next.js 16.5.3 from `create-next-app` (App Router, Turbopack, `cacheComponents`, `partialPrefetching` kept as scaffolded) — latest stable at bootstrap.
- Node 24 (`.nvmrc`) and pnpm 11 (`packageManager`) — current LTS / installed toolchain.
- Production domain `https://kibitz.adityasawant.dev` — default for `NEXT_PUBLIC_APP_URL` (metadata base, extension default app domain; spec §15.8).
- `typecheck` runs `next typegen` first — global route types (`LayoutProps`) are generated, not committed.
- `AGENTS.md` committed — `next dev` re-creates it; committing keeps tree clean.
- Favicon reused from owner's portfolio — owner request; replaces Next default.
- chess.com API called **directly from the browser**, no proxy — CORS spike 2026-12-19: `api.chess.com/pub/*` returns `Access-Control-Allow-Origin: *` (curl's default UA gets 403 from Cloudflare; browsers and descriptive UAs get 200). Proxy route not built.
- chess.com PGN `Link` header now carries a game UUID; the numeric id comes only from the archive `url`. `parsePgn` takes an `id` override; pasted PGNs get `pgn-<hash>` ids.
- Own movetext tokenizer for PGN (chess.js applies moves) — chess.js `getComments()` keys comments by FEN, which loses `%clk` on repeated positions.
- Share/extension links to `/review/<id>` carry `?u=<username>&t=<endTime>` — the Published-Data API has no lookup by game id; we search that player's archive month.
- Aborted chess.com games (`aborted/aborted`) map to result `*`, termination `aborted`; listed greyed, not reviewable.
- Engine: `stockfish@19.0.2` lite single-threaded WASM, served from versioned `public/engine/<version>/` with immutable caching — no COOP/COEP needed; version in path makes `immutable` safe across bumps.
- Eval cache key includes `id name` plus npm version (`Stockfish 19 Lite WASM@19.0.2`) — the `id name` alone does not change between patch releases.
- Searches cut off by the watchdog are cached like any other, and count as degraded only below Standard depth (16) — never caching them meant a deep custom depth (e.g. 30) timed out on every open, so those games were re-analysed forever and never reached Stats. Only a run with an unsearched position (no lines) is not saved.
- Pool idle policy: workers are freed 60 s after the last run only while the page is hidden (spec §6.3); a visible idle page keeps them warm.
- Engine integration tests spawn stockfish.js as a child process — Emscripten's Node detection misfires inside Vitest worker threads/forks.
- Phase detection follows Lichess `Divider` exactly (no extra "not before ply 10" rule from spec §7.5) — the rule's back-rank/mixedness signals already prevent premature middlegames; adding a ply floor would diverge from the reference we cite.
- Per-phase accuracy uses whole-game volatility weights restricted to the phase's moves — Lichess recomputes windows per slice; global weights keep a phase's quiet/volatile character consistent with the full-game number.
- CSP is report-only and still allows `'unsafe-inline'` scripts (Next.js inline bootstrap); nonce-based enforcement is Phase 8.
- After a stop mid-iteration, PV2 may be one depth shallower than PV1; we keep the last info per multipv (spec §6.2 says "final depth"). Fine for the PV2-gap heuristics.
- Classifier tuning before first release (no reviews cached anywhere yet, so `CLASSIFIER_VERSION` stays 1). From golden fixtures + 30-game calibration:
  - **Great = only move that changes the likely result** (gap ≥ 0.20 EP _and_ PV2 falls into a worse outcome bucket: win/draw/loss at 0.70/0.30). A bare 0.15 gap fired on ~8 % of moves in won endgames; chess.com-style Great is rarer.
  - **Never Great**: recaptures/taking the piece that just moved there, and promotions — obvious moves.
  - **Sacrifice is relative**: the played line must lose ≥ 2 points including a piece _and_ the best alternative must not lose ≥ 2 too. Stops "brilliant" when a piece falls whatever you play (escaping a check fork) and for damage-control exchanges.
  - **Brilliant "not already winning"** is judged on PV2 (what you get without the sac), not on the sac's own eval — the Greek gift is +6.7 _because_ of the sacrifice.
  - **Engine's own move never loses EP**: if the played move equals PV1, EP after is clamped to ≥ EP best (depth/hash noise otherwise labelled the best move an inaccuracy).
  - Turning-point key moments need |ΔEP| ≥ 0.10.
- `keyMoments` lives in `review.ts` (one small function); a separate `keymoments.ts` added no value.
- Calibration is a Vitest file (`tests/engine/calibrate.test.ts`, `pnpm calibrate`) rather than `scripts/calibrate.ts`: it reuses the engine test harness (child-process Stockfish port) and TS path aliases without a second runner.
- Calibration player defaults to a public account (`hikaru`) because the owner's chess.com username is not recorded in the repo; `CAL_USER=<name> pnpm calibrate` re-runs it for anyone.
- Golden evals are depth 14 (not the Standard 16) to keep regeneration fast; labels are asserted on the frozen evals, so depth doesn't affect test determinism.
- Book is capped at `BOOK_MAX_PLY` (30) per spec §4.2: a game still in book at ply 30 shows no "left book" ply rather than a fake one.
- Brilliant and only-move Great need PV2, so MultiPV ≥ 2 is required. Settings (Phase 5) will clamp MultiPV to 2–3, and 2 is the default.
- Reviews cached by an older `public/data/openings.json` keep their book labels. Rebuilding the openings file means bumping `CLASSIFIER_VERSION`; this is noted in `scripts/build-openings.ts`.
- Review UI uses no chart or board library: a custom SVG board (needed for badges and arrows), and hand-written SVG eval graph, ring and time chart (small, themable through tokens, no extra dependency). `react-chessboard` and Recharts are not used.
- Base UI kit (plan Phase 4 task 2) is built only as the pages need it: the review page uses native buttons, tabs and inputs styled with tokens. Dialog, toast and the command palette come with Phase 5 screens that use them, so no components sit unused.
- Light-theme label colours are darker than the dark-theme ones so they pass WCAG AA (≥ 4.5:1) as text on white panels. axe runs in e2e for both themes.
- Piece movement isn't animated (pieces re-render per position). The eval bar, accuracy bars and label badge are animated, all through duration tokens that drop to 0 under `prefers-reduced-motion`.
- Viewport screenshots come from Playwright (`tests/e2e/review.spec.ts`), because the test browser (Brave) window can't be resized from automation. Manual checks run in Brave.
- Pool size and hash changes apply lazily via `EnginePool.configure()` at the next run; workers already spawned keep their hash until respawned. Avoids tearing down a pool another caller is about to use.
- Batch-queue UI state lives in `queue-store.ts` (zustand only); the header indicator dynamic-imports `queue.ts` (Dexie + analysis). Keeps Dexie out of every page's initial JS (privacy page 224 → 176 KB gz). Engine code is never in a marketing page's initial bundle.
- Analyze: always promotes to a queen on board input (under-promotion via PGN paste); variations (S) deferred to the backlog.
- Stats: means are unweighted per game (each game counts once, matching how chess.com reports averages); rates (blunders, misses, mistakes by phase/clock) use scored moves only (book and forced excluded). Date filters are local calendar days, inclusive.
- Stats header uses initials, not the chess.com avatar: avoids widening `img-src` to a third-party CDN and an extra request per visit (spec §8.5 allows the fallback).
- Label distribution is one bar per label (glyph + name), filtered by time class, instead of stacked bars by time class: 11 categorical colours can't be told apart in a stack.
- Extension v1 = detector + "open review" only (spec E4). No engine anywhere in the extension, so the fair-play guarantee is structural; the overlay/badges (E5/E6/E8, priority S) are in the backlog.
- Extension permissions are narrower than spec §10.2: `storage` + `https://www.chess.com/*`. No `api.chess.com` (the web app fetches the archive), no `offscreen`, no `tabs`.
- Extension builds with Vite library mode (one IIFE per entry) via `extension/build.ts`, not WXT/crxjs: no new framework for three small entry points.
- Player sides come from the page title ("Chess: White vs Black - id"), falling back to which clock is black; `.cc-user-username-white/black` are text-colour classes, not sides (found on the real page).
- When opened by the extension, the review page retries the public archive (2 s → 30 s, ~2 min, bypassing caches for the current and previous month), then falls back to the move list the extension put in the URL fragment.
- Extension app address is build-time only (`EXT_APP_URL`, validated), not an option: anything able to write synced storage could otherwise send reviews (PGN, username) to another site (phase 7 review).
- A review built from the extension's move-list fallback (archive never showed the game) is cached under `<id>~dom` and the game itself is not saved: the fragment can be crafted, so the real archive copy always wins later.
- CSP is enforced, static, with `'unsafe-inline'` scripts: nonces need fully dynamic rendering and are incompatible with PPR/`cacheComponents` (Next CSP guide). Other directives stay `'self'` plus the chess.com API/avatar hosts; added `X-Frame-Options`, COOP and HSTS.
- Lighthouse target read as desktop ≥ 90 (all pages 100) and a11y ≥ 95 everywhere (100). Mobile performance is 87–90 (simulated slow 4G over the framework bundle); recorded in docs/perf.md and the backlog rather than trimming React/Next.
- Cross-browser: Playwright Firefox and WebKit run the smoke, analyze (WASM engine) and error specs. WebKit exposed a real bug (text typed before hydration was wiped): the username field is now uncontrolled.
- Extension content script matches all of `https://www.chess.com/*` (was `/game/live/*` + `/game/daily/*`): chess.com moves from `/play/online` to the game URL by pushState, and Chrome injects content scripts only on page loads, so the detector never ran during a real game (owner report, 2026-12-20). It stays idle until the URL carries a game id. Accepted URL shapes: `/game/{live,daily}/<id>`, `/{live,daily}/game/<id>`, `/game/<id>`.

## 2026-12-20 · Site analytics (supersedes spec §12 "no analytics" for the web app)

The owner asked for usage analytics with their self-hosted Vantage collector, for personal use
only (never sold). `src/lib/analytics.ts` sends pageviews, Web Vitals, JS errors and a few action
events (`pgn.copy`, `fen.copy`, `engine.toggle`, `line.start`, `review.reanalyze`). Moves, evals
and reviews are never sent. It is off unless `NEXT_PUBLIC_VANTAGE_ENDPOINT` is set at build; that
origin is the only one added to the CSP. `/privacy` lists what is sent, including what the collector
adds (approximate location, browser) and the tracker's visitor/session ids; keep it in step. The URL
hash is stripped before sending, because the extension passes the move list there. The extension is unchanged
(still no analytics, enforced by `check-ext-bundle.ts`).

## 2026-12-23 · Review page: live engine always on

Owner request. The review page has no engine switch: a live engine searches the position on the
board, side lines included, and feeds both the three lines and the eval bar beside the board. The
bar keeps the game's own analysis while that is still the deeper one. The worker starts only once
a finished game is loaded. `/analyze` keeps its switch, off by default (spec §8.4).

## 2026-12-23 · Review page: one eval graph, above the tabs

Owner request (supersedes the spec §8.2 sketch). The full-width graph under the board and the small
copy in the Summary tab are replaced by one graph between the engine and the tabs, visible on every
tab. It keeps the clickable markers and phase names; the board gets the freed height.
