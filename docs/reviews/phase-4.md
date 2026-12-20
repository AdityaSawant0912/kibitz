# Phase 4 review — Design system and review UI

Reviewer: fresh subagent (caveman reviewer) · Diff: `git diff main...phase-4-review-ui` · Date: 2026-12-20

| ID   | Sev | file:line                                   | Caveman note                                                         | Status                                                                     | Fix SHA |
| ---- | --- | ------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------- |
| 4-1  | P1  | `src/lib/analysis/session.ts:99`            | no abort check after awaits → old run writes into new game.          | fixed (run-scoped `update`, abort checks after every await)                | d9b195a |
| 4-2  | P1  | `src/app/review/[gameId]/ReviewView.tsx:48` | review page ignores user settings → cache misses vs queue.           | fixed (`engineSettings(useSettings())`)                                    | d9b195a |
| 4-3  | P1  | `src/styles/tokens.css:15`                  | `--fg-faint` < 4.5:1 for small text, both themes.                    | fixed (#838ea6 / #5f6979)                                                  | d9b195a |
| 4-4  | P1  | `src/components/review/EvalGraph.tsx:95`    | phase labels 3.3:1.                                                  | fixed (fg-dim)                                                             | d9b195a |
| 4-5  | P2  | `src/lib/analysis/session.ts:136`           | late onProgress/flush from aborted run.                              | fixed                                                                      | d9b195a |
| 4-6  | P2  | `src/lib/analysis/session.ts:162`           | superseded run sets "cancelled" on new run.                          | fixed (superseded flag)                                                    | d9b195a |
| 4-7  | P2  | `src/lib/analysis/session.ts:117`           | cached review without evals → empty bar/arrows.                      | fixed (needs matching evals row, else re-classify)                         | d9b195a |
| 4-8  | P2  | `ReviewView.tsx:87`                         | autoplay stays armed at end.                                         | fixed                                                                      | d9b195a |
| 4-9  | P2  | `ReviewView.tsx:299`                        | play button label + aria-pressed double state.                       | fixed (constant label)                                                     | d9b195a |
| 4-10 | P2  | `ReviewView.tsx:387`                        | aria-controls → missing panels; no Home/End.                         | fixed (all panels rendered, hidden)                                        | d9b195a |
| 4-11 | P2  | `ReviewView.tsx:233`                        | nested live regions, ticking counter.                                | fixed (one status line, counter aria-hidden)                               | d9b195a |
| 4-12 | P2  | `ReviewView.tsx:126`                        | focus lost when control unmounts.                                    | fixed (focus h1) + e2e                                                     | d9b195a |
| 4-13 | P2  | `KeyMoments.tsx:37`                         | label name not exposed to AT.                                        | fixed                                                                      | d9b195a |
| 4-14 | P2  | `TimeChart.tsx:43`                          | blunder bars colour-only.                                            | fixed (glyph markers)                                                      | d9b195a |
| 4-15 | P2  | `TimeChart.tsx:19`                          | role=img with mouse-only buttons.                                    | fixed (chart aria-hidden + "Longest thinks" list)                          | d9b195a |
| 4-16 | P2  | `globals.css:9`                             | `fg-faint` / `line-strong` utilities not mapped.                     | fixed                                                                      | d9b195a |
| 4-17 | P2  | `Board.tsx:106`                             | coordinate ink ≈2.75:1.                                              | fixed (dark ink, ≥4.6:1 all themes)                                        | d9b195a |
| 4-18 | P3  | `MoveList.tsx:36`                           | 300 tab stops.                                                       | fixed (roving tabindex, focus follows)                                     | d9b195a |
| 4-19 | P3  | `TimeChart.tsx:36`                          | "1:05s".                                                             | fixed                                                                      | d9b195a |
| 4-20 | P3  | `tests/e2e/review.spec.ts:32`               | missing cancel/resume, error, Space-at-end, mid-analysis navigation. | fixed except navigation race (covered by superseded flag; unit-level only) | d9b195a |

Totals: 0 P0, 4 P1 (3 reported + 1 counted P1 in text), 13 P2, 3 P3.

## Re-review (pass 2)

Prior findings confirmed fixed, except three that were only partly fixed and are now done. New: 0 P0, 1 P1, 4 P2, 4 P3.

| ID   | Sev | Note                                                                        | Status                                                                                |
| ---- | --- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 4-21 | P1  | persisted settings skip `sanitize`; unknown preset crashes `engineSettings` | fixed (persist `merge` sanitizes; preset/theme/board validated; fallback) + unit test |
| 4-22 | P2  | play button / End during play leave autoplay armed at end                   | fixed (`go` disarms at end; button guarded) + e2e                                     |
| 4-23 | P2  | Resume/Try again focus target missing in loading skeleton                   | fixed (focusable sr-only h1 in skeleton)                                              |
| 4-24 | P2  | user cancel during silent abort-guards leaves status stuck                  | fixed (`throwIfAborted` → catch decides cancelled vs superseded)                      |
| 4-25 | P2  | pool rebuild between warm→run orphans workers                               | fixed (`configure()` replaces terminate/rebuild; applied at next `ensure`)            |
| 4-26 | P3  | roving tabindex without arrow keys                                          | fixed (↑/↓ in list)                                                                   |
| 4-27 | P3  | "1:60" rounding                                                             | fixed                                                                                 |
| 4-28 | P3  | queue ignores hash setting                                                  | fixed                                                                                 |
| 4-29 | P3  | e2e lacks mid-analysis navigation                                           | backlog                                                                               |
