"use client";

import { Chess, type Square } from "chess.js";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Board, slidesFor, type Slide } from "@/components/board/Board";
import { EnginePanel } from "@/components/analyze/EnginePanel";
import { piecesOf, PromotionPicker, SquareOverlay } from "@/components/analyze/SquareOverlay";
import { hashString, parseHeaders, parsePgn, splitPgn, validateFen } from "@/lib/core/pgn";
import { START_FEN } from "@/lib/core/config";
import type { Color } from "@/lib/core/types";
import { db } from "@/lib/db";
import { useSettings } from "@/lib/settings";
import { playMoveSound, playSound } from "@/lib/sound";

const FILES = "abcdefgh";
const MAX_CHOICES = 200;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const PALETTE = ["K", "Q", "R", "B", "N", "P", "k", "q", "r", "b", "n", "p"];
const PIECE_NAMES: Record<string, string> = {
  k: "king",
  q: "queen",
  r: "rook",
  b: "bishop",
  n: "knight",
  p: "pawn",
};

/** Line being explored: start FEN, SAN moves and the PGN headers it came with. */
interface Line {
  startFen: string;
  moves: string[];
  headers: Record<string, string>;
}

function fenFromMap(map: Record<string, string>, turn: Color): string {
  const rows: string[] = [];
  for (let r = 8; r >= 1; r--) {
    let row = "";
    let empty = 0;
    for (const f of FILES) {
      const p = map[`${f}${r}`];
      if (p) {
        row += (empty || "") + p;
        empty = 0;
      } else empty++;
    }
    rows.push(row + (empty || ""));
  }
  // Castling only where king and rook still stand on their home squares.
  let c = "";
  if (map.e1 === "K" && map.h1 === "R") c += "K";
  if (map.e1 === "K" && map.a1 === "R") c += "Q";
  if (map.e8 === "k" && map.h8 === "r") c += "k";
  if (map.e8 === "k" && map.a8 === "r") c += "q";
  return `${rows.join("/")} ${turn} ${c || "-"} - 0 1`;
}

function replay(line: Line, upto = line.moves.length): Chess {
  const c = new Chess(line.startFen);
  for (const m of line.moves.slice(0, upto)) c.move(m);
  return c;
}

export function Analyzer() {
  const router = useRouter();
  const coordinates = useSettings((s) => s.coordinates);
  const [line, setLine] = useState<Line>({ startFen: START_FEN, moves: [], headers: {} });
  const [pos, setPos] = useState(0); // number of moves applied
  const [orientation, setOrientation] = useState<Color>("w");
  const [selected, setSelected] = useState<string>();
  const [slides, setSlides] = useState<Slide[]>([]);
  const [dragging, setDragging] = useState<string>();
  /** A promotion waiting for its piece choice. */
  const [promo, setPromo] = useState<{ from: string; to: string; dropped: boolean }>();
  const [input, setInput] = useState("");
  const [error, setError] = useState<string>();
  const [choices, setChoices] = useState<string[] | null>(null);
  const [setup, setSetup] = useState<{
    map: Record<string, string>;
    turn: Color;
    brush: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [total, setTotal] = useState(0);

  const chess = useMemo(() => replay(line, pos), [line, pos]);
  const fen = setup ? fenFromMap(setup.map, setup.turn) : chess.fen();
  const history = chess.history({ verbose: true });
  const last = history[history.length - 1];
  const targets = useMemo(
    () =>
      selected && !setup
        ? new Set(chess.moves({ square: selected as Square, verbose: true }).map((m) => m.to))
        : undefined,
    [selected, chess, setup],
  );

  /** `dropped`: the piece was dragged there, so it lands without sliding. */
  const play = (from: string, to: string, dropped = false, promotion?: string) => {
    const c = replay(line, pos);
    const legal = c.moves({ square: from as Square, verbose: true }).find((m) => m.to === to);
    if (!legal) return false;
    if (legal.promotion && !promotion) {
      setPromo({ from, to, dropped }); // ask which piece first
      return false;
    }
    const mv = c.move({ from, to, promotion });
    // Playing a new move from the middle of the line drops the old continuation.
    setLine({ ...line, moves: [...line.moves.slice(0, pos), mv.san] });
    setPos(pos + 1);
    setSlides(dropped ? [] : slidesFor(mv.from + mv.to, mv.san));
    playMoveSound(mv.san);
    return true;
  };

  const onSquare = (sq: string) => {
    if (setup) {
      const map = { ...setup.map };
      if (setup.brush === "x" || map[sq] === setup.brush) delete map[sq];
      else map[sq] = setup.brush;
      setSetup({ ...setup, map });
      return;
    }
    const piece = chess.get(sq as Square);
    if (selected && selected !== sq && targets?.has(sq as Square)) {
      play(selected, sq);
      setSelected(undefined);
    } else if (piece && piece.color === chess.turn()) setSelected(sq === selected ? undefined : sq);
    else setSelected(undefined);
  };

  const loadFile = async (f: File) => {
    if (f.size > MAX_FILE_BYTES)
      return setError("That file is over 5 MB. Split it into smaller PGN files.");
    try {
      loadText(await f.text());
    } catch {
      setError("Couldn't read that file.");
    }
  };

  const loadText = (text: string) => {
    setError(undefined);
    setChoices(null);
    const t = text.trim();
    if (!t) return;
    try {
      // A FEN is board ranks then side to move; anything else (incl. bare SAN "e4 e5 Nf3") is PGN.
      if (/^[pnbrqkPNBRQK1-8]+(\/[pnbrqkPNBRQK1-8]+){7}\s+[wb]\b/.test(t)) {
        const f = validateFen(t);
        setLine({ startFen: f, moves: [], headers: {} });
        setPos(0);
        return;
      }
      const games = splitPgn(t);
      if (games.length > 1) {
        setTotal(games.length);
        setChoices(games.slice(0, MAX_CHOICES));
        return;
      }
      loadPgn(games[0] ?? t);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const loadPgn = (pgn: string) => {
    const g = parsePgn(pgn);
    setLine({
      startFen: g.initialFen,
      moves: g.plies.map((p) => p.san),
      headers: parseHeaders(pgn),
    });
    setPos(g.plies.length);
    setChoices(null);
    setError(undefined);
  };

  const runReview = async () => {
    setBusy(true);
    try {
      const c = replay(line);
      // Lines played or set up here have no players; label sides instead of "?".
      const headers = { White: "White", Black: "Black", ...line.headers };
      for (const side of ["White", "Black"] as const)
        if (headers[side] === "?") headers[side] = side;
      for (const [k, v] of Object.entries(headers))
        if (k !== "FEN" && k !== "SetUp") c.setHeader(k, v);
      let g = parsePgn(c.pgn());
      // A pasted chess.com PGN keeps its game id. If that id is already stored with different
      // moves (the line was edited here), store this one under its own content id instead of
      // replacing the original game.
      const existing = await db().games.get(g.id);
      const same =
        existing &&
        existing.game.plies.map((p) => p.uci).join() === g.plies.map((p) => p.uci).join();
      if (existing && !same) g = parsePgn(c.pgn(), { id: `pgn-${hashString(c.pgn())}` });
      if (!same)
        await db().games.put({ id: g.id, game: g, endTime: g.endTime ?? 0, addedAt: Date.now() });
      router.push(`/review/${encodeURIComponent(g.id)}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const btn =
    "rounded-[var(--radius-sm)] border border-line px-3 py-1.5 text-sm hover:bg-panel-2 disabled:opacity-40";
  const go = (p: number) => {
    const next = Math.max(0, Math.min(line.moves.length, p));
    // One step: slide and sound for the move stepped over (forward, or back over it).
    const step = next === pos + 1 ? pos : next === pos - 1 ? next : -1;
    const mv = step >= 0 ? replay(line, step + 1).history({ verbose: true })[step] : undefined;
    setSlides(mv ? slidesFor(mv.from + mv.to, mv.san, next < pos) : []);
    if (mv) {
      if (next > pos) playMoveSound(mv.san);
      else playSound("move");
    }
    setPos(next);
    setSelected(undefined);
  };

  return (
    <main id="main" className="mx-auto w-full max-w-[1400px] flex-1 p-3 sm:p-4 lg:p-6">
      <h1 className="font-display mb-1 text-2xl font-bold">Analyze</h1>
      <p className="mb-4 text-sm text-fg-dim">
        Paste a PGN or FEN, play moves on the board, or set up any position. Post-game use only —{" "}
        <strong className="text-fg">don&apos;t use engine assistance during live games.</strong>
      </p>

      <div className="grid gap-4 min-[1100px]:grid-cols-[minmax(0,min(calc(100svh-14rem),640px))_minmax(320px,1fr)] min-[1100px]:justify-center">
        <section
          aria-label="Board"
          className="mx-auto w-full max-w-[min(calc(100svh-14rem),640px)] min-w-0"
        >
          <div
            className="relative overflow-hidden rounded-[var(--radius-sm)] shadow-[var(--shadow)]"
            onKeyDown={(e) => {
              if (setup) return;
              if (e.key === "ArrowLeft") go(pos - 1);
              else if (e.key === "ArrowRight") go(pos + 1);
            }}
          >
            <Board
              fen={fen}
              orientation={orientation}
              coordinates={coordinates}
              lastMove={!setup && last ? { from: last.from, to: last.to } : undefined}
              slides={setup ? [] : slides}
              hide={dragging}
              label={
                setup
                  ? "Position editor"
                  : last
                    ? `Position after ${last.san}`
                    : "Starting position"
              }
            />
            <SquareOverlay
              pieces={piecesOf(fen)}
              orientation={orientation}
              selected={selected}
              targets={targets as Set<string> | undefined}
              onSquare={onSquare}
              canDrag={(sq) => !setup && chess.get(sq as Square)?.color === chess.turn()}
              onDragStart={(sq) => {
                setDragging(sq);
                setSelected(sq); // show legal targets while dragging
              }}
              onDragEnd={() => setDragging(undefined)}
              onDrag={(from, to) => {
                if (setup) return;
                play(from, to, true);
                setSelected(undefined);
              }}
            />
            {promo && (
              <PromotionPicker
                color={chess.turn()}
                onPick={(p) => {
                  play(promo.from, promo.to, promo.dropped, p);
                  setPromo(undefined);
                }}
                onCancel={() => setPromo(undefined)}
              />
            )}
          </div>

          {setup ? (
            <div className="mt-3 flex flex-col gap-3 rounded-[var(--radius)] border border-line bg-panel p-3">
              <div role="radiogroup" aria-label="Piece to place" className="flex flex-wrap gap-1">
                {[...PALETTE, "x"].map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="radio"
                    aria-checked={setup.brush === p}
                    aria-label={
                      p === "x"
                        ? "Eraser"
                        : `${p === p.toUpperCase() ? "White" : "Black"} ${PIECE_NAMES[p.toLowerCase()]}`
                    }
                    onClick={() => setSetup({ ...setup, brush: p })}
                    className={`grid size-10 place-items-center rounded-[var(--radius-sm)] border ${setup.brush === p ? "border-[var(--accent)] bg-panel-2" : "border-line"}`}
                  >
                    {p === "x" ? (
                      <span aria-hidden className="text-lg">
                        ⌫
                      </span>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element -- tiny static SVG
                      <img
                        alt=""
                        src={`/pieces/cburnett/${p === p.toUpperCase() ? "w" : "b"}${p.toUpperCase()}.svg`}
                        width={32}
                        height={32}
                      />
                    )}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <label className="flex items-center gap-2">
                  Side to move
                  <select
                    value={setup.turn}
                    onChange={(e) => setSetup({ ...setup, turn: e.target.value as Color })}
                    className="rounded-[var(--radius-sm)] border border-line bg-panel-2 px-2 py-1"
                  >
                    <option value="w">White</option>
                    <option value="b">Black</option>
                  </select>
                </label>
                <button
                  type="button"
                  className={btn}
                  onClick={() => setSetup({ ...setup, map: piecesOf(START_FEN) })}
                >
                  Start position
                </button>
                <button
                  type="button"
                  className={btn}
                  onClick={() => setSetup({ ...setup, map: {} })}
                >
                  Clear
                </button>
                <button
                  type="button"
                  className="ml-auto rounded-[var(--radius-sm)] bg-accent px-3 py-1.5 text-sm font-medium text-[var(--accent-fg)]"
                  onClick={() => {
                    try {
                      const f = validateFen(fenFromMap(setup.map, setup.turn));
                      setLine({ startFen: f, moves: [], headers: {} });
                      setPos(0);
                      setSetup(null);
                      setError(undefined);
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  {line.moves.length
                    ? `Done (clears ${line.moves.length} move${line.moves.length === 1 ? "" : "s"})`
                    : "Done"}
                </button>
                <button type="button" className={btn} onClick={() => setSetup(null)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={btn}
                onClick={() => go(pos - 1)}
                disabled={pos === 0}
                aria-label="Undo / previous move"
              >
                ◀
              </button>
              <button
                type="button"
                className={btn}
                onClick={() => go(pos + 1)}
                disabled={pos >= line.moves.length}
                aria-label="Next move"
              >
                ▶
              </button>
              <button
                type="button"
                className={btn}
                onClick={() => setOrientation(orientation === "w" ? "b" : "w")}
              >
                Flip
              </button>
              <button
                type="button"
                className={btn}
                onClick={() => {
                  setLine({ startFen: START_FEN, moves: [], headers: {} });
                  setPos(0);
                }}
              >
                Reset
              </button>
              <button
                type="button"
                className={btn}
                onClick={() =>
                  setSetup({ map: piecesOf(chess.fen()), turn: chess.turn(), brush: "P" })
                }
              >
                Set up position
              </button>
            </div>
          )}
          <label className="mt-3 flex flex-col gap-1 text-xs text-fg-dim">
            FEN
            <input
              readOnly
              value={fen}
              onFocus={(e) => e.currentTarget.select()}
              className="rounded-[var(--radius-sm)] border border-line bg-panel px-2 py-1.5 font-mono text-xs text-fg"
            />
          </label>
        </section>

        <div className="flex min-w-0 flex-col gap-4">
          <section
            aria-labelledby="import-h"
            className="rounded-[var(--radius-lg)] border border-line bg-panel p-4"
          >
            <h2 id="import-h" className="font-display mb-2 font-semibold">
              Import
            </h2>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={async (e) => {
                e.preventDefault();
                const f = e.dataTransfer.files[0];
                if (f) await loadFile(f);
              }}
              rows={5}
              aria-label="PGN or FEN"
              placeholder="Paste a PGN or FEN here, or drop a .pgn file"
              className="w-full resize-y rounded-[var(--radius-sm)] border border-line bg-panel-2 p-2 font-mono text-xs placeholder:text-fg-faint"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => loadText(input)}
                className="rounded-[var(--radius-sm)] bg-accent px-3 py-1.5 text-sm font-medium text-[var(--accent-fg)]"
              >
                Load
              </button>
              <label
                className={`${btn} cursor-pointer focus-within:outline-2 focus-within:outline-[var(--focus)]`}
              >
                Upload .pgn
                <input
                  type="file"
                  accept=".pgn,application/x-chess-pgn,text/plain"
                  className="sr-only"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) await loadFile(f);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            {error && (
              <p role="alert" className="mt-2 text-sm text-[var(--danger)]">
                {error}
              </p>
            )}
            {choices && (
              <div className="mt-3">
                <p className="mb-1 text-sm text-fg-dim">
                  {total} games found
                  {total > MAX_CHOICES ? ` (showing the first ${MAX_CHOICES})` : ""} — pick one:
                </p>
                <ul className="max-h-56 divide-y divide-line overflow-y-auto rounded-[var(--radius-sm)] border border-line">
                  {choices.map((g, i) => {
                    const h = parseHeaders(g);
                    return (
                      <li key={i}>
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              loadPgn(g);
                            } catch (e) {
                              setError((e as Error).message);
                            }
                          }}
                          className="w-full px-3 py-2 text-left text-sm hover:bg-panel-2"
                        >
                          {h.White ?? "?"} – {h.Black ?? "?"}{" "}
                          <span className="text-fg-dim">
                            {h.Result ?? ""} {h.Date ?? ""}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>

          <EnginePanel fen={setup ? null : fen} orientation={orientation} />

          <section
            aria-labelledby="moves-h"
            className="rounded-[var(--radius-lg)] border border-line bg-panel p-4"
          >
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 id="moves-h" className="font-display font-semibold">
                Moves
              </h2>
              <button
                type="button"
                onClick={runReview}
                disabled={busy || line.moves.length === 0}
                className="rounded-[var(--radius-sm)] bg-accent px-3 py-1.5 text-sm font-medium text-[var(--accent-fg)] disabled:opacity-40"
              >
                {busy ? "Opening…" : "Run full review"}
              </button>
            </div>
            {line.moves.length === 0 ? (
              <p className="text-sm text-fg-dim">
                No moves yet. Play on the board or import a game.
              </p>
            ) : (
              <ol className="flex flex-wrap gap-x-1 gap-y-0.5 font-mono text-sm">
                {line.moves.map((m, i) => {
                  const startBlack = line.startFen.split(" ")[1] === "b";
                  const ply = i + (startBlack ? 1 : 0);
                  const no = Math.floor(ply / 2) + Number(line.startFen.split(" ")[5] ?? 1);
                  return (
                    <li key={i} className="flex items-center">
                      {(ply % 2 === 0 || i === 0) && (
                        <span className="mr-1 text-fg-faint">
                          {no}
                          {ply % 2 ? "…" : "."}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => go(i + 1)}
                        aria-current={pos === i + 1 || undefined}
                        className={`rounded px-1 ${pos === i + 1 ? "bg-accent text-[var(--accent-fg)]" : "hover:bg-panel-2"}`}
                      >
                        {m}
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
