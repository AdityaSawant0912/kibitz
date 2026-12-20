// Phase detection: port of scalachess `Divider`
// (lichess-org/scalachess core/src/main/scala/Divider.scala @ 736daea6b3fc3dddebbc69f3bd8463dc13cc198a).
// Middlegame starts at the first position with majors+minors <= 10, a sparse back rank (< 4 own
// pieces on a home rank), or "mixedness" > 150. Endgame starts at the first position with
// majors+minors <= 6. A middlegame that would start at/after the endgame is dropped (as upstream).
// Deliberately no "not before ply 10" rule: we follow Lichess exactly (see docs/decisions.md).
import type { Phase } from "./types";

interface Board {
  /** 64 entries, index = file + 8 * rank (a1 = 0). Upper = white, lower = black, "" empty. */
  sq: string[];
}

export function boardFromFen(fen: string): Board {
  const sq: string[] = new Array(64).fill("");
  const rows = fen.split(" ")[0].split("/");
  for (let r = 0; r < 8; r++) {
    let file = 0;
    for (const ch of rows[r] ?? "") {
      if (/\d/.test(ch)) file += Number(ch);
      else {
        sq[file + 8 * (7 - r)] = ch;
        file++;
      }
    }
  }
  return { sq };
}

export function majorsAndMinors(b: Board): number {
  return b.sq.filter((p) => p && !"kKpP".includes(p)).length;
}

function backrankSparse(b: Board): boolean {
  let white = 0;
  let black = 0;
  for (let f = 0; f < 8; f++) {
    const w = b.sq[f];
    const k = b.sq[56 + f];
    if (w && w === w.toUpperCase()) white++;
    if (k && k === k.toLowerCase()) black++;
  }
  return white < 4 || black < 4;
}

function score(y: number, white: number, black: number): number {
  switch (white) {
    case 0:
      switch (black) {
        case 1:
          return 1 + y;
        case 2:
          return y < 6 ? 2 + (6 - y) : 0;
        case 3:
        case 4:
          return y < 7 ? 3 + (7 - y) : 0;
        default:
          return 0;
      }
    case 1:
      switch (black) {
        case 0:
          return 1 + (8 - y);
        case 1:
          return 5 + Math.abs(4 - y);
        case 2:
          return 4 + (7 - y);
        case 3:
          return 5 + (7 - y);
        default:
          return 0;
      }
    case 2:
      switch (black) {
        case 0:
          return y > 2 ? 2 + (y - 2) : 0;
        case 1:
          return 4 + (y - 1);
        case 2:
          return 7;
        default:
          return 0;
      }
    case 3:
      switch (black) {
        case 0:
          return y > 1 ? 3 + (y - 1) : 0;
        case 1:
          return 5 + (y - 1);
        default:
          return 0;
      }
    case 4:
      return black === 0 && y > 1 ? 3 + (y - 1) : 0;
    default:
      return 0;
  }
}

export function mixedness(b: Board): number {
  let acc = 0;
  for (let y0 = 0; y0 <= 6; y0++) {
    for (let x = 0; x <= 6; x++) {
      let white = 0;
      let black = 0;
      for (const s of [x + 8 * y0, x + 1 + 8 * y0, x + 8 * (y0 + 1), x + 1 + 8 * (y0 + 1)]) {
        const p = b.sq[s];
        if (!p) continue;
        if (p === p.toUpperCase()) white++;
        else black++;
      }
      acc += score(y0 + 1, white, black);
    }
  }
  return acc;
}

export interface Division {
  middlegameStartPly?: number;
  endgameStartPly?: number;
}

/** Positions 0..n as FENs → phase boundaries (position indices). */
export function divide(fens: string[]): Division {
  const boards = fens.map(boardFromFen);
  const mid = boards.findIndex(
    (b) => majorsAndMinors(b) <= 10 || backrankSparse(b) || mixedness(b) > 150,
  );
  const end = mid >= 0 ? boards.findIndex((b) => majorsAndMinors(b) <= 6) : -1;
  return {
    middlegameStartPly: mid >= 0 && (end < 0 || mid < end) ? mid : undefined,
    endgameStartPly: end >= 0 ? end : undefined,
  };
}

/** Phase of position index `i` (a ply's phase = phase of the position before it). */
export function phaseAt(i: number, d: Division): Phase {
  if (d.endgameStartPly !== undefined && i >= d.endgameStartPly) return "endgame";
  if (d.middlegameStartPly !== undefined && i >= d.middlegameStartPly) return "middlegame";
  return "opening";
}
