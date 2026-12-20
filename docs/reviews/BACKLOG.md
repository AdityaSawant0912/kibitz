# Review backlog

Deferred P2/P3 findings, with reason.

| ID   | Sev | file:line                   | Note                                                                   | Reason deferred                                                          |
| ---- | --- | --------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 1-15 | P3  | `src/lib/core/types.ts:142` | GameSummary result codes typed `string`                                | Codes are open-ended upstream; a union adds churn without catching bugs. |
| 1-20 | P3  | `src/lib/core/pgn.ts`       | multi-game guard false positive on header-shaped line inside a comment | Very rare; user gets a clear error and can split.                        |
| 2-13 | P2 | `next.config.ts` | CSP allows `'unsafe-inline'` scripts | Needs nonce middleware; scheduled with CSP enforcement in Phase 8. |
