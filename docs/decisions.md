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
- Degraded (watchdog) evals are displayed but never cached — so the next open re-analyses instead of freezing a shallow eval.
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
