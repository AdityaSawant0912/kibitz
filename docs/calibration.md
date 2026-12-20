# Calibration

Our accuracy vs chess.com's own `accuracies` field (Published-Data API), same games.

- Player: `hikaru` (public games; the owner's username can be used with `CAL_USER=<name> pnpm calibrate`)
- Games: 30 standard games, 60 player-accuracies, newest first
- Engine: Stockfish 19 Lite WASM, depth 14, MultiPV 2 · classifier v1
- Date: 2026-12-20

## Accuracy agreement

| Metric                                    | Value       |
| ----------------------------------------- | ----------- |
| Mean absolute difference                  | 5.0 points  |
| Mean signed difference (ours − chess.com) | +3.0 points |
| Within ±5 points                          | 60%         |
| Rank correlation (Spearman)               | 0.76        |

Our accuracy uses the published Lichess method (volatility-weighted + harmonic mean of per-move
accuracy); chess.com's formula is not public. Expect differences of a few points, larger in short
or one-sided games. We do not claim the numbers are identical.

## Label distribution (all moves)

| Label      | Count | Share |
| ---------- | ----- | ----- |
| brilliant  | 2     | 0.1%  |
| great      | 66    | 2.6%  |
| best       | 1257  | 50.0% |
| excellent  | 318   | 12.7% |
| good       | 354   | 14.1% |
| book       | 127   | 5.1%  |
| inaccuracy | 203   | 8.1%  |
| mistake    | 85    | 3.4%  |
| miss       | 8     | 0.3%  |
| blunder    | 70    | 2.8%  |
| forced     | 22    | 0.9%  |

## Per game

| Game         | Class  | Plies | White ours / chess.com | Black ours / chess.com |
| ------------ | ------ | ----- | ---------------------- | ---------------------- |
| 190175188928 | blitz  | 66    | 82.1 / 72.3            | 87.2 / 80.8            |
| 190174859424 | blitz  | 63    | 83.9 / 86.0            | 83.8 / 75.8            |
| 190174775458 | blitz  | 32    | 81.9 / 75.9            | 94.8 / 96.2            |
| 190174281052 | blitz  | 55    | 89.9 / 82.6            | 84.6 / 73.0            |
| 190174023098 | blitz  | 64    | 69.8 / 71.6            | 79.9 / 86.3            |
| 190173762110 | blitz  | 81    | 95.5 / 90.8            | 91.5 / 82.3            |
| 190173334436 | blitz  | 106   | 90.4 / 86.3            | 94.4 / 90.2            |
| 190173154630 | blitz  | 65    | 97.0 / 96.2            | 90.3 / 85.6            |
| 190172795560 | blitz  | 108   | 76.8 / 82.3            | 81.0 / 86.9            |
| 190172343908 | blitz  | 155   | 90.6 / 76.5            | 87.3 / 71.6            |
| 190166739354 | bullet | 30    | 96.4 / 94.8            | 90.4 / 89.0            |
| 190166607402 | bullet | 69    | 94.1 / 89.8            | 83.3 / 77.8            |
| 190166565902 | bullet | 24    | 68.7 / 55.5            | 80.2 / 75.6            |
| 190166398508 | bullet | 73    | 84.3 / 77.4            | 72.1 / 73.2            |
| 190166307614 | bullet | 55    | 94.0 / 93.4            | 81.5 / 80.7            |
| 190166126094 | bullet | 109   | 77.4 / 74.0            | 68.5 / 70.1            |
| 190166001182 | bullet | 66    | 72.3 / 82.7            | 84.6 / 87.2            |
| 190165778384 | bullet | 216   | 85.8 / 88.0            | 90.4 / 90.4            |
| 190165676686 | bullet | 62    | 78.4 / 65.2            | 86.0 / 76.7            |
| 190165590744 | bullet | 52    | 90.3 / 87.6            | 97.2 / 94.7            |
| 190165436152 | bullet | 97    | 83.4 / 80.4            | 76.5 / 78.4            |
| 190165283914 | bullet | 111   | 94.4 / 91.3            | 89.9 / 84.8            |
| 190165136722 | bullet | 108   | 92.1 / 89.8            | 97.4 / 95.7            |
| 190164915662 | bullet | 223   | 73.3 / 80.0            | 74.5 / 79.3            |
| 190164759780 | bullet | 80    | 83.1 / 83.2            | 90.4 / 88.0            |
| 190164661328 | bullet | 59    | 95.9 / 92.4            | 89.4 / 76.3            |
| 190164525054 | bullet | 69    | 93.2 / 92.1            | 85.7 / 78.5            |
| 190164424140 | bullet | 64    | 84.7 / 85.6            | 95.0 / 96.0            |
| 190164290218 | bullet | 72    | 73.8 / 78.6            | 87.6 / 85.3            |
| 190164165484 | bullet | 78    | 84.1 / 74.7            | 86.8 / 79.3            |
