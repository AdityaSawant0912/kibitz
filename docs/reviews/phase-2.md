# Phase 2 review — Engine layer, pool, cache, benchmark

Reviewer: fresh subagent (caveman reviewer) · Diff: `git diff main...phase-2-engine` · Date: 2026-12-19

| ID   | Sev | file:line                           | Caveman note                                                            | Status                                                  | Fix SHA |
| ---- | --- | ----------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------- | ------- |
| 2-1  | P1  | `src/lib/engine/pool.ts:74`         | warm() during run → ensure() reindex slots + idle timer kills searches. | fixed                                                   | (next)  |
| 2-2  | P1  | `src/lib/engine/pool.ts:101`        | ensure() outside try. createPort throw → running stuck true forever.    | fixed                                                   | (next)  |
| 2-3  | P1  | `src/lib/engine/pool.ts:132`        | worker fail → Promise.all rejects, siblings zombie-drain queue.         | fixed                                                   | (next)  |
| 2-4  | P1  | `src/lib/engine/uci.ts:143`         | crash during init → waiters never reject. warm/run hang.                | fixed                                                   | (next)  |
| 2-5  | P1  | `src/lib/engine/uci.ts:231`         | terminate() no reject pending search. run never settles.                | fixed                                                   | (next)  |
| 2-6  | P2  | `src/lib/analysis/evals.ts:24`      | degraded evals cached forever.                                          | fixed                                                   | (next)  |
| 2-7  | P2  | `src/lib/engine/analyzeGame.ts:82`  | isOnlyMove not on PositionEval.                                         | no change: derived from `legalMoveCount` in `review.ts` | —       |
| 2-8  | P2  | `src/lib/engine/analyzeGame.ts:103` | missing positions silently fabricated as empty evals.                   | fixed                                                   | (next)  |
| 2-9  | P2  | `src/lib/engine/pool.ts:117`        | abort during spawn/newGame not observed.                                | fixed                                                   | (next)  |
| 2-10 | P2  | `src/lib/engine/pool.ts:155`        | idle terminate ignores visibility (spec says on page hide).             | fixed                                                   | (next)  |
| 2-11 | P2  | `src/lib/engine/uci.ts:185`         | comment claims PV1-depth filter; code keeps last per multipv.           | fixed (comment; PV2 one depth shallower is acceptable)  | (next)  |
| 2-12 | P2  | `src/lib/engine/uci.ts:192`         | pre-aborted signal ignored; hung worker after stop waits forever.       | fixed                                                   | (next)  |
| 2-13 | P2  | `next.config.ts:7`                  | `'unsafe-inline'` scripts in CSP.                                       | backlog → Phase 8                                       | —       |
| 2-14 | P2  | `next.config.ts:35`                 | immutable on unversioned engine path.                                   | fixed                                                   | (next)  |
| 2-15 | P2  | `tests/unit/fakeEngine.ts:51`       | no init crash / terminate mid-search / createPort throw tests.          | fixed                                                   | (next)  |
| 2-16 | P2  | `docs/perf.md:3`                    | perf numbers missing.                                                   | fixed                                                   | (next)  |
| 2-17 | P3  | `src/app/dev/bench/Bench.tsx:107`   | NPS run not cancellable.                                                | fixed                                                   | (next)  |
| 2-18 | P3  | `src/lib/engine/index.ts:7`         | ENGINE_PACKAGE_VERSION unused.                                          | fixed (in cache key + path)                             | (next)  |
| 2-19 | P3  | `src/lib/engine/pool.ts:33`         | pool cap 6 vs spec clamp 8.                                             | fixed (spec value, memory in perf.md)                   | (next)  |
| 2-20 | P3  | `src/lib/engine/uci.ts:149`         | `Threads 1` not sent.                                                   | fixed                                                   | (next)  |

## Re-review (pass 2, same reviewer)

Prior P1s 2-1…2-5 and P2s confirmed fixed. New: 0 P0, 1 P1, 3 P2, 4 P3.

| ID   | Sev | file:line                          | Caveman note                                                             | Status                                                    | Fix SHA |
| ---- | --- | ---------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------- | ------- |
| 2-21 | P1  | `src/lib/engine/uci.ts:139`        | fail() no port.terminate(). hung worker orphaned, CPU burn.              | fixed                                                     | (next2) |
| 2-22 | P2  | `src/lib/engine/pool.ts:173`       | respawn after search crash outside retry loop; 2nd init crash fails run. | fixed                                                     | (next2) |
| 2-23 | P2  | `docs/perf.md:30`                  | Deep row placeholders.                                                   | fixed                                                     | (next2) |
| 2-24 | P2  | `src/lib/engine/analyzeGame.ts:32` | 15 s watchdog not wired by default.                                      | fixed                                                     | (next2) |
| 2-25 | P3  | `src/lib/engine/pool.ts:76`        | warm() no respawn of init-crashed slot.                                  | no change: next warm()/run() ensure() replaces dead slots | —       |
| 2-26 | P3  | `src/lib/engine/pool.ts:~200`      | idle logic keyed on test-only idleMs.                                    | fixed (`isHidden` injectable)                             | (next2) |
| 2-27 | P3  | `src/lib/engine/pool.ts:~200`      | hidden right after check → up to 120 s.                                  | backlog                                                   | —       |
| 2-28 | P3  | `src/lib/engine/pool.ts:~180`      | failure waits for hung sibling searches.                                 | fixed (internal abort)                                    | (next2) |
| 2-29 | P3  | `src/lib/engine/pool.ts:~97`       | terminate() mid-run → respawn writes into emptied slots.                 | fixed (generation guard)                                  | (next2) |

2-11 note: spec §6.2 "last info per multipv at final depth" — implementation keeps last info per multipv; after a stop PV2 may be one depth shallower. Recorded in decisions.

## Gate

- [x] typecheck / lint / test / build green; engine integration suite green
- [x] 40-move game within §6.5 target (17.5 s @ 4 workers, 9.7 s @ 8) — `docs/perf.md`
- [x] Cancel stops within 1 s; no leaked workers (unit + integration tests)
- [x] Re-open reads cache with zero engine calls (`tests/unit/engine.test.ts` "evals cache")
- [x] All P0/P1 fixed
