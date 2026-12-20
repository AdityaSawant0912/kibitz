# Phase 6 review — Stats dashboard

Reviewer: fresh subagent (caveman reviewer) · Diff: `git diff main...phase-6-stats` · Date: 2026-12-19

Verdict: `ok.` (0 P0, 0 P1). 5 P2, 10 P3 — all fixed.

| ID   | Sev | Where          | Finding                                       | Fix                                                                             |
| ---- | --- | -------------- | --------------------------------------------- | ------------------------------------------------------------------------------- |
| 6-1  | P2  | stats/index.ts | reviews at different engine settings mixed    | per game, the dataset's most common `settingsHash` wins, then newest; unit test |
| 6-2  | P2  | StatsView load | whole review cache loaded for one user        | games filtered by player first, then reviews by `gameId`                        |
| 6-3  | P2  | StatsView load | DB error → skeleton forever                   | catch → empty state                                                             |
| 6-4  | P2  | TrendChart     | click-to-open pointer-only                    | trend table view has "Open review" links; e2e                                   |
| 6-5  | P2  | TrendChart     | tap opened nothing (no pointermove)           | index computed from the click event                                             |
| 6-6  | P3  | stats/index.ts | undated games shown as 1970                   | "date unknown"                                                                  |
| 6-7  | P3  | filters        | "Rated only" silently drops imports           | note with the hidden count                                                      |
| 6-8  | P3  | StatsView      | stale after batch analysis elsewhere          | reload on tab visible                                                           |
| 6-9  | P3  | openings       | silent top-15 truncation                      | "Top 15 of N" note                                                              |
| 6-10 | P3  | summary card   | "over N games" counted games without accuracy | counts contributing games                                                       |
| 6-11 | P3  | BarList        | values hidden from AT                         | only the bars are decorative; values + sample sizes readable                    |
| 6-12 | P3  | TrendChart     | stale hover index after filter change         | bounds-checked                                                                  |
| 6-13 | P3  | tests          | load-path perf untested                       | load is two indexed queries now; aggregate perf test kept                       |
| 6-14 | P3  | tests          | missing edge cases                            | settings-hash, single game, all-undefined accuracy                              |
| 6-15 | P3  | e2e            | keyboard path untested                        | table link asserted                                                             |
