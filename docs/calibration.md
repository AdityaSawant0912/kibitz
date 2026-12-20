# Calibration

Our accuracy vs chess.com's own `accuracies` field (Published-Data API), same games.

- Player: `hikaru` (public games; the owner's username can be used with `CAL_USER=<name> pnpm calibrate`)
- Games: 30 standard games, 60 player-accuracies, newest first
- Engine: Stockfish 19 Lite WASM, depth 14, MultiPV 2 · classifier v1
- Date: 2026-12-20

## Accuracy agreement

| Metric                                    | Value       |
| ----------------------------------------- | ----------- |
| Mean absolute difference                  | 4.8 points  |
| Mean signed difference (ours − chess.com) | +3.0 points |
| Within ±5 points                          | 60%         |
| Rank correlation (Spearman)               | 0.78        |

Our accuracy uses the published Lichess method (volatility-weighted + harmonic mean of per-move
accuracy); chess.com's formula is not public. Expect differences of a few points, larger in short
or one-sided games. We do not claim the numbers are identical.

## Label distribution (all moves)

| Label      | Count | Share |
| ---------- | ----- | ----- |
| brilliant  | 0     | 0.0%  |
| great      | 64    | 2.5%  |
| best       | 1261  | 50.2% |
| excellent  | 312   | 12.4% |
| good       | 370   | 14.7% |
| book       | 127   | 5.1%  |
| inaccuracy | 196   | 7.8%  |
| mistake    | 78    | 3.1%  |
| miss       | 8     | 0.3%  |
| blunder    | 74    | 2.9%  |
| forced     | 22    | 0.9%  |

## Per game

| Game         | Class  | Plies | White ours / chess.com | Black ours / chess.com |
| ------------ | ------ | ----- | ---------------------- | ---------------------- |
| 190175188928 | blitz  | 66    | 82.8 / 72.3            | 88.2 / 80.8            |
| 190174859424 | blitz  | 63    | 82.3 / 86.0            | 78.3 / 75.8            |
| 190174775458 | blitz  | 32    | 83.7 / 75.9            | 96.2 / 96.2            |
| 190174281052 | blitz  | 55    | 89.5 / 82.6            | 83.4 / 73.0            |
| 190174023098 | blitz  | 64    | 71.0 / 71.6            | 82.3 / 86.3            |
| 190173762110 | blitz  | 81    | 93.7 / 90.8            | 90.1 / 82.3            |
| 190173334436 | blitz  | 106   | 89.0 / 86.3            | 93.7 / 90.2            |
| 190173154630 | blitz  | 65    | 96.4 / 96.2            | 90.7 / 85.6            |
| 190172795560 | blitz  | 108   | 76.8 / 82.3            | 82.1 / 86.9            |
| 190172343908 | blitz  | 155   | 89.8 / 76.5            | 85.6 / 71.6            |
| 190166739354 | bullet | 30    | 96.3 / 94.8            | 90.6 / 89.0            |
| 190166607402 | bullet | 69    | 93.0 / 89.8            | 87.5 / 77.8            |
| 190166565902 | bullet | 24    | 68.3 / 55.5            | 83.9 / 75.6            |
| 190166398508 | bullet | 73    | 82.9 / 77.4            | 70.6 / 73.2            |
| 190166307614 | bullet | 55    | 95.2 / 93.4            | 81.8 / 80.7            |
| 190166126094 | bullet | 109   | 77.1 / 74.0            | 69.6 / 70.1            |
| 190166001182 | bullet | 66    | 73.0 / 82.7            | 84.8 / 87.2            |
| 190165778384 | bullet | 216   | 85.2 / 88.0            | 89.9 / 90.4            |
| 190165676686 | bullet | 62    | 77.8 / 65.2            | 85.5 / 76.7            |
| 190165590744 | bullet | 52    | 89.8 / 87.6            | 95.4 / 94.7            |
| 190165436152 | bullet | 97    | 85.1 / 80.4            | 79.5 / 78.4            |
| 190165283914 | bullet | 111   | 94.5 / 91.3            | 89.9 / 84.8            |
| 190165136722 | bullet | 108   | 91.6 / 89.2            | 97.0 / 94.5            |
| 190164915662 | bullet | 223   | 73.3 / 80.0            | 74.8 / 79.3            |
| 190164759780 | bullet | 80    | 84.8 / 83.2            | 91.4 / 88.0            |
| 190164661328 | bullet | 59    | 95.2 / 92.4            | 87.9 / 76.3            |
| 190164525054 | bullet | 69    | 92.8 / 92.1            | 85.5 / 78.5            |
| 190164424140 | bullet | 64    | 86.5 / 85.6            | 96.0 / 96.0            |
| 190164290218 | bullet | 72    | 72.0 / 78.6            | 87.2 / 85.3            |
| 190164165484 | bullet | 78    | 84.3 / 74.7            | 88.4 / 79.3            |

## Notes

- Our numbers run about 3 points above chess.com's on average. The biggest gaps are in short or one-sided games, where the harmonic-mean term moves a lot.
- No Brilliant moves in these 30 games. Our rule needs a real material sacrifice that the best alternative does not also cost, played while not already winning without it. This is stricter than chess.com's. The golden fixtures (`tests/fixtures/README.md`) show that the rule still fires on textbook cases: Morphy's 13.Rxd7 and 16.Qb8+, and the Greek gift Bxh7+.
- Great is about 2.5% of moves and Miss about 0.3%. Mistakes and blunders follow the spec bands unchanged.
- Thresholds were tuned before the first release, so the classifier version stays at 1. See `docs/decisions.md`.
