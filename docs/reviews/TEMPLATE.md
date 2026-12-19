# Phase N review — <title>

Reviewer: <subagent / context> · Diff: `git diff main...HEAD` · Date: YYYY-MM-DD

Severity: P0 broken/security/fair-play · P1 wrong behavior/missing required/flaky · P2 smell/perf · P3 nit.
Rule: all P0/P1 fixed before merge; P2 fixed or moved to `BACKLOG.md` with reason.

| ID  | Sev | file:line     | Caveman note                                | Status | Fix SHA |
| --- | --- | ------------- | ------------------------------------------- | ------ | ------- |
| N-1 | P1  | `src/x.ts:12` | bug. no clamp. cp 20000 → NaN. clamp ±1000. | open   |         |

## Re-review

<second pass result: zero P0/P1?>

## Gate

- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm build` green
- [ ] Phase acceptance met
- [ ] All P0/P1 `fixed` + SHA
- [ ] Docs updated
