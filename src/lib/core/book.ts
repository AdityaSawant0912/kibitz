// Opening book (spec §4.2): EPD-indexed, transposition-safe, prefix-only, capped at BOOK_MAX_PLY.
import { CONFIG } from "./config";
import type { ParsedGame } from "./types";

export type OpeningIndex = Record<string, [eco: string, name: string] | 0>;

export const epdOf = (fen: string) => fen.split(" ").slice(0, 4).join(" ");

export interface BookResult {
  /** bookPlies[i] = ply i is Book. */
  bookPlies: boolean[];
  leftBookAtPly?: number;
  eco?: string;
  name?: string;
}

export function matchBook(game: ParsedGame, index: OpeningIndex | null): BookResult {
  const bookPlies = game.plies.map(() => false);
  // Custom start (FEN setup, Chess960): no book at all, so no "left book" marker either.
  const standard =
    epdOf(game.initialFen) === "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -";
  if (!index || !standard) return { bookPlies, eco: game.eco };
  let eco: string | undefined;
  let name: string | undefined;
  let left: number | undefined;
  for (const p of game.plies) {
    if (p.index >= CONFIG.BOOK_MAX_PLY) break; // cap reached while still in book: never "left"
    const hit = index[epdOf(p.fenAfter)];
    if (hit === undefined) {
      left = p.index;
      break;
    }
    bookPlies[p.index] = true;
    if (hit) [eco, name] = hit;
  }
  return { bookPlies, leftBookAtPly: left, eco: eco ?? game.eco, name };
}
