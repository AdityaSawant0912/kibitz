// Sacrifice detection for Brilliant (spec §7.3): follow the engine PV from the position after the
// move for up to N plies (stop at a quiet position) and compare the mover's material balance.
import { Chess } from "chess.js";
import { CONFIG } from "./config";
import { boardFromFen } from "./phases";
import type { Color } from "./types";

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export function materialBalance(fen: string, color: Color): { balance: number; pieces: number } {
  let mine = 0;
  let theirs = 0;
  let pieces = 0;
  for (const p of boardFromFen(fen).sq) {
    if (!p) continue;
    const isWhite = p === p.toUpperCase();
    const v = VALUE[p.toLowerCase()];
    if ((isWhite ? "w" : "b") === color) {
      mine += v;
      if ("nbrq".includes(p.toLowerCase())) pieces++;
    } else theirs += v;
  }
  return { balance: mine - theirs, pieces };
}

/**
 * Material the mover is down after playing `line` (UCI, starting with the mover's move) from
 * `fen`: follows at most 1 + BRILLIANT_PV_PLIES plies, stopping at the first quiet position.
 */
export function materialLoss(
  fen: string,
  line: string[],
  color: Color,
): { loss: number; piecesLost: number } {
  const before = materialBalance(fen, color);
  const chess = new Chess(fen);
  let end = fen;
  for (const [k, uci] of line.slice(0, CONFIG.BRILLIANT_PV_PLIES + 1).entries()) {
    let mv;
    try {
      mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    } catch {
      break; // PV not legal here (stale); judge on what we have
    }
    end = chess.fen();
    if (k > 0 && !mv.captured && !chess.inCheck()) break; // quiet: stop early
  }
  const after = materialBalance(end, color);
  return { loss: before.balance - after.balance, piecesLost: before.pieces - after.pieces };
}

/**
 * True when the played line gives up ≥ BRILLIANT_MIN_SAC material, including a piece, AND the
 * best alternative does not lose it too (a piece that falls whatever you play — e.g. escaping a
 * check that forks it — is not a sacrifice).
 */
export function isSacrifice(
  fenBefore: string,
  played: string[],
  alternative: string[] | undefined,
  color: Color,
): boolean {
  const p = materialLoss(fenBefore, played, color);
  if (p.loss < CONFIG.BRILLIANT_MIN_SAC || p.piecesLost < 1) return false;
  // Without an alternative line we can't tell a sacrifice from unavoidable loss: say no.
  return (
    !!alternative?.length &&
    materialLoss(fenBefore, alternative, color).loss < CONFIG.BRILLIANT_MIN_SAC
  );
}
