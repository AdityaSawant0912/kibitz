"use client";

import { parseGameUrl } from "@/lib/core/pgn";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import { Board, slidesFor, type Arrow, type Slide } from "@/components/board/Board";
import { EngineCard, EngineLines, EngineStatus } from "@/components/analyze/EnginePanel";
import { piecesOf, PromotionPicker, SquareOverlay } from "@/components/analyze/SquareOverlay";
import { useLiveEngine } from "@/components/analyze/useLiveEngine";
import { useMoveInput } from "@/components/analyze/useMoveInput";
import { toPgn } from "@/lib/core/pgn";
import { track } from "@/lib/analytics";
import { LABEL_META, LabelGlyph } from "@/components/labels/LabelGlyph";
import { Captured } from "@/components/review/Captured";
import { EvalBar } from "@/components/review/EvalBar";
import { EvalGraph } from "@/components/review/EvalGraph";
import { KeyMoments } from "@/components/review/KeyMoments";
import { MoveList } from "@/components/review/MoveList";
import { ProgressPill } from "@/components/review/ProgressPill";
import { Summary } from "@/components/review/Summary";
import { TimeChart } from "@/components/review/TimeChart";
import { evalText, fmtClock, moveNo, whiteWin } from "@/components/review/format";
import { useReviewSession } from "@/lib/analysis/session";
import { engineSettings, useSettings } from "@/lib/settings";
import { playMoveSound, playSound } from "@/lib/sound";
import { materialBalance } from "@/lib/core/sacrifice";
import type { Color, ParsedGame } from "@/lib/core/types";
import { evalSettingsHash } from "@/lib/core/keys";

type Tab = "summary" | "moves" | "moments" | "time";
const TABS: { id: Tab; name: string }[] = [
  { id: "summary", name: "Summary" },
  { id: "moves", name: "Moves" },
  { id: "moments", name: "Key moments" },
  { id: "time", name: "Time" },
];

function clockAt(game: ParsedGame, pos: number, color: Color): number | undefined {
  for (let i = pos - 1; i >= 0; i--)
    if ((i % 2 === 0) === (color === "w")) return game.plies[i].clockMs;
  return undefined;
}

const uciSquares = (uci?: string) =>
  uci ? { from: uci.slice(0, 2), to: uci.slice(2, 4) } : undefined;

/** PGN the extension put in the URL fragment (never sent to a server). */
function readHashPgn(): string | undefined {
  const m = location.hash.match(/^#pgn=([\s\S]+)$/);
  if (!m) return undefined;
  try {
    const pgn = decodeURIComponent(m[1]);
    return pgn.length <= 64 * 1024 ? pgn : undefined; // oversize: ignore, never truncate
  } catch {
    return undefined;
  }
}

/** "d16-m2" → "depth 16 · 2 lines"; "t500-m2" → "0.5 s a move · 2 lines". */
function settingsText(hash: string): string {
  const m = hash.match(/^(?:d(\d+)|t(\d+))-m(\d)$/);
  if (!m) return hash;
  const search = m[1] ? `depth ${m[1]}` : `${Number(m[2]) / 1000} s a move`;
  return `${search} · ${m[3]} lines`;
}

/** Your own line from game position `base`: SAN moves, `at` of them shown (0 = the base). */
interface Variation {
  base: number;
  moves: string[];
  at: number;
}

/** Verbose moves of a SAN line played from `fen` (stops at the first illegal one). */
function playLine(fen: string, sans: string[]) {
  const c = new Chess(fen);
  const out = [];
  for (const san of sans) {
    try {
      out.push(c.move(san));
    } catch {
      break;
    }
  }
  return { chess: c, moves: out };
}

export function ReviewView() {
  const { gameId } = useParams<{ gameId: string }>();
  const search = useSearchParams();
  const user = search.get("u") ?? undefined;
  const endTime = Number(search.get("t")) || undefined;

  // Page chrome for globals.css. An effect, not a :has() selector: Next keeps this page mounted
  // but hidden after navigation, and only effects are undone then.
  useLayoutEffect(() => {
    document.body.dataset.review = "";
    return () => {
      delete document.body.dataset.review;
    };
  }, []);

  const [pos, setPos] = useState(0);
  const posRef = useRef(0);
  useEffect(() => {
    posRef.current = pos;
  }, [pos]);
  const focus = useCallback(() => posRef.current, []);
  const prefs = useSettings();
  const settings = engineSettings(prefs);
  const fromExtension = search.get("src") === "ext";
  const s = useReviewSession(gameId, {
    user,
    endTime,
    focus,
    settings,
    fromExtension,
    fallbackPgn: readHashPgn,
  });
  const headingRef = useRef<HTMLHeadingElement>(null);
  /** Controls that unmount on activation hand focus to the page heading. */
  const refocus = () => setTimeout(() => headingRef.current?.focus(), 0);
  const { game, review } = s;
  const n = game?.plies.length ?? 0;

  const [flipped, setFlipped] = useState<boolean | null>(null);
  const [showAlt, setShowAlt] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [tab, setTab] = useState<Tab>("summary");
  const [slides, setSlides] = useState<Slide[]>([]);
  /** Summary is the landing tab; the first step forward switches to Moves (once). */
  const autoTab = useRef(false);
  const [vari, setVari] = useState<Variation | null>(null);
  const variRef = useRef<Variation | null>(null);
  useEffect(() => {
    variRef.current = vari;
  }, [vari]);
  /** A piece drag happened: the board's swipe-to-step must ignore that pointer. */
  const dragged = useRef(false);
  const [copied, setCopied] = useState<"pgn" | "fen">();

  const userIsBlack = !!user && game?.black.name.toLowerCase() === user.toLowerCase();
  const orientation: Color = (flipped ?? userIsBlack) ? "b" : "w";
  const plies = game?.plies;
  const go = useCallback(
    (p: number) => {
      const cur = posRef.current;
      const next = Math.max(0, Math.min(n, p));
      // One step: animate and play that move's sound. Jumps just redraw.
      if (next === cur + 1 && plies?.[cur]) {
        setSlides(slidesFor(plies[cur].uci, plies[cur].san));
        playMoveSound(plies[cur].san);
        if (!autoTab.current) {
          autoTab.current = true;
          setTab((t) => (t === "summary" ? "moves" : t));
        }
      } else if (next === cur - 1 && plies?.[next]) {
        setSlides(slidesFor(plies[next].uci, plies[next].san, true));
        playSound("move");
      } else setSlides([]);
      setVari(null); // any game navigation leaves your own line
      setPos(next);
      if (next >= n) setPlaying(false); // reaching the end disarms autoplay
    },
    [n, plies, setPos, setPlaying, setSlides, setTab, setVari],
  );
  const baseFen = useCallback(
    (base: number) => (base > 0 ? plies![base - 1].fenAfter : game!.initialFen),
    [plies, game],
  );
  /** Step inside your own line; stepping back from its first move returns to the game. */
  const stepVar = useCallback(
    (d: number) => {
      const v = variRef.current;
      if (!v) return;
      const at = v.at + d;
      if (at < 0) {
        setVari(null);
        setSlides([]);
        return;
      }
      if (at > v.moves.length) return;
      const mv = playLine(baseFen(v.base), v.moves).moves[d > 0 ? v.at : at];
      if (mv) {
        setSlides(slidesFor(mv.from + mv.to, mv.san, d < 0));
        if (d > 0) playMoveSound(mv.san);
        else playSound("move");
      }
      setVari({ ...v, at });
    },
    [baseFen, setVari, setSlides],
  );
  const isPlaying = playing && pos < n;

  // Autoplay
  useEffect(() => {
    if (!isPlaying) return;
    const t = setTimeout(() => {
      go(pos + 1);
      if (pos + 1 >= n) setPlaying(false); // stop at the end so ← doesn't resume
    }, 900);
    return () => clearTimeout(t);
  }, [isPlaying, pos, n, go]);

  // Keyboard (spec R22)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        t.closest("input, textarea, select, [contenteditable]")
      )
        return;
      const moments = review?.keyMoments.map((k) => k.ply + 1) ?? [];
      const keys: Record<string, () => void> = {
        ArrowLeft: () => (variRef.current ? stepVar(-1) : go(posRef.current - 1)),
        ArrowRight: () => (variRef.current ? stepVar(1) : go(posRef.current + 1)),
        Home: () => go(0),
        End: () => go(n),
        f: () => setFlipped(orientation === "w"),
        " ": () => setPlaying((p) => (posRef.current < n ? !p : false)),
        j: () => {
          const next = moments.find((m) => m > posRef.current);
          if (next !== undefined) go(next);
        },
        k: () => {
          const prev = [...moments].reverse().find((m) => m < posRef.current);
          if (prev !== undefined) go(prev);
        },
      };
      const fn = keys[e.key] ?? keys[e.key.toLowerCase()];
      if (!fn) return;
      // Let focused buttons keep Space/Enter semantics.
      if (e.key === " " && t.closest("button, a")) return;
      e.preventDefault();
      fn();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, stepVar, n, orientation, review]);

  // Swipe on the board (mobile)
  const swipe = useRef<number | null>(null);

  const winPcts = useMemo(
    () =>
      review?.winPcts ??
      Array.from({ length: n + 1 }, (_, i) => (s.evals[i] ? whiteWin(s.evals[i]) : undefined)),
    [review, s.evals, n],
  );

  const gameMoves = useMemo(
    () =>
      game
        ? playLine(
            game.initialFen,
            game.plies.map((p) => p.san),
          ).moves
        : [],
    [game],
  );
  const ply = plies?.[pos - 1];
  const line = vari ? playLine(baseFen(vari.base), vari.moves.slice(0, vari.at)) : null;
  const lineLast = line?.moves.at(-1);
  const fen = line?.chess.fen() ?? ply?.fenAfter ?? game?.initialFen ?? null;
  /** Your move on the board: follows the game (or your line) if it matches, else branches. */
  const moveInput = useMoveInput(fen, (mv, dropped) => {
    const inGame = !vari && plies?.[pos]?.san === mv.san;
    if (inGame || (vari && vari.moves[vari.at] === mv.san)) {
      if (inGame) go(pos + 1);
      else stepVar(1);
      if (dropped) setSlides([]);
      return;
    }
    if (!vari) track("line.start", { ply: pos });
    const moves = vari ? [...vari.moves.slice(0, vari.at), mv.san] : [mv.san];
    setVari({ base: vari?.base ?? pos, moves, at: moves.length });
    setSlides(dropped ? [] : slidesFor(mv.from + mv.to, mv.san));
    setPlaying(false);
    playMoveSound(mv.san);
  });

  // Always on, but only once a finished game is loaded.
  const live = useLiveEngine(fen, fen !== null);

  if (s.status === "error")
    return (
      <main id="main" className="mx-auto max-w-xl flex-1 p-8">
        <h1 ref={headingRef} tabIndex={-1} className="font-display mb-2 text-2xl font-bold">
          Couldn&apos;t open this game
        </h1>
        <p role="alert" className="mb-4 text-fg-dim">
          {s.error}
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => {
              s.restart();
              refocus();
            }}
            className="rounded-[var(--radius-sm)] bg-accent px-4 py-2 font-medium text-[var(--accent-fg)]"
          >
            Try again
          </button>
          <Link href="/games" className="rounded-[var(--radius-sm)] border border-line px-4 py-2">
            Back to games
          </Link>
        </div>
      </main>
    );

  if (!game || !fen)
    return (
      <main id="main" className="mx-auto w-full max-w-[1400px] flex-1 p-4 lg:p-6" aria-busy="true">
        <h1 ref={headingRef} tabIndex={-1} className="sr-only">
          Loading game…
        </h1>
        {s.waiting && (
          <p role="status" className="mb-4 text-sm text-fg-dim">
            Waiting for chess.com to publish this game (it can take a minute after the game ends)…
            attempt {s.waiting}
          </p>
        )}
        <div className="mb-4 h-10 w-80 max-w-full animate-pulse rounded bg-panel" />
        <div className="grid gap-4 min-[1100px]:grid-cols-[minmax(0,752px)_minmax(380px,1fr)]">
          <div className="aspect-square w-full max-w-[min(80vh,720px)] animate-pulse rounded bg-panel" />
          <div className="h-96 animate-pulse rounded bg-panel" />
        </div>
      </main>
    );

  const posEval = s.evals[pos];
  // Eval bar: the live engine, or the game's own analysis while that is still the deeper one.
  const saved = vari?.at ? undefined : posEval;
  const liveDepth = live.current?.lines[0]?.depth ?? 0;
  const barEval =
    saved && (saved.terminal || (saved.lines[0]?.depth ?? 0) > liveDepth) ? saved : live.current;
  const move = review?.moves[pos - 1];
  const copy = async (what: "pgn" | "fen") => {
    try {
      await navigator.clipboard.writeText(what === "pgn" ? toPgn(game) : fen);
      setCopied(what);
      track(`${what}.copy`, { page: "review" });
      setTimeout(() => setCopied(undefined), 1500);
    } catch {
      // clipboard blocked (permissions / insecure context): nothing to do
    }
  };
  const bestLine = posEval?.lines[0];
  const altLine = posEval?.lines[1];
  const arrows: Arrow[] = [];
  if (!vari && pos < n && bestLine?.pv[0])
    arrows.push({ ...uciSquares(bestLine.pv[0])!, kind: "best" });
  if (!vari && showAlt && pos < n && altLine?.pv[0])
    arrows.push({ ...uciSquares(altLine.pv[0])!, kind: "alt" });
  const topColor: Color = orientation === "w" ? "b" : "w";
  const player = (c: Color) => (c === "w" ? game.white : game.black);
  const resultFor = (c: Color) =>
    game.result === "1/2-1/2"
      ? "½"
      : game.result === "*"
        ? ""
        : (game.result === "1-0") === (c === "w")
          ? "1"
          : "0";

  /** Moves that led to the position on the board (your own line included). */
  const played = [...gameMoves.slice(0, pos), ...(line?.moves ?? [])];
  const strip = (c: Color) => (
    <div className="@container flex items-center justify-between gap-2 px-1 py-1.5 text-sm">
      <span className="flex min-w-0 items-center gap-2">
        <span
          aria-hidden
          className={`inline-block size-3 shrink-0 rounded-sm border border-line-strong ${c === "w" ? "bg-[var(--eval-white)]" : "bg-[var(--eval-black)]"}`}
        />
        <span className="truncate font-medium">{player(c).name}</span>
        {player(c).rating && (
          <span className="font-mono text-xs text-fg-dim tabular-nums @max-xs:hidden">
            {player(c).rating}
          </span>
        )}
        <span className="font-mono text-xs text-fg-faint">{resultFor(c)}</span>
        <Captured
          by={c}
          pieces={played.flatMap((m) => (m.color === c && m.captured ? [m.captured] : []))}
          lead={materialBalance(fen, c).balance}
        />
      </span>
      <span className="rounded bg-panel-2 px-2 py-0.5 font-mono text-sm tabular-nums">
        {fmtClock(clockAt(game, pos, c)) || "—"}
      </span>
    </div>
  );

  const navBtn =
    "grid size-9 place-items-center rounded-[var(--radius-sm)] border border-line bg-panel text-fg hover:bg-panel-2 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[var(--focus)]";
  const textBtn =
    "h-9 rounded-[var(--radius-sm)] border border-line bg-panel px-3 text-xs text-fg hover:bg-panel-2 focus-visible:outline-2 focus-visible:outline-[var(--focus)]";

  return (
    <main
      id="main"
      className="mx-auto w-full max-w-[1400px] flex-1 p-3 sm:p-4 lg:p-6 frozen:flex frozen:min-h-0 frozen:flex-col frozen:py-3"
    >
      <header className="mb-4 flex frozen:mb-3 flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="font-display text-xl font-bold outline-none sm:text-2xl"
          >
            {game.white.name} <span className="text-fg-faint">vs</span> {game.black.name}
            <span className="ml-3 font-mono text-base text-fg-dim">
              {game.result === "*" ? "" : game.result}
            </span>
          </h1>
          <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-fg-dim">
            {review?.opening?.name && (
              <span>
                <span className="font-mono text-fg-faint">{review.opening.eco}</span>{" "}
                {review.opening.name}
                {review.opening.leftBookAtPly !== undefined && (
                  <> · left book at move {Math.floor(review.opening.leftBookAtPly / 2) + 1}</>
                )}
              </span>
            )}
            {game.timeControl && <span className="font-mono">{game.timeControl}</span>}
            {game.termination && <span>{game.termination}</span>}
            {parseGameUrl(game.url) && (
              <a
                href={game.url}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-line-strong underline-offset-2 hover:text-fg"
              >
                chess.com ↗
              </a>
            )}
          </p>
        </div>
        <div>
          <p role="status" className="sr-only">
            {s.status === "analyzing"
              ? "Analysing game"
              : s.status === "done"
                ? "Analysis complete"
                : s.status === "cancelled"
                  ? "Analysis stopped"
                  : ""}
          </p>
          {s.status === "analyzing" && (
            <ProgressPill
              {...s.progress}
              onCancel={() => {
                s.cancel();
                refocus();
              }}
            />
          )}
          {s.status === "done" && s.otherSettings && (
            <p className="flex flex-wrap items-center gap-2 text-xs text-fg-dim">
              <span>
                Reviewed at {settingsText(s.otherSettings)} (your setting:{" "}
                {settingsText(evalSettingsHash(settings))}).
              </span>
              <button
                type="button"
                onClick={() => {
                  s.reanalyze();
                  track("review.reanalyze");
                  refocus();
                }}
                className="rounded-full border border-line bg-panel px-3 py-1 text-fg hover:bg-panel-2"
              >
                Re-analyse
              </button>
            </p>
          )}
          {s.status === "cancelled" && (
            <button
              type="button"
              onClick={() => {
                s.restart();
                refocus();
              }}
              className="rounded-full border border-line bg-panel px-4 py-1.5 text-sm hover:bg-panel-2"
            >
              Analysis stopped · Resume
            </button>
          )}
        </div>
      </header>

      {/* Frozen: the board is sized from the height left over here (8.75rem = name strips + move
          info), and the side column takes the remaining width. */}
      <div className="frozen:min-h-0 frozen:flex-1 frozen:[container-type:size]">
        <div className="grid grid-cols-1 gap-4 [--board-w:min(calc(100svh-17rem),720px)] min-[1100px]:grid-cols-[minmax(0,calc(var(--board-w)+2rem))_minmax(380px,1fr)] frozen:h-full frozen:grid-rows-[minmax(0,1fr)] frozen:[--board-w:min(calc(100cqh-8.75rem),720px)]">
          <section
            aria-label="Board"
            className="mx-auto w-full max-w-[calc(var(--board-w)+2rem)] min-w-0 max-[1099px]:-order-2"
          >
            {strip(topColor)}
            <div className="grid grid-cols-[22px_1fr] gap-1.5 sm:grid-cols-[26px_1fr] sm:gap-2">
              <EvalBar
                winPct={whiteWin(barEval ?? live.last)}
                text={evalText(barEval)}
                orientation={orientation}
              />
              <div
                className="relative overflow-hidden rounded-[var(--radius-sm)] shadow-[var(--shadow)]"
                onPointerDown={(e) => {
                  swipe.current = e.clientX;
                  dragged.current = false;
                }}
                onPointerUp={(e) => {
                  if (swipe.current === null || dragged.current) return;
                  const dx = e.clientX - swipe.current;
                  swipe.current = null;
                  if (Math.abs(dx) > 40)
                    if (vari) stepVar(dx < 0 ? 1 : -1);
                    else go(pos + (dx < 0 ? 1 : -1));
                }}
              >
                <Board
                  fen={fen}
                  orientation={orientation}
                  coordinates={prefs.coordinates}
                  lastMove={
                    line
                      ? lineLast
                        ? { from: lineLast.from, to: lineLast.to }
                        : undefined
                      : uciSquares(ply?.uci)
                  }
                  slides={slides}
                  hide={moveInput.dragging}
                  arrows={arrows}
                  badge={
                    !vari && move && ply
                      ? { square: ply.uci.slice(2, 4), label: move.label }
                      : undefined
                  }
                  label={
                    lineLast
                      ? `Your line: position after ${lineLast.san}`
                      : ply
                        ? `Position after ${moveNo(ply.index)} ${ply.san}`
                        : "Starting position"
                  }
                />
                <SquareOverlay
                  pieces={piecesOf(fen)}
                  orientation={orientation}
                  {...moveInput.overlay}
                  onDragStart={(sq) => {
                    dragged.current = true;
                    setPlaying(false); // the position must not change under the pointer
                    moveInput.overlay.onDragStart(sq);
                  }}
                />
                {moveInput.promotion && <PromotionPicker {...moveInput.promotion} />}
              </div>
            </div>
            {strip(orientation)}

            <div
              className="mt-2 flex min-h-11 items-center gap-3 rounded-[var(--radius)] border border-line bg-panel px-3 py-2 text-sm"
              aria-live="polite"
              aria-atomic="true"
            >
              {vari ? (
                <>
                  <span className="shrink-0 text-xs font-semibold text-accent">Your line</span>
                  <span className="min-w-0 flex-1 truncate font-mono text-xs">
                    {playLine(baseFen(vari.base), vari.moves).moves.map((m, i) => {
                      const ply = vari.base + i;
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            setSlides([]);
                            setVari({ ...vari, at: i + 1 });
                          }}
                          aria-current={i + 1 === vari.at ? "true" : undefined}
                          className={`mr-1 rounded px-0.5 ${i + 1 === vari.at ? "bg-panel-2 text-fg" : "text-fg-dim hover:text-fg"}`}
                        >
                          {ply % 2 === 0 || i === 0 ? `${moveNo(ply)} ` : ""}
                          {m.san}
                        </button>
                      );
                    })}
                  </span>
                  <button
                    type="button"
                    className={`${textBtn} shrink-0`}
                    onClick={() => {
                      setVari(null);
                      setSlides([]);
                    }}
                  >
                    Back to game
                  </button>
                </>
              ) : move && ply ? (
                <>
                  <LabelGlyph label={move.label} size={22} />
                  <span className="font-mono tabular-nums">
                    {moveNo(ply.index)} {ply.san}
                  </span>
                  <span style={{ color: `var(--label-${move.label})` }} className="font-semibold">
                    {LABEL_META[move.label].name}
                  </span>
                  <span className="font-mono text-xs text-fg-dim tabular-nums">
                    Δ {((move.epAfter - move.epBefore) * 100).toFixed(1)}%
                  </span>
                  {move.bestMoveSan && move.bestMoveSan !== move.san && (
                    <span className="ml-auto text-xs text-fg-dim">
                      best <span className="font-mono text-fg">{move.bestMoveSan}</span>
                    </span>
                  )}
                </>
              ) : ply ? (
                <span className="font-mono text-fg-dim">
                  {moveNo(ply.index)} {ply.san} · analysing…
                </span>
              ) : (
                <span className="text-fg-dim">
                  Start position · use ← → to step through the game
                </span>
              )}
            </div>
          </section>

          {/* One column: dissolves so the controls can sit right under the board. */}
          <div className="contents min-w-0 flex-col gap-4 min-[1100px]:flex frozen:gap-3 frozen:overflow-y-auto">
            <EngineCard live={live} action={<EngineStatus live={live} />}>
              <div className="mt-3">
                <EngineLines live={live} />
              </div>
            </EngineCard>
            <section aria-label="Evaluation graph" className="min-w-0">
              <EvalGraph
                winPcts={winPcts}
                moves={review?.moves}
                phases={review?.phaseBoundaries}
                current={pos}
                onSelect={go}
              />
            </section>
            <section
              aria-label="Review"
              className="flex min-w-0 flex-1 flex-col rounded-[var(--radius-lg)] border border-line bg-panel frozen:min-h-44"
            >
              <div
                role="tablist"
                aria-label="Review panels"
                className="flex border-b border-line px-2"
              >
                {TABS.map((t, i) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    id={`tab-${t.id}`}
                    aria-selected={tab === t.id}
                    aria-controls={`panel-${t.id}`}
                    tabIndex={tab === t.id ? 0 : -1}
                    onClick={() => setTab(t.id)}
                    onKeyDown={(e) => {
                      const idx: Record<string, number> = {
                        ArrowRight: (i + 1) % TABS.length,
                        ArrowLeft: (i + TABS.length - 1) % TABS.length,
                        Home: 0,
                        End: TABS.length - 1,
                      };
                      if (!(e.key in idx)) return;
                      e.preventDefault();
                      e.stopPropagation();
                      const next = TABS[idx[e.key]];
                      setTab(next.id);
                      document.getElementById(`tab-${next.id}`)?.focus();
                    }}
                    className={`-mb-px border-b-2 px-3 py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-[var(--focus)] ${tab === t.id ? "border-[var(--accent)] text-fg" : "border-transparent text-fg-dim hover:text-fg"}`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
              {TABS.map((t) => (
                <div
                  key={t.id}
                  role="tabpanel"
                  id={`panel-${t.id}`}
                  aria-labelledby={`tab-${t.id}`}
                  hidden={tab !== t.id}
                  className="min-h-0 flex-1 overflow-y-auto p-4 min-[1100px]:max-h-[calc(var(--board-w)+6rem)] frozen:max-h-none"
                >
                  {tab !== t.id ? null : t.id === "summary" ? (
                    <Summary review={review} game={game} />
                  ) : t.id === "moves" ? (
                    <MoveList
                      plies={game.plies}
                      moves={review?.moves}
                      current={pos}
                      onSelect={go}
                    />
                  ) : !review ? (
                    <p className="text-sm text-fg-dim">Available when analysis finishes.</p>
                  ) : t.id === "moments" ? (
                    <KeyMoments
                      moments={review.keyMoments}
                      moves={review.moves}
                      current={pos}
                      onSelect={go}
                    />
                  ) : (
                    <TimeChart moves={review.moves} onSelect={go} />
                  )}
                </div>
              ))}
            </section>

            <div className="flex flex-wrap items-center gap-2 max-[1099px]:-order-1">
              <button
                type="button"
                className={navBtn}
                onClick={() => go(0)}
                disabled={pos === 0}
                aria-label="First move (Home)"
              >
                ⏮
              </button>
              <button
                type="button"
                className={navBtn}
                onClick={() => (vari ? stepVar(-1) : go(pos - 1))}
                disabled={!vari && pos === 0}
                aria-label="Previous move (←)"
              >
                ◀
              </button>
              <button
                type="button"
                className={navBtn}
                onClick={() => setPlaying(pos < n && !isPlaying)}
                aria-label="Play / pause (Space)"
                aria-pressed={isPlaying}
              >
                {isPlaying ? "❚❚" : "▶"}
              </button>
              <button
                type="button"
                className={navBtn}
                onClick={() => (vari ? stepVar(1) : go(pos + 1))}
                disabled={vari ? vari.at === vari.moves.length : pos === n}
                aria-label="Next move (→)"
              >
                ▶▶
              </button>
              <button
                type="button"
                className={navBtn}
                onClick={() => go(n)}
                disabled={pos === n}
                aria-label="Last move (End)"
              >
                ⏭
              </button>
              <button
                type="button"
                className={navBtn}
                onClick={() => setFlipped(orientation === "w")}
                aria-label="Flip board (F)"
              >
                ⇅
              </button>
              <button type="button" className={textBtn} onClick={() => copy("pgn")}>
                {copied === "pgn" ? "Copied" : "Copy PGN"}
              </button>
              <button type="button" className={textBtn} onClick={() => copy("fen")}>
                {copied === "fen" ? "Copied" : "Copy FEN"}
              </button>
              <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs text-fg-dim">
                <input
                  type="checkbox"
                  checked={showAlt}
                  onChange={(e) => setShowAlt(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                2nd line
              </label>
            </div>
            <p className="text-xs text-fg-faint">
              Play a move on the board to try your own line. Keys: ← → step · Home/End · F flip ·
              Space play · J/K next/previous key moment
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
