// Queue UI state only (no Dexie / engine imports), so the header indicator stays light on every page.
import { create } from "zustand";
import type { QueueRow } from "@/lib/db";

interface QueueState {
  rows: QueueRow[];
  paused: boolean;
  current?: { gameId: string; done: number; total: number };
  /** Set when the queue stopped because the engine or data failed to load. */
  error?: string;
}

export const useQueue = create<QueueState>(() => ({ rows: [], paused: false }));

/** localStorage marker: a queue exists, so restore it on load (lets most visits skip Dexie). */
export const QUEUE_FLAG = "kibitz.queue.has";
