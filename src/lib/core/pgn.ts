import { Chess } from "chess.js";
import { MAX_PGN_BYTES, START_FEN } from "./config";
import type { GameResult, ParsedGame, ParsedPly, TimeClass } from "./types";

export class PgnError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PgnError";
  }
}

const RESULTS = new Set(["1-0", "0-1", "1/2-1/2", "*"]);
const HEADER_RE = /^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]\s*$/;

/** Split a multi-game PGN file into individual game texts. */
export function splitPgn(text: string): string[] {
  if (text.length > MAX_PGN_BYTES * 10)
    throw new PgnError("PGN file is too large (max 10M characters).");
  const games: string[] = [];
  let cur: string[] = [];
  let sawMoves = false;
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    const isHeader = HEADER_RE.test(line);
    if (isHeader && sawMoves) {
      games.push(cur.join("\n"));
      cur = [];
      sawMoves = false;
    }
    if (!isHeader && line.trim() !== "") sawMoves = true;
    cur.push(line);
  }
  if (cur.some((l) => l.trim() !== "")) games.push(cur.join("\n"));
  return games.map((g) => g.trim()).filter((g) => g.length > 0);
}

export function parseHeaders(text: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const m = HEADER_RE.exec(line);
    if (m) headers[m[1]] = m[2].replace(/\\(.)/g, "$1");
  }
  return headers;
}

type Token =
  | { kind: "move"; san: string }
  | { kind: "comment"; text: string }
  | { kind: "result"; value: string };

/** Tokenize movetext: drops variations, NAGs, move numbers; keeps comments for %clk. */
function tokenize(movetext: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let depth = 0;
  const n = movetext.length;
  while (i < n) {
    const ch = movetext[i];
    if (ch === "{") {
      const end = movetext.indexOf("}", i + 1);
      const text = movetext.slice(i + 1, end === -1 ? n : end);
      if (depth === 0) tokens.push({ kind: "comment", text });
      i = end === -1 ? n : end + 1;
    } else if (ch === ";") {
      const end = movetext.indexOf("\n", i);
      i = end === -1 ? n : end + 1;
    } else if (ch === "(") {
      depth++;
      i++;
    } else if (ch === ")") {
      depth = Math.max(0, depth - 1);
      i++;
    } else if (/\s/.test(ch) || ch === "}") {
      i++; // whitespace or stray "}"
    } else {
      let j = i;
      while (j < n && !/[\s{}();]/.test(movetext[j])) j++;
      const word = movetext.slice(i, j);
      i = j;
      if (depth > 0) continue;
      if (RESULTS.has(word)) {
        tokens.push({ kind: "result", value: word });
        continue;
      }
      if (word.startsWith("$")) continue; // NAG
      const san = word.replace(/^\d+\.+/, "").replace(/[!?]+$/, "");
      if (san === "" || /^\d+\.*$/.test(san)) continue;
      tokens.push({ kind: "move", san });
    }
  }
  return tokens;
}

/** "%clk 0:09:58.5" → ms. */
export function parseClock(comment: string): number | undefined {
  const m = /\[%clk\s+(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)\]/.exec(comment);
  if (!m) return undefined;
  const h = Number(m[1] ?? 0);
  return Math.round(((h * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000);
}

export function timeClassOf(tc: string | undefined): TimeClass | undefined {
  if (!tc || tc === "-" || tc === "?") return undefined;
  if (tc.includes("/")) return "daily";
  const [base, inc] = tc.split("+").map(Number);
  if (!Number.isFinite(base)) return undefined;
  const est = base + 40 * (Number.isFinite(inc) ? inc : 0);
  if (est < 180) return "bullet";
  if (est < 600) return "blitz";
  return "rapid";
}

export function terminationOf(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  // "<winner> won by X" / "Game drawn by X": classify only the reason phrase.
  const t = (/\b(?:by|on)\s+(.*)$/i.exec(raw)?.[1] ?? raw).toLowerCase();
  const map: [RegExp, string][] = [
    [/checkmate/, "checkmate"],
    [/resign/, "resignation"],
    [/abandon/, "abandoned"],
    [/insufficient/, "insufficient"],
    [/time/, "timeout"],
    [/agreement|agreed/, "agreement"],
    [/stalemate/, "stalemate"],
    [/repetition/, "repetition"],
    [/50|fifty/, "50-move"],
  ];
  return map.find(([re]) => re.test(t))?.[1] ?? t;
}

/** 53-bit FNV-1a-ish hash → base36. Stable id for pasted PGNs. */
export function hashString(s: string): string {
  let h1 = 0xdeadbeef ^ s.length;
  let h2 = 0x41c6ce57 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** chess.com game URL → { kind, numeric id }. */
export function parseGameUrl(
  url: string | undefined,
): { kind: "live" | "daily"; id: string } | null {
  const m =
    url &&
    /^https?:\/\/(?:www\.)?chess\.com\/(?:game\/)?(live|daily)\/(?:game\/)?(\d+)(?=$|[/?#])/.exec(
      url,
    );
  return m ? { kind: m[1] as "live" | "daily", id: m[2] } : null;
}

/** Stable app id: live ids bare, daily ids prefixed (separate id spaces on chess.com). */
export const gameIdOf = (ref: { kind: "live" | "daily"; id: string }) =>
  ref.kind === "daily" ? `daily-${ref.id}` : ref.id;

export const chesscomIdFromUrl = (url: string | undefined): string | undefined => {
  const ref = parseGameUrl(url);
  return ref ? gameIdOf(ref) : undefined;
};

export function validateFen(fen: string): string {
  try {
    return new Chess(fen.trim()).fen();
  } catch (e) {
    throw new PgnError(`Invalid FEN: ${(e as Error).message}`);
  }
}

/** Parse a single-game PGN. Use splitPgn first for multi-game files. */
export function parsePgn(
  text: string,
  opts: { source?: ParsedGame["source"]; id?: string; url?: string } = {},
): ParsedGame {
  const source = opts.source ?? "pgn";
  if (text.length > MAX_PGN_BYTES || new TextEncoder().encode(text).length > MAX_PGN_BYTES)
    throw new PgnError("PGN is too large (max 1 MB).");
  const normalized = text.replace(/\r\n?/g, "\n").trim();
  if (!normalized) throw new PgnError("PGN is empty.");
  // ponytail: a header-shaped line inside a multi-line comment after moves false-positives here; rare.
  if (splitPgn(normalized).length > 1) throw new PgnError("Multiple games found; pick one.");
  const headers = parseHeaders(normalized);
  const movetext = normalized
    .split("\n")
    .filter((l) => !HEADER_RE.test(l))
    .join("\n");

  const startFen = headers.FEN && headers.SetUp !== "0" ? validateFen(headers.FEN) : START_FEN;
  const variant = headers.Variant?.toLowerCase();
  if (variant && variant !== "standard" && variant !== "chess") {
    throw new PgnError(`Unsupported variant: ${headers.Variant}`);
  }

  const chess = new Chess(startFen);
  const plies: ParsedPly[] = [];
  let resultToken: string | undefined;
  for (const tok of tokenize(movetext)) {
    if (tok.kind === "result") {
      resultToken = tok.value;
      break;
    }
    if (tok.kind === "comment") {
      const last = plies[plies.length - 1];
      const clk = parseClock(tok.text);
      if (last && clk !== undefined) last.clockMs = clk;
      continue;
    }
    let mv;
    try {
      mv = chess.move(tok.san);
    } catch {
      throw new PgnError(`Illegal move "${tok.san}" at ply ${plies.length + 1}.`);
    }
    plies.push({
      index: plies.length,
      san: mv.san,
      uci: mv.lan,
      fenBefore: mv.before,
      fenAfter: mv.after,
    });
  }

  const resultRaw = headers.Result ?? resultToken ?? "*";
  const result: GameResult = RESULTS.has(resultRaw) ? (resultRaw as GameResult) : "*";
  const link = headers.Link ?? headers.Site;
  const ccId = chesscomIdFromUrl(link);
  const rating = (v: string | undefined) => {
    const n = Number(v);
    return v && Number.isFinite(n) && n > 0 ? n : undefined;
  };
  let endTime: number | undefined;
  const date = (headers.EndDate ?? headers.UTCDate ?? headers.Date)?.replace(/\./g, "-");
  const time = headers.EndTime ?? headers.UTCTime;
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const ms = Date.parse(
      `${date}T${time && /^\d{2}:\d{2}:\d{2}$/.test(time) ? time : "00:00:00"}Z`,
    );
    if (Number.isFinite(ms)) endTime = Math.floor(ms / 1000);
  }

  return {
    id: opts.id ?? ccId ?? `pgn-${hashString(normalized)}`,
    source: ccId && source === "pgn" ? "chesscom" : source,
    // Only real chess.com game links: the review page labels this "chess.com ↗".
    url: opts.url ?? (parseGameUrl(link) ? link : undefined),
    white: { name: headers.White || "White", rating: rating(headers.WhiteElo) },
    black: { name: headers.Black || "Black", rating: rating(headers.BlackElo) },
    result,
    termination: terminationOf(headers.Termination),
    timeControl: headers.TimeControl,
    timeClass: timeClassOf(headers.TimeControl),
    endTime,
    eco: headers.ECO,
    initialFen: startFen,
    plies,
  };
}

/** Build a ParsedGame from a bare FEN (no moves) for the Analyze tab. */
export function gameFromFen(fen: string): ParsedGame {
  const f = validateFen(fen);
  return {
    id: `fen-${hashString(f)}`,
    source: "pgn",
    white: { name: "White" },
    black: { name: "Black" },
    result: "*",
    initialFen: f,
    plies: [],
  };
}

const clk = (ms: number) => {
  const s = Math.round(ms / 100) / 10;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = (s % 60).toFixed(1).padStart(4, "0");
  return `${h}:${String(m).padStart(2, "0")}:${sec}`;
};

/** PGN for a parsed game (Copy PGN): main headers, clocks when known, numbering from the FEN. */
export function toPgn(g: ParsedGame): string {
  const date = g.endTime
    ? new Date(g.endTime * 1000).toISOString().slice(0, 10).replaceAll("-", ".")
    : "????.??.??";
  const tags: [string, string | number | undefined][] = [
    ["Site", g.url ? "Chess.com" : "?"],
    ["Date", date],
    ["White", g.white.name],
    ["Black", g.black.name],
    ["Result", g.result],
    ["WhiteElo", g.white.rating],
    ["BlackElo", g.black.rating],
    ["TimeControl", g.timeControl],
    ["ECO", g.eco],
    ["Termination", g.termination],
    ["Link", g.url],
  ];
  const standard = g.initialFen.startsWith("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w");
  if (!standard) tags.push(["SetUp", "1"], ["FEN", g.initialFen]);
  const head = tags
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `[${k} "${String(v).replaceAll('"', "'")}"]`)
    .join("\n");
  const [, side, , , , full] = g.initialFen.split(" ");
  let n = Number(full) || 1;
  let white = side !== "b";
  const parts: string[] = [];
  g.plies.forEach((p, i) => {
    if (white) parts.push(`${n}.`);
    else if (i === 0) parts.push(`${n}...`);
    parts.push(p.san);
    if (p.clockMs !== undefined) parts.push(`{[%clk ${clk(p.clockMs)}]}`);
    if (!white) n++;
    white = !white;
  });
  return `${head}\n\n${[...parts, g.result].join(" ")}\n`;
}
