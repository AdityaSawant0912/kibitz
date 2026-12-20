"use client";
// Batch analysis queue (spec §8.3): one game at a time using the whole pool; state lives in
// IndexedDB (`queue` table) so it survives reloads; pause/resume; global indicator via zustand.
import { create } from "zustand";
import { parsePgn } from "@/lib/core/pgn";
import type { GameSummary } from "@/lib/core/types";
import { db, type QueueRow } from "@/lib/db";
import { engineSettings, useSettings } from "@/lib/settings";
import { getOrAnalyzeEvals } from "./evals";
import { getOrBuildReview, loadOpenings } from "./review";

interface QueueState {
  rows: QueueRow[];
  paused: boolean;
  current?: { gameId: string; done: number; total: number };
}

export const useQueue = create<QueueState>(() => ({ rows: [], paused: false }));

let running = false;
let ac: AbortController | null = null;

async function refresh() {
  const rows = await db().queue.orderBy("addedAt").toArray();
  useQueue.setState({ rows });
  return rows;
}

/** Call once on app start: a reload mid-run leaves rows "running" → back to pending. */
export async function restoreQueue() {
  await db().queue.where("status").equals("running").modify({ status: "pending" });
  const paused = localStorage.getItem("kibitz.queue.paused") === "1";
  useQueue.setState({ paused });
  const rows = await refresh();
  if (!paused && rows.some((r) => r.status === "pending")) void drain();
}

export async function enqueue(games: GameSummary[], username: string) {
  const database = db();
  const queued = new Set((await database.queue.toArray()).map((r) => r.gameId));
  const now = Date.now();
  await database.transaction("rw", database.queue, database.games, async () => {
    for (const [i, g] of games.entries()) {
      if (g.rules !== "chess" || queued.has(g.id)) continue;
      if (!(await database.games.get(g.id))) {
        try {
          const game = parsePgn(g.pgn, { source: "chesscom", id: g.id, url: g.url });
          await database.games.put({
            id: g.id,
            game,
            summary: g,
            username: username.toLowerCase(),
            endTime: g.endTime,
            addedAt: now,
          });
        } catch {
          continue; // unparseable PGN: skip rather than poison the queue
        }
      }
      await database.queue.add({
        gameId: g.id,
        username: username.toLowerCase(),
        status: "pending",
        addedAt: now + i,
      });
    }
  });
  await refresh();
  if (!useQueue.getState().paused) void drain();
}

export function pauseQueue() {
  localStorage.setItem("kibitz.queue.paused", "1");
  useQueue.setState({ paused: true });
  ac?.abort();
}

export function resumeQueue() {
  localStorage.removeItem("kibitz.queue.paused");
  useQueue.setState({ paused: false });
  void drain();
}

export async function clearFinished() {
  await db().queue.where("status").anyOf("done", "error").delete();
  await refresh();
}

export async function clearQueue() {
  ac?.abort();
  await db().queue.clear();
  await refresh();
}

async function drain() {
  if (running) return;
  running = true;
  const database = db();
  try {
    const { getPool } = await import("@/lib/engine");
    const openings = await loadOpenings();
    for (;;) {
      if (useQueue.getState().paused) break;
      const row = await database.queue
        .where("status")
        .equals("pending")
        .sortBy("addedAt")
        .then((r) => r[0]);
      if (!row) break;
      await database.queue.update(row.id!, { status: "running" });
      await refresh();
      ac = new AbortController();
      try {
        const gameRow = await database.games.get(row.gameId);
        if (!gameRow) throw new Error("Game data missing");
        const s = useSettings.getState();
        const settings = engineSettings(s);
        const pool = getPool(s.poolSize || undefined, s.hashMb);
        const total = gameRow.game.plies.length + 1;
        useQueue.setState({ current: { gameId: row.gameId, done: 0, total } });
        const { evals, engineName } = await getOrAnalyzeEvals(
          database,
          pool,
          gameRow.game,
          settings,
          {
            signal: ac.signal,
            onProgress: (done) =>
              useQueue.setState({ current: { gameId: row.gameId, done, total } }),
          },
        );
        await getOrBuildReview(database, gameRow.game, evals, engineName, settings, openings);
        await database.queue.update(row.id!, { status: "done" });
      } catch (e) {
        if (ac.signal.aborted) {
          await database.queue.update(row.id!, { status: "pending" }); // paused / cleared mid-game
          break;
        }
        await database.queue.update(row.id!, { status: "error", error: (e as Error).message });
      } finally {
        useQueue.setState({ current: undefined });
        await refresh();
      }
    }
  } finally {
    running = false;
    ac = null;
  }
}
