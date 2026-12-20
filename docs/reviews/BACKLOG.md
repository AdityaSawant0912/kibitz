# Review backlog

Deferred P2/P3 findings, with reason.

| ID   | Sev | file:line                      | Note                                                                      | Reason deferred                                                                                                 |
| ---- | --- | ------------------------------ | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 1-15 | P3  | `src/lib/core/types.ts:142`    | GameSummary result codes typed `string`                                   | Codes are open-ended upstream; a union adds churn without catching bugs.                                        |
| 1-20 | P3  | `src/lib/core/pgn.ts`          | multi-game guard false positive on header-shaped line inside a comment    | Very rare; user gets a clear error and can split.                                                               |
| 2-13 | P2  | `next.config.ts`               | CSP allows `'unsafe-inline'` scripts                                      | Needs nonce middleware; scheduled with CSP enforcement in Phase 8.                                              |
| 2-27 | P3  | `src/lib/engine/pool.ts`       | idle check every 60 s → workers may live up to 120 s after hide           | Memory only (~20–40 MB/worker); a visibilitychange listener adds lifecycle code for little gain.                |
| 4-29 | P3  | `tests/e2e/review.spec.ts`     | no e2e for navigating to another game mid-analysis                        | Covered by the superseded flag in session.ts; e2e needs two mocked games. Revisit in Phase 8 hardening.         |
| 5-x  | P3  | `src/app/analyze/Analyzer.tsx` | Analyze tab: variations tree (spec S-priority) and under-promotion picker | Deferred; line is linear (new move truncates).                                                                  |
| 5-y  | P3  | `src/app/settings`             | Threshold override panel (advanced)                                       | Needs configurable classifier CONFIG plus cache keying by thresholds.                                           |
| 7-x  | P3  | `extension/`                   | In-page overlay (E5/E8) and move-list badges (E6)                         | Need an offscreen engine and DOM injection; out of v1 scope.                                                    |
| 8-x  | P3  | perf                           | Mobile Lighthouse performance 87–90 (simulated slow 4G)                   | Would need cutting framework JS on the landing (e.g. a static landing without client nav); not worth it for v1. |
