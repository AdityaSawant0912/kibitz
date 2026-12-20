# Final whole-repo review (Phase 8)

Reviewer: fresh subagent (caveman reviewer), whole tree on `phase-8-release` (not a diff) · Date: 2026-12-19

First pass: not ok (0 P0, **3 P1**, 5 P2, 3 P3). All fixed; re-review below.

| ID   | Sev | Where                    | Finding                                                                                    | Fix                                                                                                    |
| ---- | --- | ------------------------ | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| F-1  | P1  | extension content script | daily games sent the bare id; the app keys daily games `daily-<id>`, so they never matched | content script sends `daily-<id>`, message validation accepts it; tests (units + fair-play daily case) |
| F-2  | P1  | engine/pool.ts           | `run()` threw "Pool busy": a review during a batch errored, or the batch row failed        | runs are serialized FIFO (abortable while waiting); unit test for contention + abort while queued      |
| F-3  | P1  | .github/workflows/ci.yml | e2e job installed only Chromium but Playwright now has Firefox/WebKit projects             | installs `chromium firefox webkit`                                                                     |
| F-4  | P2  | docs/acceptance.md       | cited `docs/reviews/final.md` (missing), empty final gate                                  | this file; gate filled at tagging                                                                      |
| F-5  | P2  | settings.ts              | pool up to 16 workers × 256 MB hash                                                        | ≤ 8 workers × ≤ 64 MB (settings + form limits); unit test                                              |
| F-6  | P2  | db archive cache         | expired rows never deleted                                                                 | expired rows pruned on each write                                                                      |
| F-7  | P2  | core/pgn.ts, ReviewView  | any `[Link]` URL rendered as "chess.com ↗"                                                 | kept only if it is a chess.com game URL, and checked again at render (covers imports); unit test       |
| F-8  | P2  | tests                    | no tests for pool contention / daily id mapping                                            | added (F-1, F-2)                                                                                       |
| F-9  | P3  | extension name           | "Kibitz for chess.com" hard-coded in options page, manifest, content script                | injected at build from `src/lib/core/app.ts`                                                           |
| F-10 | P3  | .env.example             | `CHESSCOM_CONTACT` for a proxy that never existed (API allows CORS)                        | removed; README notes why                                                                              |
| F-11 | P3  | core/book.ts             | custom start position reported "left book at move 1"                                       | no book, no marker for non-standard starts; unit test                                                  |

## Re-review

Same reviewer, `git diff 8abc54b..a84d2a4`: all 11 fixes verified, verdict **`ok.`** (0 P0, 0 P1).
Residuals, both fixed:

| ID   | Sev | Finding                                                       | Fix                                                                        |
| ---- | --- | ------------------------------------------------------------- | -------------------------------------------------------------------------- |
| F-12 | P2  | new engine limits skipped already-saved settings on rehydrate | persist `merge` runs `sanitize` on stored values (`mergeStored`); test     |
| F-13 | P3  | bundle check didn't catch an unreplaced name placeholder      | `%APP_NAME%` / `%EXTENSION_NAME%` in dist manifest/options fails the check |
