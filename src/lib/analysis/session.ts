"use client";
// Review page data flow: game (Dexie → chess.com) → evals (cache → engine, progressive) → review.
// Cached reviews/evals are found by gameId + settings without spawning the engine.
import { useCallback, useEffect, useRef, useState } from "react";
import { chesscom, ChesscomError } from "@/lib/chesscom";
import { CLASSIFIER_VERSION, DEFAULT_MULTIPV, PRESETS } from "@/lib/core/config";
import { evalSettingsHash } from "@/lib/core/keys";
import { parsePgn } from "@/lib/core/pgn";
import type { EngineSettings, GameReview, ParsedGame, PositionEval } from "@/lib/core/types";
import { db } from "@/lib/db";
import { getOrAnalyzeEvals } from "./evals";
import { getOrBuildReview, loadOpenings } from "./review";
import { useSettings } from "@/lib/settings";

export type SessionStatus = "loading" | "analyzing" | "done" | "cancelled" | "error";

export interface ReviewSession {
  status: SessionStatus;
  game?: ParsedGame;
  /** Position evals as they arrive (index = position 0..n). */
  evals: (PositionEval | undefined)[];
  review?: GameReview;
  progress: { done: number; total: number; startedAt: number };
  error?: string;
  /** Retry attempt while waiting for chess.com to publish a just-finished game. */
  waiting?: number;
  /**
   * The review shown was made at other engine settings (eval settings hash, e.g. "d16-m2"):
   * a saved review is never thrown away just because the settings changed since.
   */
  otherSettings?: string;
  cancel: () => void;
  restart: () => void;
  /** Analyse again at the current settings (ignores a review made at other settings). */
  reanalyze: () => void;
}

export const DEFAULT_SETTINGS: EngineSettings = {
  depth: PRESETS.standard.depth,
  multipv: DEFAULT_MULTIPV,
};

/** Archive lag after a game ends (spec §10.4): retry at these delays, about 2 minutes in all. */
export const EXT_RETRY_MS = [2000, 4000, 8000, 15000, 30000, 30000, 30000];

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((res, rej) => {
    if (signal?.aborted) return rej(signal.reason);
    const t = setTimeout(res, ms);
    signal?.addEventListener("abort", () => (clearTimeout(t), rej(signal.reason)), { once: true });
  });

async function loadGame(
  id: string,
  user?: string,
  endTime?: number,
  signal?: AbortSignal,
  ext?: { fallbackPgn?: () => string | undefined; onWaiting?: (attempt: number) => void },
) {
  const database = db();
  const row = await database.games.get(id);
  if (row) return row.game;
  if (!user) throw new Error("This game isn't saved on this device. Open it from your games list.");
  // Opened by the extension right after the game ended: the public archive can lag, so keep
  // looking (fresh, last two months only: ≤ 3 requests a try). A failed try (429, offline) is
  // just another miss; the move-list fallback below still applies.
  const attempt = (opts: Parameters<typeof chesscom.findGame>[2]) =>
    ext
      ? chesscom.findGame(user, id, opts, signal).catch((e: unknown) => {
          // Waiting can't fix a bad username; only network trouble and rate limits are misses.
          const bad = e instanceof ChesscomError && /not-found|invalid-username/.test(e.code);
          if (signal?.aborted || bad) throw e;
          return null;
        })
      : chesscom.findGame(user, id, opts, signal);
  let summary = await attempt({ endTime, fresh: !!ext, maxMonths: ext ? 2 : undefined });
  for (let i = 0; !summary && ext && i < EXT_RETRY_MS.length; i++) {
    ext.onWaiting?.(i + 1);
    await sleep(EXT_RETRY_MS[i], signal);
    summary = await attempt({ endTime, fresh: true, maxMonths: 2 });
  }
  const pgn = summary ? undefined : ext?.fallbackPgn?.();
  if (pgn) {
    // Last resort: the move list the extension read from the finished game (no clocks). It comes
    // from a URL anyone can craft, so it is never saved as this game and its review is cached
    // under a separate id: the archive copy always wins on the next open.
    return parsePgn(pgn, { source: "dom", id: `${id}~dom` });
  }
  if (!summary) throw new Error("Game not found in this player's recent archives.");
  const game = parsePgn(summary.pgn, { source: "chesscom", id: summary.id, url: summary.url });
  await database.games.put({
    id,
    game,
    summary,
    username: user.toLowerCase(),
    endTime: summary.endTime,
    addedAt: Date.now(),
  });
  return game;
}

/** Newest cached row for this game whose key ends with `suffix` (any engine build). */
async function cachedBySuffix<T extends { key: string; createdAt: number }>(
  rows: T[],
  suffix: string,
): Promise<T | undefined> {
  return rows.filter((r) => r.key.endsWith(suffix)).sort((a, b) => b.createdAt - a.createdAt)[0];
}

export function useReviewSession(
  gameId: string,
  opts: {
    user?: string;
    endTime?: number;
    settings?: EngineSettings;
    focus?: () => number;
    /** Opened by the browser extension right after the game ended (archive may lag). */
    fromExtension?: boolean;
    /** Move list read by the extension (URL fragment), used if the archive never shows the game. */
    fallbackPgn?: () => string | undefined;
  },
): ReviewSession {
  const settings = opts.settings ?? DEFAULT_SETTINGS;
  const [state, setState] = useState<Omit<ReviewSession, "cancel" | "restart" | "reanalyze">>({
    status: "loading",
    evals: [],
    progress: { done: 0, total: 0, startedAt: 0 },
  });
  const [run, setRun] = useState(0);
  const forceRef = useRef(false);
  const acRef = useRef<AbortController | null>(null);
  const focusRef = useRef(opts.focus);
  useEffect(() => {
    focusRef.current = opts.focus;
  });
  const { user, endTime, fromExtension, fallbackPgn } = opts;
  const settingsKey = evalSettingsHash(settings);

  useEffect(() => {
    const ac = new AbortController();
    acRef.current = ac;
    // One-shot: "Re-analyse" skips a review made at other settings for this run only.
    // ponytail: in dev StrictMode the doubled effect consumes it on the first pass.
    const force = forceRef.current;
    forceRef.current = false;
    // A newer run (gameId/settings change, restart, unmount) supersedes this one: it must not
    // write state any more. A user Cancel aborts without superseding → status "cancelled".
    let superseded = false;
    const update: typeof setState = (v) => {
      if (!superseded) setState(v);
    };
    const database = db();
    // Batch progress into one render per frame (avoid a render storm per position).
    let pending: PositionEval[] = [];
    let raf = 0;
    const flush = () => {
      raf = 0;
      const batch = pending;
      pending = [];
      if (ac.signal.aborted) return; // callback: never throw from rAF
      update((s) => {
        const evals = s.evals.slice();
        for (const pe of batch) evals[pe.ply] = pe;
        return { ...s, evals, progress: { ...s.progress, done: evals.filter(Boolean).length } };
      });
    };

    (async () => {
      update({ status: "loading", evals: [], progress: { done: 0, total: 0, startedAt: 0 } });
      const game = await loadGame(
        gameId,
        user,
        endTime,
        ac.signal,
        fromExtension
          ? { fallbackPgn, onWaiting: (waiting) => update((s) => ({ ...s, waiting })) }
          : undefined,
      );
      ac.signal.throwIfAborted(); // → catch: "cancelled" (user) or silent (superseded)
      const total = game.plies.length + 1;
      update((s) => ({
        ...s,
        game,
        waiting: undefined,
        progress: { done: 0, total, startedAt: Date.now() },
      }));
      const openings = loadOpenings();

      // 1) cached review for these settings + classifier (with its evals) → done, no engine.
      // game.id, not the route id: a move-list fallback game is cached as "<id>~dom".
      const reviews = await database.reviews.where("gameId").equals(game.id).toArray();
      const rHit = await cachedBySuffix(reviews, `|${settingsKey}|c${CLASSIFIER_VERSION}`);
      // Evals row shares the review key minus its "|c<version>" suffix (bar + arrows need it).
      const rEvals = rHit
        ? await database.evals.get(rHit.key.slice(0, rHit.key.lastIndexOf("|")))
        : undefined;
      ac.signal.throwIfAborted(); // → catch: "cancelled" (user) or silent (superseded)
      if (rHit && rEvals?.evals.length === total) {
        update((s) => ({
          ...s,
          status: "done",
          review: rHit.review,
          evals: rEvals.evals,
          otherSettings: undefined,
          progress: { ...s.progress, done: total },
        }));
        return;
      }
      // 1b) a finished review at other settings (e.g. made before the settings changed): show
      // it instead of re-running the engine, unless the user asked to re-analyse.
      if (!force) {
        const others = reviews
          .filter((r) => r.key.endsWith(`|c${CLASSIFIER_VERSION}`))
          .sort((a, b) => b.createdAt - a.createdAt);
        for (const r of others) {
          const ev = await database.evals.get(r.key.slice(0, r.key.lastIndexOf("|")));
          if (ev?.evals.length !== total) continue;
          ac.signal.throwIfAborted();
          update((s) => ({
            ...s,
            status: "done",
            review: r.review,
            evals: ev.evals,
            otherSettings: r.key.split("|")[2],
            progress: { ...s.progress, done: total },
          }));
          return;
        }
      }
      // 2) cached evals → re-classify, no engine.
      const evalRows = await database.evals.where("gameId").equals(game.id).toArray();
      const eHit = await cachedBySuffix(
        evalRows.filter((r) => r.evals.length === total),
        `|${settingsKey}`,
      );
      ac.signal.throwIfAborted(); // → catch: "cancelled" (user) or silent (superseded)

      let evals: PositionEval[];
      let engineName: string;
      if (eHit) {
        evals = eHit.evals;
        engineName = eHit.key.split("|")[1];
      } else {
        update((s) => ({ ...s, status: "analyzing" }));
        const { getPool } = await import("@/lib/engine");
        const prefs = useSettings.getState();
        const res = await getOrAnalyzeEvals(
          database,
          getPool(prefs.poolSize || undefined, prefs.hashMb),
          game,
          settings,
          {
            signal: ac.signal,
            focus: focusRef.current ? () => focusRef.current!() : undefined,
            onProgress: (_d, _t, pe) => {
              if (ac.signal.aborted) return; // callback: the engine run rejects on its own
              pending.push(pe);
              raf ||= requestAnimationFrame(flush);
            },
          },
        );
        evals = res.evals;
        engineName = res.engineName;
      }
      ac.signal.throwIfAborted(); // → catch: "cancelled" (user) or silent (superseded)
      const review = await getOrBuildReview(
        database,
        game,
        evals,
        engineName,
        settings,
        await openings,
      );
      ac.signal.throwIfAborted(); // → catch: "cancelled" (user) or silent (superseded)
      update((s) => ({
        ...s,
        status: "done",
        evals,
        review,
        otherSettings: undefined,
        progress: { ...s.progress, done: total },
      }));
    })().catch((e: Error) => {
      if (ac.signal.aborted || e.name === "AbortError") {
        update((s) => (s.status === "done" ? s : { ...s, status: "cancelled" }));
        return;
      }
      update((s) => ({ ...s, status: "error", error: e.message }));
    });

    return () => {
      superseded = true;
      ac.abort();
      cancelAnimationFrame(raf);
    };
    // settings object identity changes each render; settingsKey captures what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, user, endTime, settingsKey, run, fromExtension]);

  const cancel = useCallback(() => acRef.current?.abort(), []);
  const restart = useCallback(() => setRun((r) => r + 1), []);
  const reanalyze = useCallback(() => {
    forceRef.current = true;
    setRun((r) => r + 1);
  }, []);
  return { ...state, cancel, restart, reanalyze };
}
