import { parseGameUrl, timeClassOf } from "@/lib/core/pgn";
import type { GameResult, GameSummary, TimeClass } from "@/lib/core/types";

export const USERNAME_RE = /^[A-Za-z0-9_-]{3,25}$/;

export class ChesscomError extends Error {
  constructor(
    message: string,
    readonly code: "invalid-username" | "not-found" | "rate-limited" | "network" | "http",
    readonly status?: number,
  ) {
    super(message);
    this.name = "ChesscomError";
  }
}

export function normalizeUsername(raw: string): string {
  const u = raw.trim();
  if (!USERNAME_RE.test(u)) {
    throw new ChesscomError(
      "Usernames are 3–25 letters, digits, '_' or '-'.",
      "invalid-username",
    );
  }
  return u.toLowerCase();
}

/** Raw shapes from the Published-Data API (only fields we use). */
export interface RawPlayer {
  username: string;
  rating?: number;
  result: string;
  uuid?: string;
}

export interface RawGame {
  url: string;
  pgn?: string;
  time_control: string;
  end_time: number;
  rated: boolean;
  uuid?: string;
  time_class: string;
  rules: string;
  white: RawPlayer;
  black: RawPlayer;
  accuracies?: { white: number; black: number };
  eco?: string;
  initial_setup?: string;
  fen?: string;
}

export { parseGameUrl };

const DRAW_RESULTS = new Set([
  "agreed",
  "repetition",
  "stalemate",
  "insufficient",
  "50move",
  "timevsinsufficient",
]);

export function resultOf(white: RawPlayer, black: RawPlayer): GameResult {
  if (white.result === "win") return "1-0";
  if (black.result === "win") return "0-1";
  if (DRAW_RESULTS.has(white.result) || DRAW_RESULTS.has(black.result)) return "1/2-1/2";
  return "*";
}

/** How the game ended, from the loser's (or a drawer's) result code. */
export function terminationOfCodes(white: RawPlayer, black: RawPlayer): string {
  const code = white.result === "win" ? black.result : white.result;
  const map: Record<string, string> = {
    checkmated: "checkmate",
    resigned: "resignation",
    timeout: "timeout",
    abandoned: "abandoned",
    agreed: "agreement",
    repetition: "repetition",
    stalemate: "stalemate",
    insufficient: "insufficient",
    "50move": "50-move",
    timevsinsufficient: "timeout vs insufficient material",
    lose: "loss",
    aborted: "aborted",
  };
  return map[code] ?? code;
}

const TIME_CLASSES: TimeClass[] = ["bullet", "blitz", "rapid", "daily"];

function openingNameFromEcoUrl(eco: string | undefined): string | undefined {
  // chess.com `eco` is a URL like https://www.chess.com/openings/Sicilian-Defense-Najdorf...
  const m = eco && /\/openings\/([^?#]+)/.exec(eco);
  if (!m) return undefined;
  let s: string;
  try {
    s = decodeURIComponent(m[1]);
  } catch {
    s = m[1];
  }
  // Cut the trailing move list: "...7.O-O" or "-3.Nd2-h6".
  s = s.split(/\.{3}\d|-\d+\./)[0];
  return s.replace(/-/g, " ").trim() || undefined;
}

/** Stable app id: live ids bare, daily ids prefixed (separate id spaces on chess.com). */
export const gameIdOf = (ref: { kind: "live" | "daily"; id: string }) =>
  ref.kind === "daily" ? `daily-${ref.id}` : ref.id;

export function normalizeGame(raw: RawGame): GameSummary | null {
  if (!raw || typeof raw.url !== "string" || !raw.white?.username || !raw.black?.username) return null;
  const ref = parseGameUrl(raw.url);
  if (!ref) return null;
  const tc = TIME_CLASSES.includes(raw.time_class as TimeClass)
    ? (raw.time_class as TimeClass)
    : (timeClassOf(raw.time_control) ?? "rapid");
  const ecoHeader = raw.pgn && /\[ECO "([^"]+)"\]/.exec(raw.pgn)?.[1];
  return {
    id: gameIdOf(ref),
    url: raw.url,
    kind: ref.kind,
    white: { name: raw.white.username, rating: raw.white.rating, result: raw.white.result },
    black: { name: raw.black.username, rating: raw.black.rating, result: raw.black.result },
    result: resultOf(raw.white, raw.black),
    timeClass: tc,
    timeControl: raw.time_control,
    endTime: raw.end_time,
    rated: raw.rated,
    rules: raw.rules,
    pgn: raw.pgn ?? "",
    eco: ecoHeader || undefined,
    openingName: openingNameFromEcoUrl(raw.eco),
    accuracies: raw.accuracies,
  };
}
