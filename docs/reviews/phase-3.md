# Phase 3 review — Classification, accuracy, phases, book

Reviewer: fresh subagent (caveman reviewer) · Diff: `git diff main...phase-3-classify` · Date: 2026-12-19

| ID  | Sev | file:line                       | Caveman note                                                          | Status                           | Fix SHA |
| --- | --- | ------------------------------- | --------------------------------------------------------------------- | -------------------------------- | ------- |
| 3-1 | P1  | `src/lib/analysis/review.ts:31` | review cached with null openings index → book labels missing forever. | fixed (not cached without index) | 999c4b1 |
| 3-2 | P1  | `src/lib/analysis/review.ts:10` | non-OK openings response cached as null for session.                  | fixed (throws → reset, retry)    | 999c4b1 |
| 3-3 | P2  | `src/lib/core/review.ts:196`    | 0 scored moves → accuracy 100, rating from it.                        | fixed (undefined)                | 999c4b1 |
| 3-4 | P2  | `src/lib/core/review.ts:200`    | ACPL 0 when nothing scored.                                           | fixed (undefined)                | 999c4b1 |
| 3-5 | P2  | `src/lib/core/review.ts:202`    | rating gate counts excluded moves.                                    | fixed (kept moves)               | 999c4b1 |
| 3-6 | P2  | `src/lib/core/sacrifice.ts:66`  | no PV2 → any material-losing best move is a sacrifice.                | fixed (no alternative → no sac)  | 999c4b1 |
| 3-7 | P2  | `src/lib/core/book.ts:25`       | book cap sets leftBookAtPly though game never left book.              | fixed                            | 999c4b1 |
| 3-8 | P3  | `src/lib/core/review.ts:236`    | first moves get fake 0 s time spent.                                  | fixed (undefined)                | 999c4b1 |
| 3-9 | P3  | `src/lib/core/review.ts:200`    | ACPL ignores engine-best noise clamp used by accuracy.                | fixed (same clamp)               | 999c4b1 |

Totals: 0 P0, 2 P1, 4 P2, 2 P3 — all fixed, tests added for 3-1, 3-2, 3-3/4/5, 3-6, 3-7.

## Gate

- [x] Golden fixtures: 13 games, labels/opening/phases asserted (`tests/unit/golden.test.ts`), reasoning in `tests/fixtures/README.md`
- [x] Calibration report committed (`docs/calibration.md`, 30 games, MAE 4.8)
- [x] Core coverage ≥ 90 % lines (97 %), 100 % functions; `pnpm test:coverage` enforces it
- [x] typecheck / lint / format / test / build green

## Re-review (pass 2)

All 9 confirmed fixed. New: 0 P0, 0 P1, 0 P2, 4 P3: calibration rows with no accuracy (fixed: skipped), book cap drops the exit ply (by design, in decisions), MultiPV 1 disables Brilliant/Great (in decisions, clamped in Phase 5 settings), openings identity missing from the cache key (in decisions: bump the classifier version on rebuild). Verdict `ok.`
