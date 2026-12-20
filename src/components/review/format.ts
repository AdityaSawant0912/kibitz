import type { PositionEval } from "@/lib/core/types";
import { positionWinPct, sideToMove } from "@/lib/core/winpct";

/** White-perspective eval text: "+1.3", "−0.4", "M3", "−M2", "1-0". */
export function evalText(pe: PositionEval | undefined): string {
  if (!pe) return "…";
  if (pe.terminal === "checkmate") return sideToMove(pe.fen) === "w" ? "0-1" : "1-0";
  if (pe.terminal === "stalemate") return "½-½";
  const l = pe.lines[0];
  if (!l) return "…";
  if (l.mate !== undefined) return `${l.mate < 0 ? "−" : ""}M${Math.abs(l.mate)}`;
  const v = (l.scoreCp ?? 0) / 100;
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}`;
}

export const whiteWin = (pe: PositionEval | undefined) => (pe ? positionWinPct(pe) : 50);

export const fmtAcc = (a: number | undefined) => (a === undefined ? "—" : a.toFixed(1));

export function fmtClock(ms: number | undefined): string {
  if (ms === undefined) return "";
  const s = Math.max(0, Math.round(ms / 100) / 10);
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return m >= 1 ? `${m}:${String(Math.floor(r)).padStart(2, "0")}` : r.toFixed(1);
}

/** "12." for white's ply 22, "12…" for black's ply 23. */
export const moveNo = (ply: number) => `${Math.floor(ply / 2) + 1}${ply % 2 ? "…" : "."}`;
