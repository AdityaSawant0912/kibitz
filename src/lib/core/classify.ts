// Move classification (spec §7.2–7.3). Precedence: forced, book, brilliant, great, miss, bands.
import { CONFIG } from "./config";
import type { Label } from "./types";

export interface PlyContext {
  ply: number;
  /** Only one legal move. */
  forced: boolean;
  book: boolean;
  /** Mover-perspective expected points. */
  epBest: number; // position before, best play (PV1)
  epAfter: number; // after the played move
  epPv2?: number; // PV2 of the position before, if any
  /** Mover-perspective EP before the opponent's previous ply (for turning points). */
  epPrevMover?: number;
  playedIsBest: boolean;
  sacrifice: boolean;
  promotion: boolean;
  /** Capture on the square the opponent's last move went to (recapture / taking what was offered). */
  recapture: boolean;
  /** Opponent's previous ply EP loss (undefined on ply 0). */
  oppPrevLoss?: number;
  degraded: boolean;
}

export function epLossOf(c: Pick<PlyContext, "epBest" | "epAfter">): number {
  return Math.max(0, c.epBest - c.epAfter);
}

/** Loss band label (spec §7.2). */
export function bandLabel(loss: number, playedIsBest: boolean): Label {
  if (playedIsBest || loss < CONFIG.BEST_MAX_LOSS) return "best";
  if (loss <= CONFIG.EXCELLENT_MAX_LOSS) return "excellent";
  if (loss <= CONFIG.GOOD_MAX_LOSS) return "good";
  if (loss <= CONFIG.INACCURACY_MAX_LOSS) return "inaccuracy";
  if (loss <= CONFIG.MISTAKE_MAX_LOSS) return "mistake";
  return "blunder";
}

const bucket = (ep: number): "losing" | "equal" | "winning" | "between" =>
  ep <= CONFIG.LOSING_MAX
    ? "losing"
    : ep >= CONFIG.WINNING_MIN
      ? "winning"
      : ep >= CONFIG.EQUAL_LOW && ep <= CONFIG.EQUAL_HIGH
        ? "equal"
        : "between";

/** Coarse result: does this EP mean a win, a draw-ish game, or a loss for the mover? */
const outcome = (ep: number) =>
  ep >= CONFIG.WINNING_MIN ? 2 : ep <= 1 - CONFIG.WINNING_MIN ? 0 : 1;

/**
 * Only move: every alternative (PV2) is much worse AND changes the likely result
 * (e.g. the only move that keeps the win, or the only move that holds the draw).
 */
export function isOnlyMove(c: PlyContext): boolean {
  return (
    c.epPv2 !== undefined &&
    c.epBest - c.epPv2 >= CONFIG.GREAT_GAP &&
    c.epBest < CONFIG.GREAT_MAX_EP_BEFORE &&
    outcome(c.epPv2) < outcome(c.epBest)
  );
}

function isTurningPoint(c: PlyContext): boolean {
  if (c.epPrevMover === undefined || c.oppPrevLoss === undefined) return false;
  if (c.oppPrevLoss > CONFIG.MISTAKE_MAX_LOSS) return false; // handed over for free
  const from = bucket(c.epPrevMover);
  return (
    (from === "losing" && c.epAfter >= CONFIG.EQUAL_MIN) ||
    (from === "equal" && c.epAfter >= CONFIG.WINNING_MIN)
  );
}

export interface Classification {
  label: Label;
  epLoss: number;
  isOnlyMove: boolean;
}

export function classify(c: PlyContext): Classification {
  const epLoss = epLossOf(c);
  const onlyMove = isOnlyMove(c);
  const base = bandLabel(epLoss, c.playedIsBest);
  const goodEnough = base === "best" || base === "excellent";
  const out = (label: Label): Classification => ({ label, epLoss, isOnlyMove: onlyMove });

  if (c.forced) return out("forced");
  if (c.book) return out("book");

  if (!c.degraded && goodEnough) {
    if (
      c.sacrifice &&
      !c.promotion &&
      c.ply >= CONFIG.BRILLIANT_MIN_PLY &&
      c.epAfter >= CONFIG.BRILLIANT_MIN_EP_AFTER &&
      // "Not already winning" is judged without this move: the best alternative (PV2).
      (c.epPv2 ?? c.epBest) <= CONFIG.BRILLIANT_MAX_EP_BEFORE
    ) {
      return out("brilliant");
    }
    // Taking back / taking what was just offered is obvious, never Great (tuned; see decisions).
    if (!c.recapture && !c.promotion && (onlyMove || isTurningPoint(c))) return out("great");
  }

  if (
    (base === "inaccuracy" || base === "mistake") &&
    (c.oppPrevLoss ?? 0) >= CONFIG.MISS_OPP_MIN_LOSS &&
    c.epBest >= CONFIG.MISS_MIN_BEST_EP &&
    epLoss >= CONFIG.MISS_MIN_LOSS
  ) {
    return out("miss");
  }
  // Degraded (watchdog) evals: cap at Good unless the band says worse.
  if (c.degraded && goodEnough) return out("good");
  return out(base);
}
