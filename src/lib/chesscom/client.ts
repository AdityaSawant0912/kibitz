import type { GameSummary } from "@/lib/core/types";
import { ChesscomError, normalizeGame, normalizeUsername, type RawGame } from "./normalize";

const API = "https://api.chess.com/pub/player";

/** Pluggable response cache (in-memory by default; IndexedDB-backed in the app). */
export interface ArchiveCache {
  get(url: string): Promise<unknown | undefined>;
  set(url: string, data: unknown, ttlMs: number): Promise<void>;
}

export function memoryCache(now: () => number = Date.now): ArchiveCache {
  const m = new Map<string, { data: unknown; exp: number }>();
  return {
    async get(url) {
      const e = m.get(url);
      if (!e || e.exp < now()) return undefined;
      return e.data;
    },
    async set(url, data, ttlMs) {
      m.set(url, { data, exp: now() + ttlMs });
    },
  };
}

export interface ClientOptions {
  fetch?: typeof fetch;
  cache?: ArchiveCache;
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
  maxRetries?: number;
}

const CURRENT_MONTH_TTL = 2 * 60_000;
const PAST_MONTH_TTL = 7 * 24 * 3_600_000;

export function createClient(opts: ClientOptions = {}) {
  const f = opts.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const cache = opts.cache ?? memoryCache();
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = opts.now ?? (() => new Date());
  const maxRetries = opts.maxRetries ?? 4;

  async function getJson<T>(url: string, ttlMs: number, signal?: AbortSignal): Promise<T> {
    const hit = await cache.get(url);
    if (hit !== undefined) return hit as T;
    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        res = await f(url, { signal, headers: { Accept: "application/json" } });
      } catch (e) {
        if ((e as Error).name === "AbortError") throw e;
        throw new ChesscomError("Network error. Are you offline?", "network");
      }
      if (res.status === 429 && attempt < maxRetries) {
        await sleep(1000 * 2 ** attempt);
        continue;
      }
      if (res.status === 429) throw new ChesscomError("chess.com rate limit. Try again in a minute.", "rate-limited", 429);
      if (res.status === 404 || res.status === 410)
        throw new ChesscomError("No chess.com player with that username.", "not-found", res.status);
      if (!res.ok) throw new ChesscomError(`chess.com returned HTTP ${res.status}.`, "http", res.status);
      const data = (await res.json()) as T;
      await cache.set(url, data, ttlMs);
      return data;
    }
  }

  function isCurrentMonth(archiveUrl: string): boolean {
    const d = now();
    const tag = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    return archiveUrl.endsWith(tag);
  }

  async function listArchives(username: string, signal?: AbortSignal): Promise<string[]> {
    const u = normalizeUsername(username);
    const data = await getJson<{ archives?: string[] }>(`${API}/${u}/games/archives`, CURRENT_MONTH_TTL, signal);
    return [...(data.archives ?? [])].reverse(); // newest first
  }

  async function getMonth(archiveUrl: string, signal?: AbortSignal): Promise<GameSummary[]> {
    if (!/^https:\/\/api\.chess\.com\/pub\/player\/[a-z0-9_-]+\/games\/\d{4}\/\d{2}$/.test(archiveUrl)) {
      throw new ChesscomError("Unexpected archive URL.", "http");
    }
    const ttl = isCurrentMonth(archiveUrl) ? CURRENT_MONTH_TTL : PAST_MONTH_TTL;
    const data = await getJson<{ games?: RawGame[] }>(archiveUrl, ttl, signal);
    return (data.games ?? [])
      .map(normalizeGame)
      .filter((g): g is GameSummary => g !== null)
      .sort((a, b) => b.endTime - a.endTime);
  }

  /** Fetch months serially, newest first, until `limit` games collected. */
  async function listGames(
    username: string,
    { limit, monthOffset = 0, maxMonths = 3 }: { limit: number; monthOffset?: number; maxMonths?: number },
    signal?: AbortSignal,
  ): Promise<{ games: GameSummary[]; nextMonthOffset: number | null }> {
    const archives = await listArchives(username, signal);
    const games: GameSummary[] = [];
    let i = monthOffset;
    for (; i < archives.length && i < monthOffset + maxMonths && games.length < limit; i++) {
      games.push(...(await getMonth(archives[i], signal)));
    }
    return { games, nextMonthOffset: i < archives.length ? i : null };
  }

  /** Find one game by id in a player's archives (month hint from end time first). */
  async function findGame(
    username: string,
    gameId: string,
    { endTime, maxMonths = 3 }: { endTime?: number; maxMonths?: number } = {},
    signal?: AbortSignal,
  ): Promise<GameSummary | null> {
    const archives = await listArchives(username, signal);
    let ordered = archives;
    if (endTime) {
      const d = new Date(endTime * 1000);
      const tag = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      const hint = archives.findIndex((a) => a.endsWith(tag));
      if (hint >= 0) ordered = [archives[hint], ...archives.filter((_, j) => j !== hint)];
    }
    for (const url of ordered.slice(0, maxMonths)) {
      const hit = (await getMonth(url, signal)).find((g) => g.id === gameId);
      if (hit) return hit;
    }
    return null;
  }

  async function getProfile(username: string, signal?: AbortSignal): Promise<{ avatar?: string; name?: string }> {
    const u = normalizeUsername(username);
    return getJson(`${API}/${u}`, PAST_MONTH_TTL, signal);
  }

  return { listArchives, getMonth, listGames, findGame, getProfile };
}

export type ChesscomClient = ReturnType<typeof createClient>;
