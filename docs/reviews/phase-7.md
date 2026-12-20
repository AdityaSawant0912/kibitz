# Phase 7 review — Chrome extension

Reviewer: fresh subagent (caveman reviewer) · Diff: `git diff main...phase-7-extension` · Date: 2026-12-19

First pass: not ok (0 P0, **1 P1**, 7 P2, 11 P3). All fixed; re-review below.

| ID   | Sev | Where            | Finding                                                              | Fix                                                                                     |
| ---- | --- | ---------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 7-1  | P1  | detector.ts      | static clock text (daily "3 days") counted as "clocks idle" mid-game | idle only for running-time text seen ticking, then stopped 3 s; daily-game test         |
| 7-2  | P2  | session.ts       | a 429/offline try during the wait aborted the load                   | failed try = miss, keep waiting, then fallback; ≤ 3 requests a try; e2e (offline)       |
| 7-3  | P2  | session.ts       | crafted `#pgn=` stored as the real game forever                      | fallback never saved; its review cached under `<id>~dom`                                |
| 7-4  | P2  | prefs.ts         | synced `appUrl` could redirect reviews to any https site             | app address build-time only (`EXT_APP_URL`), option removed                             |
| 7-5  | P2  | check-ext-bundle | denylist missed network calls, blobs, new permissions                | exact file set, manifest allowlists, no fetch/XHR/WebSocket/eval/blobs in content.js    |
| 7-6  | P2  | selectors.ts     | substring/unscoped fallbacks for game-over signals                   | removed; modal must also be visible (`checkVisibility`)                                 |
| 7-7  | P2  | after-game.ts    | unknown side guessed "top is black"                                  | returns null, no guess; test                                                            |
| 7-8  | P2  | tests            | no daily-game / no-network test                                      | daily + stray signal → nothing; fetch and XHR spies never called                        |
| 7-9  | P3  | after-game.ts    | board-side names unvalidated in PGN header                           | same name regex as the title path                                                       |
| 7-10 | P3  | review.spec      | fallback path untested, month hard-coded                             | fallback e2e; month from the fixture                                                    |
| 7-11 | P3  | session.ts       | `sleep` ignored an already-aborted signal                            | rejects at once                                                                         |
| 7-12 | P3  | content/index.ts | `sendMessage` rejection unhandled                                    | caught                                                                                  |
| 7-13 | P3  | background.ts    | open-tab failure silent                                              | caught and logged                                                                       |
| 7-14 | P3  | check-ext-bundle | file set not asserted                                                | exact set                                                                               |
| 7-15 | P3  | zip-ext.ts       | zero DOS dates                                                       | 1980-01-01                                                                              |
| 7-16 | P3  | build.ts         | `EXT_APP_URL` unvalidated                                            | must be a bare https (or localhost) origin; build fails otherwise                       |
| 7-17 | P3  | detector.ts      | cleanup discarded, whole-document scans                              | kept by design (page lifetime, SPA nav); scans are a few `querySelector`s on a 1 s tick |
| 7-18 | P3  | ReviewView.tsx   | oversize fragment silently truncated                                 | ignored instead                                                                         |
| 7-19 | P3  | dates            | "2026-12-20" (UTC) vs local 2026-12-19                               | local date everywhere                                                                   |

Checks after fixes: typecheck, lint, unit 180/180, e2e 27/27, `pnpm ext:check` clean, format clean.
Negative checks: planted `fetch(` in content.js and an extra `scripting` permission both fail the
bundle check; `EXT_APP_URL=https://evil.example/path` fails the build.

## Re-review

(pending)
