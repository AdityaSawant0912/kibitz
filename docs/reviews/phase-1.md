# Phase 1 review — Core domain and chess.com data

Reviewer: fresh subagent (caveman reviewer) · Diff: `git diff main...phase-1-data` · Date: 2026-12-19

| ID   | Sev | file:line                           | Caveman note                                                                  | Status  | Fix SHA |
| ---- | --- | ----------------------------------- | ----------------------------------------------------------------------------- | ------- | ------- |
| 1-1  | P0  | `src/lib/core/pgn.ts:71`            | stray `}` at depth 0 → word loop no advance → infinite loop. tab hang.        | fixed   | 4d187c8 |
| 1-2  | P1  | `src/lib/chesscom/normalize.ts:97`  | opening name leaks move list (`Variation...7.O-O`).                           | fixed   | 4d187c8 |
| 1-3  | P1  | `src/lib/chesscom/normalize.ts:100` | one malformed game (missing player, bad `%`) kills whole month.               | fixed   | 4d187c8 |
| 1-4  | P2  | `src/lib/core/pgn.ts:113`           | termination regex sees username. "TimeTraveler won by abandonment" → timeout. | fixed   | 4d187c8 |
| 1-5  | P2  | `src/lib/core/pgn.ts:140`           | host unanchored. evilchess.com → source chesscom.                             | fixed   | 4d187c8 |
| 1-6  | P2  | `src/lib/core/pgn.ts:16`            | splitPgn no size cap.                                                         | fixed   | 4d187c8 |
| 1-7  | P2  | `src/lib/core/pgn.ts:163`           | multi-game text to parsePgn → last game's headers win. silent wrong.          | fixed   | 4d187c8 |
| 1-8  | P2  | `src/lib/core/winpct.ts:15`         | `mate: 0` → cp 0. needs terminal flag.                                        | doc'd   | 4d187c8 |
| 1-9  | P2  | `src/lib/chesscom/client.ts:50`     | fetch no timeout.                                                             | fixed   | 4d187c8 |
| 1-10 | P2  | `src/lib/chesscom/client.ts:56`     | 429 ignores Retry-After; sleep not abortable.                                 | fixed   | 4d187c8 |
| 1-11 | P2  | `src/lib/chesscom/client.ts:63`     | `res.json()` unguarded; null body TypeError; unchecked casts.                 | fixed   | 4d187c8 |
| 1-12 | P2  | `src/lib/chesscom/normalize.ts:108` | id drops kind. live/daily collide.                                            | fixed   | 4d187c8 |
| 1-13 | P2  | `tests/unit/*`                      | test gaps: Retry-After, abort, non-JSON, stray `}`, exact opening names.      | fixed   | 4d187c8 |
| 1-14 | P3  | various                             | byte count, cache sweep, getProfile guard, a11y heading/status, button label. | fixed   | 4d187c8 |
| 1-15 | P3  | `src/lib/core/types.ts:142`         | result codes typed `string`.                                                  | backlog | —       |

## Re-review (pass 2, same reviewer)

All prior P0/P1/P2 confirmed fixed. New: 0 P0, 0 P1, 2 P2, 5 P3.

| ID   | Sev | file:line                            | Caveman note                                                   | Status  | Fix SHA |
| ---- | --- | ------------------------------------ | -------------------------------------------------------------- | ------- | ------- |
| 1-16 | P2  | `src/lib/core/pgn.ts:224`            | PGN path daily id not namespaced → mismatch `daily-N`.         | fixed   | ab9d674 |
| 1-17 | P2  | `src/lib/chesscom/client.ts:81`      | Retry-After uncapped (86400 → 24 h hang).                      | fixed   | ab9d674 |
| 1-18 | P3  | `src/lib/chesscom/client.ts:88`      | timeout during body read mislabelled.                          | fixed   | ab9d674 |
| 1-19 | P3  | `src/lib/chesscom/client.ts:41`      | sleep abort listener not removed.                              | fixed   | ab9d674 |
| 1-20 | P3  | `src/lib/core/pgn.ts:165`            | multi-game guard false positive on header-shaped comment line. | wontfix | —       |
| 1-21 | P3  | `src/lib/core/pgn.ts:162`            | TextEncoder copies huge paste before check.                    | fixed   | ab9d674 |
| 1-22 | P3  | `src/app/games/.../GamesList.tsx:34` | aria-disabled unsupported on li.                               | fixed   | ab9d674 |

## Gate

- [x] typecheck / lint / test / build green
- [x] Real username lists real games (screenshot `docs/screenshots/phase-1-games-list.jpg`)
- [x] Parsing tests pass; invalid usernames/PGNs rejected with clear errors
- [x] No `any` in `src/lib/core`, `src/lib/chesscom`
- [x] All P0/P1 fixed
