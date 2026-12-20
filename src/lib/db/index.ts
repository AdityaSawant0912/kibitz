import Dexie, { type EntityTable } from "dexie";
import type { ArchiveCache } from "@/lib/chesscom/client";
import type { GameReview, GameSummary, ParsedGame, PositionEval } from "@/lib/core/types";

export interface GameRow {
  id: string;
  game: ParsedGame;
  summary?: GameSummary; // when it came from chess.com
  username?: string; // lowercase chess.com user whose list it came from
  endTime: number;
  addedAt: number;
}
export interface EvalsRow {
  key: string;
  gameId: string;
  evals: PositionEval[];
  createdAt: number;
}
export interface ReviewRow {
  key: string;
  gameId: string;
  review: GameReview;
  createdAt: number;
}
export interface ArchiveRow {
  url: string;
  data: unknown;
  expiresAt: number;
}
export interface SettingRow {
  key: string;
  value: unknown;
}
export interface QueueRow {
  id?: number;
  gameId: string;
  username: string;
  status: "pending" | "running" | "done" | "error";
  error?: string;
  addedAt: number;
}

export class KibitzDb extends Dexie {
  games!: EntityTable<GameRow, "id">;
  evals!: EntityTable<EvalsRow, "key">;
  reviews!: EntityTable<ReviewRow, "key">;
  archives!: EntityTable<ArchiveRow, "url">;
  settings!: EntityTable<SettingRow, "key">;
  queue!: EntityTable<QueueRow, "id">;

  constructor(name = "kibitz") {
    super(name);
    this.version(1).stores({
      games: "id, username, endTime, addedAt",
      evals: "key, gameId",
      reviews: "key, gameId, createdAt",
      archives: "url, expiresAt",
      settings: "key",
      queue: "++id, gameId, status, addedAt",
    });
  }
}

let instance: KibitzDb | null = null;
export const db = (): KibitzDb => (instance ??= new KibitzDb());

/** IndexedDB-backed archive cache for the chess.com client. */
export function dbArchiveCache(d: () => KibitzDb = db, now: () => number = Date.now): ArchiveCache {
  return {
    async get(url) {
      try {
        const row = await d().archives.get(url);
        return row && row.expiresAt > now() ? row.data : undefined;
      } catch {
        return undefined; // private mode / blocked IDB: just skip caching
      }
    },
    async set(url, data, ttlMs) {
      try {
        await d().archives.put({ url, data, expiresAt: now() + ttlMs });
        await d().archives.where("expiresAt").below(now()).delete(); // keep the cache bounded
      } catch {
        /* ignore */
      }
    },
  };
}
