"use client";
// Batch analysis queue (spec §8.3): one game at a time using the whole pool; state lives in
// IndexedDB (`queue` table) so it survives reloads; pause/resume; global indicator via zustand.
import { parsePgn } from "@/lib/core/pgn";
import type { GameSummary } from "@/lib/core/types";
import { db } from "@/lib/db";
import { engineSettings, useSettings } from "@/lib/settings";
import { getOrAnalyzeEvals } from "./evals";
import { getOrBuildReview, loadOpenings } from "./review";
import { QUEUE_FLAG, useQueue } from "./queue-store";

export { useQueue };

let draining: Promise<void> | null = null;
let ac: AbortController | null = null;

async function refresh() {
  const rows = await db().queue.orderBy("addedAt").toArray();
  useQueue.setState({ rows });
  if (!rows.some((r) => r.status === "pending" || r.status === "running")) {
    // Nothing left: a stale pause must not hold back the next batch.
    localStorage.removeItem("kibitz.queue.paused");
    useQueue.setState({ paused: false });
  }
  if (rows.some((r) => r.status === "pending" || r.status === "running"))
    localStorage.setItem(QUEUE_FLAG, "1");
  else localStorage.removeItem(QUEUE_FLAG);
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
  const now = Date.now();
  // Dedupe inside the transaction so a double click can't queue a game twice.
  await database.transaction("rw", database.queue, database.games, async () => {
    for (const [i, g] of games.entries()) {
      if (g.rules !== "chess") continue;
      const existing = await database.queue.where("gameId").equals(g.id).first();
      if (existing) {
        // A failed game can be queued again (retry); anything else is already handled.
        if (existing.status === "error")
          await database.queue.update(existing.id!, {
            status: "pending",
            error: undefined,
            addedAt: now + i,
          });
        continue;
      }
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
  await draining; // let the aborted game finish unwinding before anything is deleted
  await db().queue.clear();
  await refresh();
}

function drain(): Promise<void> {
  draining ??= drainLoop().finally(() => {
    draining = null;
  });
  return draining;
}

async function drainLoop() {
  const database = db();
  try {
    useQueue.setState({ error: undefined });
    const { getPool } = await import("@/lib/engine");
    const openings = await loadOpenings();
    for (;;) {
      // Controller first, so a pause during the awaits below aborts this game.
      ac = new AbortController();
      if (useQueue.getState().paused) break;
      const row = await database.queue
        .where("status")
        .equals("pending")
        .sortBy("addedAt")
        .then((r) => r[0]);
      if (!row) break;
      await database.queue.update(row.id!, { status: "running" });
      await refresh();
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
  } catch (e) {
    // Engine/openings failed to load: stop and let the user retry via Resume.
    useQueue.setState({ error: (e as Error).message });
    pauseQueue();
  } finally {
    ac = null;
  }
  // Resume may have been pressed while an aborted run was still unwinding (its drain() call
  // joined this run); pick the remaining rows up once this run has fully exited.
  try {
    if (
      !useQueue.getState().paused &&
      (await database.queue.where("status").equals("pending").count())
    )
      setTimeout(() => void drain(), 0);
  } catch {
    /* IndexedDB gone: nothing to resume */
  }
}
