# Phase 0 review — Bootstrap

Reviewer: fresh subagent (caveman reviewer) · Diff: initial commit `b8b6cab` · Date: 2026-12-19

| ID  | Sev | file:line                    | Caveman note                                                                                   | Status          | Fix SHA |
| --- | --- | ---------------------------- | ---------------------------------------------------------------------------------------------- | --------------- | ------- |
| 0-1 | P2  | `src/app/layout.tsx:11`      | `??` no catch blank env. `NEXT_PUBLIC_APP_URL=` → `new URL("")` throw. use `\|\|`.             | fixed           | (this)  |
| 0-2 | P2  | `src/app/globals.css:12`     | `--font-mono: var(--font-mono)` self-cycle in `:root`. rename next/font vars `*-src`.          | fixed           | (this)  |
| 0-3 | P2  | `playwright.config.ts:3`     | no `forbidOnly`. stray `test.only` pass CI. add.                                               | fixed           | (this)  |
| 0-4 | P3  | `.github/workflows/ci.yml:8` | no `permissions`. token default scope. `contents: read`.                                       | fixed           | (this)  |
| 0-5 | P3  | `.github/workflows/ci.yml:4` | push `**` + pull_request = double run on PR branches.                                          | wontfix         | —       |
| 0-6 | P3  | `package.json:27`            | `@types/node ^20` vs Node 24. bump.                                                            | fixed (phase 1) | phase-1 |
| 0-7 | P3  | `vercel.json:4`              | glob precedence not verifiable offline. `ignoreCommand` real guard. README verify step covers. | no change       | —       |
| 0-8 | P3  | `docs/decisions.md:12`       | local path in public doc. drop.                                                                | fixed           | (this)  |
| 0-9 | P3  | `.gitignore:48`              | no `Thumbs.db`. add.                                                                           | fixed           | (this)  |

0-5: intended (plan: CI on all branches + PRs). Cost is duplicate minutes only.

## Re-review

Fixes are one-line config edits, verified by `pnpm typecheck && pnpm lint && pnpm test && pnpm build` green. Zero P0/P1 open.

## Gate

- [x] typecheck / lint / test / build green
- [x] Phase acceptance met
- [x] No P0/P1
- [x] Docs updated
