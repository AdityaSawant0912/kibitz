# Test fixtures

- `pgn/` — real chess.com games (Published-Data API, public), classic games and short demos.
- `chesscom/` — raw API responses (archives list, one month).
- `evals/` — **golden** `PositionEval[]` per PGN, Stockfish 19 lite (WASM) at depth 14, MultiPV 2.
  Frozen so classification tests are deterministic. Regenerate with
  `GEN_FIXTURES=1 pnpm test:engine gen-fixtures` (`GEN_ONLY=a,b` for a subset); engine output
  varies slightly run to run, so re-check `tests/unit/golden.test.ts` after regenerating.
- `calibration/candidates.json` — output of `pnpm calibrate`: games where we labelled
  Brilliant / Great / Miss, used to pick the golden games below.

Ply numbers are 0-based (ply 0 = White's first move). Evals are White-perspective centipawns.

## Hand-verified special labels

| Game | Ply | Move | Label | Why |
| --- | --- | --- | --- | --- |
| opera-game | 24 | 13.Rxd7 | Brilliant | Rook for the d7 knight (−2) to keep the attack on the d-file. Engine best (+6.8); the best non-sacrificing alternative (13.Rd5, +5.7) loses no material. |
| opera-game | 30 | 16.Qb8+ | Brilliant | Queen sacrifice, mate in 2 (Nxb8 forced, Rd8#). The alternative 16.Qxb7 (+2.6) gives nothing away. |
| opera-game | 26 | 14.Rd1 | Great | Only move that keeps the win: +7.2 vs the next best 14.Bxd7+ at +1.6 (EP 0.93 → 0.64). |
| opera-game | 31 | 16…Nxb8 | Forced | Only legal move. |
| greek-gift | 14 | 8.Bxh7+ | Brilliant | Classic Greek gift: bishop for a pawn (−2) with Kxh7 Ng5+ to follow. Best move (+6.7); the alternative (Rh3, +1.1) loses no material and is only slightly better for White, so the sacrifice is what wins. |
| greek-gift | 16 | 9.Ng5+ | Great | Follow-up: only move that keeps the winning attack (+6.8; next best 9.Qd3 is +0.1). |
| miss-trap | 10 | 6.Kf1 | Great | 6.Be2?? Nf3# (see `blunderfest`; engine −5.9); Kf1 (+1.0) is the only move that keeps White better. |
| blunderfest | 9 | 5…Qxg2 | Great | Only move keeping Black's advantage after 5.Nxf7?? (−4.8); the next best 5…Qh4 leaves White winning (+4.1). |
| chesscom-9-miss | 41 | 21…Rc7 | Miss | White just erred (21.Qb4, −0.10 EP). 21…Bxd5 wins the d5 pawn (−3.85, Black EP ≈ 0.89); 21…Rc7 drops back to −1.98 (loss 0.13) — a punishable error went unpunished. |
| chesscom-9-miss | 49 | 25…Qd7 | Miss | 25.Qb6 was a mistake (−1.9 → −3.3); 25…Na4 keeps −3.3, 25…Qd7 lets it back to −1.7. |

## Hand-verified false positives we guard against

| Game | Ply | Move | Not | Why |
| --- | --- | --- | --- | --- |
| chesscom-8-brilliant-kg8 | 73 | 37…Kg8 | Brilliant | King steps out of check and the f6 knight falls — but it falls after **every** king move (best line 37…Kh6 also loses it). Nothing was offered; the material was already lost. |
| chesscom-7-brilliant-rxf1 | 87 | 44…Rxf1+ | Brilliant | Rook for knight looks like an exchange sac, but the alternative (…Ra1 gxf3) loses a whole knight — Rxf1+ is the *cheaper* option, i.e. damage control. Labelled Best. |
| chesscom-6-chess-timeout | 120 | 61.h8=Q | Great | Promotions are obvious; never Great. |
| (calibration) | — | recaptures | Great | Taking back on the square the opponent just moved to is never Great. |
