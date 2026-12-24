// Domain model (spec §5). Pure types, no runtime code.

export type Color = "w" | "b";
export type Phase = "opening" | "middlegame" | "endgame";

export type Label =
  | "brilliant"
  | "great"
  | "best"
  | "excellent"
  | "good"
  | "book"
  | "inaccuracy"
  | "mistake"
  | "miss"
  | "blunder"
  | "forced"; // only legal move; excluded from accuracy

export type TimeClass = "bullet" | "blitz" | "rapid" | "daily";
export type GameResult = "1-0" | "0-1" | "1/2-1/2" | "*";

export interface PlayerInfo {
  name: string;
  rating?: number;
}

export interface ParsedGame {
  id: string; // chess.com uuid / game id, or hash of PGN
  source: "chesscom" | "pgn" | "dom";
  url?: string;
  white: PlayerInfo;
  black: PlayerInfo;
  result: GameResult;
  termination?: string;
  timeControl?: string;
  timeClass?: TimeClass;
  endTime?: number; // unix seconds
  eco?: string;
  initialFen: string;
  plies: ParsedPly[];
}

export interface ParsedPly {
  index: number; // 0-based ply index
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  clockMs?: number; // remaining time after the move, from %clk
}

export interface EngineLine {
  multipv: number; // 1-based
  depth: number;
  scoreCp?: number; // white-perspective; undefined if mate
  mate?: number; // white-perspective; +N = white mates in N
  pv: string[]; // UCI moves
}

export interface PositionEval {
  fen: string;
  ply: number; // position index (0..n)
  lines: EngineLine[]; // sorted by multipv
  bestMoveUci?: string;
  legalMoveCount: number;
  /** Terminal position: checkmate (side to move is mated) or stalemate. */
  terminal?: "checkmate" | "stalemate";
  /** Watchdog fired before Standard depth: shallow eval. Never award brilliant/great. */
  degraded?: boolean;
}

export interface MoveReview {
  ply: number;
  color: Color;
  san: string;
  uci: string;
  label: Label;
  epBefore: number; // mover perspective, best play from position before
  epAfter: number; // mover perspective, after the played move
  epLoss: number; // >= 0
  accuracy: number; // 0..100
  cpBefore?: number; // white-perspective, for display
  cpAfter?: number;
  mateBefore?: number;
  mateAfter?: number;
  bestMoveUci?: string;
  bestMoveSan?: string;
  phase: Phase;
  sacrifice?: boolean;
  isOnlyMove?: boolean;
  clockMs?: number;
  timeSpentMs?: number;
}

export type KeyMomentKind = "swing" | "missed-win" | "first-blunder" | "turning-point";

export interface KeyMoment {
  ply: number;
  kind: KeyMomentKind;
  epDelta: number;
}

export interface PlayerSummary {
  /** undefined when the side has no scored moves. */
  accuracy?: number;
  accuracyByPhase: Partial<Record<Phase, number>>;
  acpl?: number;
  counts: Record<Label, number>;
  estimatedRating?: number;
}

export interface EngineSettings {
  depth?: number;
  movetimeMs?: number;
  multipv: number;
}

export interface GameReview {
  schemaVersion: 1;
  classifierVersion: number;
  gameId: string;
  engine: { name: string; version: string; depth?: number; movetimeMs?: number; multipv: number };
  settingsHash: string;
  createdAt: number;
  moves: MoveReview[];
  /** White-perspective win% for each position 0..n (for the eval graph). */
  winPcts: number[];
  summary: Record<Color, PlayerSummary>;
  phaseBoundaries: { middlegameStartPly?: number; endgameStartPly?: number };
  opening?: { eco?: string; name?: string; leftBookAtPly?: number };
  keyMoments: KeyMoment[];
}

export interface GameRef {
  source: "chesscom" | "pgn";
  id: string;
}

export interface GameSummary {
  id: string;
  url: string;
  kind: "live" | "daily";
  white: PlayerInfo & { result: string };
  black: PlayerInfo & { result: string };
  result: GameResult;
  timeClass: TimeClass;
  timeControl: string;
  endTime: number;
  rated: boolean;
  rules: string;
  pgn: string;
  eco?: string;
  openingName?: string;
  accuracies?: { white: number; black: number };
}
