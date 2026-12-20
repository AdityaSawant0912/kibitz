// Queue UI state only (no Dexie / engine imports), so the header indicator stays light on every page.
import { create } from "zustand";
import type { QueueRow } from "@/lib/db";

interface QueueState {
  rows: QueueRow[];
  paused: boolean;
  current?: { gameId: string; done: number; total: number };
}

export const useQueue = create<QueueState>(() => ({ rows: [], paused: false }));
