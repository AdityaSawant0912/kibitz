# Phase 2 review — Engine layer, pool, cache, benchmark

Reviewer: fresh subagent (caveman reviewer) · Diff: `git diff main...phase-2-engine` · Date: 2026-12-19

| ID   | Sev | file:line                         | Caveman note                                                                 | Status  | Fix SHA |
| ---- | --- | --------------------------------- | ---------------------------------------------------------------------------- | ------- | ------- |
| 2-1  | P1  | `src/lib/engine/pool.ts:74`       | warm() during run → ensure() reindex slots + idle timer kills searches.      | fixed   | (next)  |
| 2-2  | P1  | `src/lib/engine/pool.ts:101`      | ensure() outside try. createPort throw → running stuck true forever.         | fixed   | (next)  |
| 2-3  | P1  | `src/lib/engine/pool.ts:132`      | worker fail → Promise.all rejects, siblings zombie-drain queue.              | fixed   | (next)  |
| 2-4  | P1  | `src/lib/engine/uci.ts:143`       | crash during init → waiters never reject. warm/run hang.                     | fixed   | (next)  |
| 2-5  | P1  | `src/lib/engine/uci.ts:231`       | terminate() no reject pending search. run never settles.                     | fixed   | (next)  |
| 2-6  | P2  | `src/lib/analysis/evals.ts:24`    | degraded evals cached forever.                                               | fixed   | (next)  |
| 2-7  | P2  | `src/lib/engine/analyzeGame.ts:82`| isOnlyMove not on PositionEval.                                              | no change: derived from `legalMoveCount` in `review.ts` | — |
| 2-8  | P2  | `src/lib/engine/analyzeGame.ts:103`| missing positions silently fabricated as empty evals.                       | fixed   | (next)  |
| 2-9  | P2  | `src/lib/engine/pool.ts:117`      | abort during spawn/newGame not observed.                                     | fixed   | (next)  |
| 2-10 | P2  | `src/lib/engine/pool.ts:155`      | idle terminate ignores visibility (spec says on page hide).                  | fixed   | (next)  |
| 2-11 | P2  | `src/lib/engine/uci.ts:185`       | comment claims PV1-depth filter; code keeps last per multipv.                | fixed (comment; PV2 one depth shallower is acceptable) | (next) |
| 2-12 | P2  | `src/lib/engine/uci.ts:192`       | pre-aborted signal ignored; hung worker after stop waits forever.            | fixed   | (next)  |
| 2-13 | P2  | `next.config.ts:7`                | `'unsafe-inline'` scripts in CSP.                                            | backlog → Phase 8 | — |
| 2-14 | P2  | `next.config.ts:35`               | immutable on unversioned engine path.                                        | fixed   | (next)  |
| 2-15 | P2  | `tests/unit/fakeEngine.ts:51`     | no init crash / terminate mid-search / createPort throw tests.               | fixed   | (next)  |
| 2-16 | P2  | `docs/perf.md:3`                  | perf numbers missing.                                                        | fixed   | (next)  |
| 2-17 | P3  | `src/app/dev/bench/Bench.tsx:107` | NPS run not cancellable.                                                     | fixed   | (next)  |
| 2-18 | P3  | `src/lib/engine/index.ts:7`       | ENGINE_PACKAGE_VERSION unused.                                               | fixed (in cache key + path) | (next) |
| 2-19 | P3  | `src/lib/engine/pool.ts:33`       | pool cap 6 vs spec clamp 8.                                                  | fixed (spec value, memory in perf.md) | (next) |
| 2-20 | P3  | `src/lib/engine/uci.ts:149`       | `Threads 1` not sent.                                                        | fixed   | (next)  |
