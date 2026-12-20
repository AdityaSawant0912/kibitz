# Phase 5 review — Landing, games, Analyze tab, settings

Reviewer: fresh subagent (caveman reviewer) · Diff: `git diff main...phase-5-app` · Date: 2026-12-20

Totals: 0 P0, 3 P1, 20 P2, 11 P3. Status: all fixed except where noted.

| ID   | Sev | Where                    | Finding                                                             | Status                                                                             |
| ---- | --- | ------------------------ | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 5-1  | P1  | Analyzer / SquareOverlay | drag used click selection, not drag origin                          | fixed: container reads pointer coords on down/up (`onDrag(from,to)`) + e2e         |
| 5-2  | P1  | SquareOverlay            | touch drag never dispatched (implicit capture)                      | fixed: coordinates, not `e.target`; `touch-none`                                   |
| 5-3  | P1  | queue.ts                 | resume during unwinding abort left rows pending                     | fixed: drain re-checks pending rows after it exits + e2e (pause → reload → resume) |
| 5-4  | P2  | Analyzer                 | engine searched invalid setup FENs                                  | fixed: engine gets `null` while editing                                            |
| 5-5  | P2  | Analyzer                 | Run full review overwrote stored chess.com game                     | fixed: edited line stored under its own content id                                 |
| 5-6  | P2  | Analyzer                 | setup Done silently cleared moves                                   | fixed: button says "Done (clears N moves)"                                         |
| 5-7  | P2  | GamesList                | auto-paging with filters matching nothing fetched the whole archive | fixed: auto-load only while something is shown                                     |
| 5-8  | P2  | GamesList                | failed games: no reason, no retry                                   | fixed: reason in title, Retry button, error rows re-queueable                      |
| 5-9  | P2  | page.tsx                 | accuracy claim overstated                                           | fixed: MAE 4.8, +3 bias, 60% within 5                                              |
| 5-10 | P2  | page.tsx                 | speed figure unsourced                                              | fixed: cites docs/perf.md numbers                                                  |
| 5-11 | P2  | page.tsx                 | hard-coded app name                                                 | fixed (APP_NAME)                                                                   |
| 5-12 | P2  | privacy                  | "engine only on post-game pages" vs batch queue                     | fixed: copy names the batch case; queue only restores when a queue exists          |
| 5-13 | P2  | EnginePanel              | worker leaked when init fails                                       | fixed                                                                              |
| 5-14 | P2  | EnginePanel              | search errors swallowed                                             | fixed: non-abort errors shown                                                      |
| 5-15 | P2  | EnginePanel              | switch name flips Start/Stop                                        | fixed: labelled by heading, On/Off visual only                                     |
| 5-16 | P2  | DemoBoard                | pause button name vs pressed state                                  | fixed: constant name                                                               |
| 5-17 | P2  | SettingsForm             | hard-coded app name                                                 | fixed                                                                              |
| 5-18 | P2  | SettingsForm             | import unvalidated, no cap, no preview                              | fixed: `validateExport` + 100 MB cap + count preview, unit + e2e                   |
| 5-19 | P2  | SettingsForm             | clear-all bypassed `clearQueue`                                     | fixed                                                                              |
| 5-20 | P2  | SettingsForm             | focus lost when confirm arms                                        | fixed (Cancel autofocus)                                                           |
| 5-21 | P2  | queue.ts                 | dedupe outside transaction                                          | fixed (inside rw tx)                                                               |
| 5-22 | P2  | queue.ts                 | no outer catch in drain                                             | fixed: error surfaced in indicator, queue paused                                   |
| 5-23 | P2  | queue.ts                 | pause in pre-run window ignored                                     | fixed: controller created before awaits                                            |
| 5-24 | P3  | Analyzer                 | bare SAN routed to FEN                                              | fixed + e2e                                                                        |
| 5-25 | P3  | Analyzer                 | 200-game truncation silent                                          | fixed: true count + note                                                           |
| 5-26 | P3  | Analyzer                 | upload size / read errors                                           | fixed: 5 MB cap, caught                                                            |
| 5-27 | P3  | GamesList                | stale reviewed lookup, no catch                                     | fixed                                                                              |
| 5-28 | P3  | page.tsx                 | no page metadata                                                    | fixed                                                                              |
| 5-29 | P3  | page.tsx                 | "no limit"                                                          | removed                                                                            |
| 5-30 | P3  | EnginePanel              | hash hard-coded                                                     | fixed: settings (capped 64 MB)                                                     |
| 5-31 | P3  | QueueIndicator           | Dexie loaded on every page                                          | fixed: localStorage flag gates restore                                             |
| 5-32 | P3  | QueueIndicator           | Pause/Resume name lacks context                                     | fixed                                                                              |
| 5-33 | P3  | SettingsForm             | "consider clearing old reviews"                                     | reworded                                                                           |
| 5-34 | P3  | SettingsForm             | same file can't be re-imported                                      | fixed                                                                              |

## Re-review (pass 2) — `ok.`

All 34 confirmed fixed. New: 0 P0, 0 P1, 4 P2, 3 P3, all fixed:

| ID   | Sev | Finding                                          | Fix                                                                 |
| ---- | --- | ------------------------------------------------ | ------------------------------------------------------------------- |
| 5-35 | P2  | speed copy named the wrong hardware              | names the 16-core test machine, worker counts, 1.5–2× laptop caveat |
| 5-36 | P2  | `clearQueue` didn't wait for the aborted drain   | drain is a shared promise; `clearQueue` awaits it                   |
| 5-37 | P2  | import validation was top-level only             | plies, moves, summary sides validated + unit cases                  |
| 5-38 | P2  | narrow filters could still auto-page the archive | max 2 auto loads per filter change while filtered                   |
| 5-39 | P3  | restart check could reject unhandled             | wrapped                                                             |
| 5-40 | P3  | keyboard activation after a drag swallowed       | flag cleared on keydown                                             |
| 5-41 | P3  | stale paused flag survived an empty queue        | cleared when no rows remain                                         |
