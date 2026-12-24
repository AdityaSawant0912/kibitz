import type { GameSummary } from "@/lib/core/types";
import { ChesscomError, normalizeGame, normalizeUsername, type RawGame } from "./normalize";

const API = "https://api.chess.com/pub/player";

/** Could this archive hold games ending in [from, to)? Padded a day for month-boundary slop. */
function monthOverlaps(archiveUrl: string, from = -Infinity, to = Infinity): boolean {
  const [y, m] = archiveUrl.split("/").slice(-2).map(Number);
  const DAY = 86_400;
  return Date.UTC(y, m - 1) / 1000 - DAY < to && Date.UTC(y, m) / 1000 + DAY > from;
}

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
      // ponytail: sweep expired on write; fine for tens of entries.
      for (const [k, v] of m) if (v.exp < now()) m.delete(k);
      m.set(url, { data, exp: now() + ttlMs });
    },
  };
}

export interface ClientOptions {
  fetch?: typeof fetch;
  cache?: ArchiveCache;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  timeoutMs?: number;
  now?: () => Date;
  maxRetries?: number;
}

function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const onAbort = () => {
      clearTimeout(t);
      reject(signal?.reason);
    };
    const t = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

const CURRENT_MONTH_TTL = 2 * 60_000;
const PAST_MONTH_TTL = 7 * 24 * 3_600_000;

export function createClient(opts: ClientOptions = {}) {
  const f = opts.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const cache = opts.cache ?? memoryCache();
  const sleep = opts.sleep ?? abortableSleep;
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const now = opts.now ?? (() => new Date());
  const maxRetries = opts.maxRetries ?? 4;

  /** `fresh` skips both caches (ours and the browser's) — for data that may have just changed. */
  async function getJson<T>(
    url: string,
    ttlMs: number,
    signal?: AbortSignal,
    fresh = false,
  ): Promise<T> {
    const hit = fresh ? undefined : await cache.get(url);
    if (hit !== undefined) return hit as T;
    for (let attempt = 0; ; attempt++) {
      let res: Response;
      const timeout = AbortSignal.timeout(timeoutMs);
      try {
        res = await f(url, {
          signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
          headers: { Accept: "application/json" },
          ...(fresh ? { cache: "no-cache" as const } : {}),
        });
      } catch (e) {
        if (signal?.aborted) throw e;
        if (timeout.aborted)
          throw new ChesscomError("chess.com took too long to answer.", "network");
        throw new ChesscomError("Network error. Are you offline?", "network");
      }
      if (res.status === 429 && attempt < maxRetries) {
        const retryAfter = Number(res.headers.get("retry-after"));
        if (retryAfter > 60)
          throw new ChesscomError("chess.com rate limit. Try again later.", "rate-limited", 429);
        await sleep(
          Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt,
          signal,
        );
        continue;
      }
      if (res.status === 429)
        throw new ChesscomError(
          "chess.com rate limit. Try again in a minute.",
          "rate-limited",
          429,
        );
      if (res.status === 404 || res.status === 410)
        throw new ChesscomError("No chess.com player with that username.", "not-found", res.status);
      if (!res.ok)
        throw new ChesscomError(`chess.com returned HTTP ${res.status}.`, "http", res.status);
      let data: unknown;
      try {
        data = await res.json();
      } catch (e) {
        if (signal?.aborted) throw e;
        if (timeout.aborted)
          throw new ChesscomError("chess.com took too long to answer.", "network");
        throw new ChesscomError("chess.com sent an unreadable response.", "http", res.status);
      }
      if (!data || typeof data !== "object")
        throw new ChesscomError("chess.com sent an empty response.", "http");
      await cache.set(url, data, ttlMs);
      return data as T;
    }
  }

  /** Current or previous month: a game that just ended can still appear in either. */
  function isRecentMonth(archiveUrl: string): boolean {
    const d = now();
    const prev = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1));
    const tag = `${prev.getUTCFullYear()}/${String(prev.getUTCMonth() + 1).padStart(2, "0")}`;
    return isCurrentMonth(archiveUrl) || archiveUrl.endsWith(tag);
  }

  function isCurrentMonth(archiveUrl: string): boolean {
    const d = now();
    const tag = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    return archiveUrl.endsWith(tag);
  }

  async function listArchives(
    username: string,
    signal?: AbortSignal,
    fresh = false,
  ): Promise<string[]> {
    const u = normalizeUsername(username);
    const data = await getJson<{ archives?: string[] }>(
      `${API}/${u}/games/archives`,
      CURRENT_MONTH_TTL,
      signal,
      fresh,
    );
    const list = Array.isArray(data.archives)
      ? data.archives.filter((a) => typeof a === "string")
      : [];
    return list.reverse(); // newest first
  }

  async function getMonth(
    archiveUrl: string,
    signal?: AbortSignal,
    fresh = false,
  ): Promise<GameSummary[]> {
    if (
      !/^https:\/\/api\.chess\.com\/pub\/player\/[a-z0-9_-]+\/games\/\d{4}\/\d{2}$/.test(archiveUrl)
    ) {
      throw new ChesscomError("Unexpected archive URL.", "http");
    }
    const ttl = isCurrentMonth(archiveUrl) ? CURRENT_MONTH_TTL : PAST_MONTH_TTL;
    // Older months never change, so only recent ones are ever re-fetched fresh.
    const data = await getJson<{ games?: RawGame[] }>(
      archiveUrl,
      ttl,
      signal,
      fresh && isRecentMonth(archiveUrl),
    );
    return (Array.isArray(data.games) ? data.games : [])
      .map((g) => {
        try {
          return normalizeGame(g);
        } catch {
          return null; // one malformed game must not sink the month
        }
      })
      .filter((g): g is GameSummary => g !== null)
      .sort((a, b) => b.endTime - a.endTime);
  }

  /**
   * Fetch months serially, newest first, until `limit` games collected. `from`/`to` (unix seconds)
   * skip months outside the range; offsets count the remaining months, so keep the range fixed
   * while paging. Whole months are returned: callers still filter by exact time.
   */
  async function listGames(
    username: string,
    {
      limit,
      monthOffset = 0,
      maxMonths = 3,
      from,
      to,
    }: { limit: number; monthOffset?: number; maxMonths?: number; from?: number; to?: number },
    signal?: AbortSignal,
  ): Promise<{ games: GameSummary[]; nextMonthOffset: number | null }> {
    const archives = (await listArchives(username, signal)).filter((a) =>
      monthOverlaps(a, from, to),
    );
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
    {
      endTime,
      maxMonths = 3,
      fresh = false,
    }: {
      endTime?: number;
      maxMonths?: number;
      /** bypass caches (a game that just ended) */ fresh?: boolean;
    } = {},
    signal?: AbortSignal,
  ): Promise<GameSummary | null> {
    const archives = await listArchives(username, signal, fresh);
    let ordered = archives;
    if (endTime) {
      const d = new Date(endTime * 1000);
      const tag = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      const hint = archives.findIndex((a) => a.endsWith(tag));
      if (hint >= 0) ordered = [archives[hint], ...archives.filter((_, j) => j !== hint)];
    }
    for (const url of ordered.slice(0, maxMonths)) {
      const hit = (await getMonth(url, signal, fresh)).find((g) => g.id === gameId);
      if (hit) return hit;
    }
    return null;
  }

  async function getProfile(
    username: string,
    signal?: AbortSignal,
  ): Promise<{ avatar?: string; name?: string }> {
    const u = normalizeUsername(username);
    const p = await getJson<Record<string, unknown>>(`${API}/${u}`, PAST_MONTH_TTL, signal);
    const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
    const avatar = str(p.avatar);
    return { avatar: avatar?.startsWith("https://") ? avatar : undefined, name: str(p.name) };
  }

  return { listArchives, getMonth, listGames, findGame, getProfile };
}

export type ChesscomClient = ReturnType<typeof createClient>;
