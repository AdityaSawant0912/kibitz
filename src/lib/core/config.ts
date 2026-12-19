// All classification/accuracy thresholds (spec §7). Tests import these; never hardcode.
// Bump CLASSIFIER_VERSION whenever classification output can change.

export const CLASSIFIER_VERSION = 1;

export const CONFIG = Object.freeze({
  // §7.1 win% (Lichess WinPercent): 50 + 50 * (2 / (1 + exp(-k * cp)) - 1)
  WIN_PCT_K: 0.00368208,
  CP_CLAMP: 1000,

  // §7.2 loss bands, EP lost vs best move (mover perspective)
  BEST_MAX_LOSS: 0.005,
  EXCELLENT_MAX_LOSS: 0.02,
  GOOD_MAX_LOSS: 0.05,
  INACCURACY_MAX_LOSS: 0.1,
  MISTAKE_MAX_LOSS: 0.2,

  // §7.3 brilliant
  BRILLIANT_MIN_SAC: 2,
  BRILLIANT_MIN_EP_AFTER: 0.5,
  BRILLIANT_MAX_EP_BEFORE: 0.9,
  BRILLIANT_PV_PLIES: 4,
  BRILLIANT_MIN_PLY: 8,

  // §7.3 great
  GREAT_GAP: 0.15,
  GREAT_RECAPTURE_GAP: 0.25,
  GREAT_MAX_EP_BEFORE: 0.95,
  LOSING_MAX: 0.35,
  EQUAL_MIN: 0.45,
  EQUAL_LOW: 0.35,
  EQUAL_HIGH: 0.65,
  WINNING_MIN: 0.7,

  // §7.3 miss
  MISS_MIN_LOSS: 0.1,
  MISS_MIN_BEST_EP: 0.75,
  MISS_OPP_MIN_LOSS: 0.1,

  // §4.2 book
  BOOK_MAX_PLY: 30,

  // §7.4 accuracy (lila AccuracyPercent @ 7245313a7b6fb39491e2c2c172cecfea268fc72d)
  ACC_A: 103.1668100711649,
  ACC_K: 0.04354415386753951,
  ACC_B: -3.166924740191411,
  ACC_BONUS: 1,
  ACC_WINDOW_MIN: 2,
  ACC_WINDOW_MAX: 8,
  ACC_WEIGHT_MIN: 0.5,
  ACC_WEIGHT_MAX: 12,
  EXCLUDE_TRAILING_RESIGN: true,
  PHASE_MIN_MOVES: 3,

  // §7.7 key moments
  KEY_SWING_MIN: 0.2,
  KEY_MAX: 8,

  // §7.6 estimated rating: accuracy → Elo, monotone piecewise linear. Rough heuristic.
  RATING_TABLE: [
    [0, 200],
    [50, 400],
    [60, 700],
    [70, 1100],
    [75, 1350],
    [80, 1600],
    [85, 1900],
    [90, 2250],
    [95, 2650],
    [100, 3000],
  ] as ReadonlyArray<readonly [number, number]>,
});

export type ClassifierConfig = typeof CONFIG;

export type PresetId = "fast" | "standard" | "deep";

export const PRESETS: Readonly<Record<PresetId, { label: string; depth: number }>> = Object.freeze({
  fast: { label: "Fast", depth: 12 },
  standard: { label: "Standard", depth: 16 },
  deep: { label: "Deep", depth: 20 },
});

export const DEFAULT_MULTIPV = 2;
export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
export const MAX_PGN_BYTES = 1_000_000;
