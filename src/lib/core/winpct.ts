import { CONFIG } from "./config";
import type { Color, EngineLine, PositionEval } from "./types";

export const clampCp = (cp: number): number =>
  Math.max(-CONFIG.CP_CLAMP, Math.min(CONFIG.CP_CLAMP, cp));

/** White-perspective cp → white win% in [0, 100] (Lichess WinPercent). */
export function winPctFromCp(cp: number): number {
  const c = clampCp(cp);
  return 50 + 50 * (2 / (1 + Math.exp(-CONFIG.WIN_PCT_K * c)) - 1);
}

/**
 * Equivalent cp for a line, white-perspective; mates map to ±10000 before clamping.
 * `mate: 0` (side to move already mated) has no sign here: callers must mark such positions
 * `terminal` (analyzeGame does, and never sends them to the engine).
 */
export function lineCp(line: EngineLine): number {
  if (line.mate !== undefined) return line.mate > 0 ? 10000 : line.mate < 0 ? -10000 : 0;
  return line.scoreCp ?? 0;
}

export const lineWinPct = (line: EngineLine): number => winPctFromCp(lineCp(line));

export const sideToMove = (fen: string): Color => (fen.split(" ")[1] === "b" ? "b" : "w");

/** White win% of a position under best play. */
export function positionWinPct(pe: PositionEval): number {
  if (pe.terminal === "checkmate") return sideToMove(pe.fen) === "w" ? 0 : 100;
  if (pe.terminal === "stalemate") return 50;
  const best = pe.lines[0];
  return best ? lineWinPct(best) : 50;
}

/** White-perspective cp of a position (for ACPL/display); mates are ±10000 unclamped. */
export function positionCp(pe: PositionEval): number {
  if (pe.terminal === "checkmate") return sideToMove(pe.fen) === "w" ? -10000 : 10000;
  if (pe.terminal === "stalemate") return 0;
  const best = pe.lines[0];
  return best ? lineCp(best) : 0;
}

export const forMover = (whiteWinPct: number, color: Color): number =>
  color === "w" ? whiteWinPct : 100 - whiteWinPct;

export const toEp = (winPct: number): number => winPct / 100;
