"use client";
// Review page data flow: game (Dexie → chess.com) → evals (cache → engine, progressive) → review.
// Cached reviews/evals are found by gameId + settings without spawning the engine.
import { useCallback, useEffect, useRef, useState } from "react";
import { chesscom } from "@/lib/chesscom";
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
  cancel: () => void;
  restart: () => void;
}

export const DEFAULT_SETTINGS: EngineSettings = {
  depth: PRESETS.standard.depth,
  multipv: DEFAULT_MULTIPV,
};

async function loadGame(id: string, user?: string, endTime?: number, signal?: AbortSignal) {
  const database = db();
  const row = await database.games.get(id);
  if (row) return row.game;
  if (!user) throw new Error("This game isn't saved on this device. Open it from your games list.");
  const summary = await chesscom.findGame(user, id, { endTime }, signal);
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
  opts: { user?: string; endTime?: number; settings?: EngineSettings; focus?: () => number },
): ReviewSession {
  const settings = opts.settings ?? DEFAULT_SETTINGS;
  const [state, setState] = useState<Omit<ReviewSession, "cancel" | "restart">>({
    status: "loading",
    evals: [],
    progress: { done: 0, total: 0, startedAt: 0 },
  });
  const [run, setRun] = useState(0);
  const acRef = useRef<AbortController | null>(null);
  const focusRef = useRef(opts.focus);
  useEffect(() => {
    focusRef.current = opts.focus;
  });
  const { user, endTime } = opts;
  const settingsKey = evalSettingsHash(settings);

  useEffect(() => {
    const ac = new AbortController();
    acRef.current = ac;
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
      ac.signal.throwIfAborted(); // → catch: "cancelled" (user) or silent (superseded)
      update((s) => {
        const evals = s.evals.slice();
        for (const pe of batch) evals[pe.ply] = pe;
        return { ...s, evals, progress: { ...s.progress, done: evals.filter(Boolean).length } };
      });
    };

    (async () => {
      update({ status: "loading", evals: [], progress: { done: 0, total: 0, startedAt: 0 } });
      const game = await loadGame(gameId, user, endTime, ac.signal);
      ac.signal.throwIfAborted(); // → catch: "cancelled" (user) or silent (superseded)
      const total = game.plies.length + 1;
      update((s) => ({ ...s, game, progress: { done: 0, total, startedAt: Date.now() } }));
      const openings = loadOpenings();

      // 1) cached review for these settings + classifier (with its evals) → done, no engine.
      const reviews = await database.reviews.where("gameId").equals(gameId).toArray();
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
          progress: { ...s.progress, done: total },
        }));
        return;
      }
      // 2) cached evals → re-classify, no engine.
      const evalRows = await database.evals.where("gameId").equals(gameId).toArray();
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
              ac.signal.throwIfAborted(); // → catch: "cancelled" (user) or silent (superseded)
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
  }, [gameId, user, endTime, settingsKey, run]);

  const cancel = useCallback(() => acRef.current?.abort(), []);
  const restart = useCallback(() => setRun((r) => r + 1), []);
  return { ...state, cancel, restart };
}
