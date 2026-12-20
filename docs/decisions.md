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
