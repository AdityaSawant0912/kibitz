import { describe, expect, test, vi } from "vitest";
import { createClient, memoryCache } from "@/lib/chesscom/client";
import { chesscomIdFromUrl } from "@/lib/core/pgn";
import {
  ChesscomError,
  gameIdOf,
  normalizeGame,
  normalizeUsername,
  parseGameUrl,
  resultOf,
  terminationOfCodes,
  type RawGame,
} from "@/lib/chesscom/normalize";
import { fixtureJson } from "./helpers";

const month = fixtureJson<{ games: RawGame[] }>("chesscom", "month.json");
const archives = fixtureJson<{ archives: string[] }>("chesscom", "archives.json");

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

describe("normalize", () => {
  test("username validation", () => {
    expect(normalizeUsername(" Hikaru ")).toBe("hikaru");
    for (const bad of ["ab", "a".repeat(26), "bad name", "x/../y", "<script>"]) {
      expect(() => normalizeUsername(bad)).toThrow(ChesscomError);
    }
  });
  test("game url", () => {
    expect(parseGameUrl("https://www.chess.com/game/live/186466981288")).toEqual({
      kind: "live",
      id: "186466981288",
    });
    expect(parseGameUrl("https://www.chess.com/game/daily/9")).toEqual({ kind: "daily", id: "9" });
    expect(parseGameUrl("https://example.com")).toBeNull();
  });
  test("results and terminations", () => {
    const p = (result: string) => ({ username: "x", result });
    expect(resultOf(p("win"), p("checkmated"))).toBe("1-0");
    expect(resultOf(p("timeout"), p("win"))).toBe("0-1");
    expect(resultOf(p("agreed"), p("agreed"))).toBe("1/2-1/2");
    expect(resultOf(p("timevsinsufficient"), p("timevsinsufficient"))).toBe("1/2-1/2");
    expect(terminationOfCodes(p("win"), p("resigned"))).toBe("resignation");
    expect(terminationOfCodes(p("abandoned"), p("win"))).toBe("abandoned");
    expect(terminationOfCodes(p("timeout"), p("win"))).toBe("timeout");
    expect(terminationOfCodes(p("stalemate"), p("stalemate"))).toBe("stalemate");
  });
  test("normalizeGame on real fixture", () => {
    const g = normalizeGame(month.games[0])!;
    expect(g.id).toBe("186466981288");
    expect(g.kind).toBe("live");
    expect(g.result).toBe("1-0");
    expect(g.timeClass).toBe("blitz");
    expect(g.eco).toBe("A45");
    expect(g.openingName).toBe("Trompowsky Attack Classical Defense");
    expect(g.accuracies?.white).toBeGreaterThan(0);
    const c960 = month.games.map(normalizeGame).find((x) => x?.rules === "chess960");
    expect(c960).toBeTruthy();
    expect(normalizeGame({ ...month.games[0], url: "bad" })).toBeNull();
  });
});

describe("client", () => {
  const archiveUrl = (m: string) => `https://api.chess.com/pub/player/hikaru/games/${m}`;

  test("lists games newest month first, serially, stops at limit", async () => {
    const calls: string[] = [];
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      calls.push(String(url));
      if (String(url).endsWith("/archives")) return json(archives);
      return json(month);
    });
    const c = createClient({ fetch: fetchMock as typeof fetch });
    const { games, nextMonthOffset } = await c.listGames("Hikaru", { limit: 3 });
    expect(calls[0]).toBe("https://api.chess.com/pub/player/hikaru/games/archives");
    expect(calls[1]).toBe(archives.archives.at(-1));
    expect(calls).toHaveLength(2);
    expect(games.length).toBe(month.games.length);
    expect(games[0].endTime).toBeGreaterThanOrEqual(games[1].endTime);
    expect(nextMonthOffset).toBe(1);
  });

  test("listGames only fetches months overlapping the date range", async () => {
    const calls: string[] = [];
    const list = ["2026/08", "2026/09", "2026/10", "2026/11", "2026/12"].map(
      (m) => `https://api.chess.com/pub/player/hikaru/games/${m}`,
    );
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/archives")) return json({ archives: list });
      calls.push(url.slice(-7));
      return json({ games: [] });
    });
    const c = createClient({ fetch: fetchMock as typeof fetch });
    const range = { from: Date.UTC(2026, 8, 10) / 1000, to: Date.UTC(2026, 9, 20) / 1000 };
    const a = await c.listGames("hikaru", { limit: 9, maxMonths: 1, ...range });
    expect(a.nextMonthOffset).toBe(1);
    const b = await c.listGames("hikaru", { limit: 9, maxMonths: 1, monthOffset: 1, ...range });
    expect(b.nextMonthOffset).toBeNull();
    expect(calls).toEqual(["2026/10", "2026/09"]);
  });

  test("caches responses", async () => {
    const fetchMock = vi.fn(async () => json(archives));
    const c = createClient({ fetch: fetchMock as typeof fetch, cache: memoryCache() });
    await c.listArchives("hikaru");
    await c.listArchives("hikaru");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("retries 429 with backoff then succeeds", async () => {
    const sleeps: number[] = [];
    let n = 0;
    const fetchMock = vi.fn(async () => (n++ < 2 ? json({}, 429) : json(archives)));
    const c = createClient({
      fetch: fetchMock as typeof fetch,
      sleep: async (ms) => void sleeps.push(ms),
    });
    await c.listArchives("hikaru");
    expect(sleeps).toEqual([1000, 2000]);
  });

  test("429 exhausted, 404, 500, network → typed errors", async () => {
    const mk = (r: () => Promise<Response>) =>
      createClient({
        fetch: vi.fn(r) as unknown as typeof fetch,
        sleep: async () => {},
        maxRetries: 1,
      });
    await expect(mk(async () => json({}, 429)).listArchives("hikaru")).rejects.toMatchObject({
      code: "rate-limited",
    });
    await expect(mk(async () => json({}, 404)).listArchives("nobody_here")).rejects.toMatchObject({
      code: "not-found",
    });
    await expect(mk(async () => json({}, 500)).listArchives("hikaru")).rejects.toMatchObject({
      code: "http",
    });
    await expect(
      mk(async () => {
        throw new TypeError("Failed to fetch");
      }).listArchives("hikaru"),
    ).rejects.toMatchObject({ code: "network" });
    await expect(mk(async () => json({})).listArchives("x")).rejects.toMatchObject({
      code: "invalid-username",
    });
  });

  test("getMonth rejects foreign URLs (no open fetch)", async () => {
    const c = createClient({ fetch: vi.fn() as unknown as typeof fetch });
    await expect(c.getMonth("https://evil.example/pub/player/x/games/2026/01")).rejects.toThrow(
      ChesscomError,
    );
  });

  test("findGame uses month hint", async () => {
    const calls: string[] = [];
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      calls.push(String(url));
      return String(url).endsWith("/archives") ? json(archives) : json(month);
    });
    const c = createClient({ fetch: fetchMock as typeof fetch });
    const target = month.games[1];
    const hit = await c.findGame("hikaru", "188384299429", { endTime: target.end_time });
    expect(hit?.id).toBe("188384299429");
    const d = new Date(target.end_time * 1000);
    expect(calls[1]).toBe(
      archiveUrl(`${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`),
    );
    expect(await c.findGame("hikaru", "1")).toBeNull();
  });
});

describe("review regressions (phase 1)", () => {
  const base = month.games[0];
  test("opening name strips move lists", () => {
    const eco = (slug: string) =>
      normalizeGame({ ...base, eco: `https://www.chess.com/openings/${slug}` })!.openingName;
    expect(eco("Sicilian-Defense-Kan-Knight-Variation...7.O-O-Bc5-8.Nb3-Ba7")).toBe(
      "Sicilian Defense Kan Knight Variation",
    );
    expect(eco("Italian-Game-3...Bc5-4.c3")).toBe("Italian Game");
    expect(eco("Bad-%E0%A4%A")).toBe("Bad %E0%A4%A");
  });
  test("malformed games are skipped, not fatal", async () => {
    const bad = [{ ...base, white: undefined }, null, { ...base, url: 42 }];
    const c = createClient({
      fetch: vi.fn(async () => json({ games: [...bad, base] })) as unknown as typeof fetch,
    });
    const games = await c.getMonth("https://api.chess.com/pub/player/hikaru/games/2026/11");
    expect(games).toHaveLength(1);
  });
  test("daily ids are namespaced", () => {
    expect(gameIdOf({ kind: "daily", id: "5" })).toBe("daily-5");
    expect(chesscomIdFromUrl("https://www.chess.com/game/daily/5")).toBe("daily-5");
    expect(normalizeGame({ ...base, url: "https://www.chess.com/game/daily/5" })!.id).toBe(
      "daily-5",
    );
  });
  test("Retry-After honoured; abort during backoff rejects fast", async () => {
    const sleeps: number[] = [];
    let n = 0;
    const f = vi.fn(async () =>
      n++ === 0
        ? new Response("{}", { status: 429, headers: { "retry-after": "3" } })
        : json(archives),
    );
    await createClient({
      fetch: f as unknown as typeof fetch,
      sleep: async (ms) => void sleeps.push(ms),
    }).listArchives("hikaru");
    expect(sleeps).toEqual([3000]);

    const ac = new AbortController();
    const c = createClient({ fetch: vi.fn(async () => json({}, 429)) as unknown as typeof fetch });
    const p = c.listArchives("hikaru", ac.signal);
    setTimeout(() => ac.abort(), 20);
    const t0 = Date.now();
    await expect(p).rejects.toBeTruthy();
    expect(Date.now() - t0).toBeLessThan(500);
  });
  test("non-JSON and null bodies → ChesscomError, not cached", async () => {
    const cache = memoryCache();
    const c1 = createClient({
      fetch: vi.fn(async () => new Response("<html>")) as unknown as typeof fetch,
      cache,
    });
    await expect(c1.listArchives("hikaru")).rejects.toBeInstanceOf(ChesscomError);
    const c2 = createClient({
      fetch: vi.fn(async () => new Response("null")) as unknown as typeof fetch,
      cache,
    });
    await expect(c2.listArchives("hikaru")).rejects.toBeInstanceOf(ChesscomError);
    expect(
      await cache.get("https://api.chess.com/pub/player/hikaru/games/archives"),
    ).toBeUndefined();
    const c3 = createClient({
      fetch: vi.fn(async () => json({ archives: "nope" })) as unknown as typeof fetch,
    });
    expect(await c3.listArchives("hikaru")).toEqual([]);
  });
  test("timeout → network error", async () => {
    const hang = vi.fn(
      (_u: unknown, init?: RequestInit) =>
        new Promise<Response>((_, rej) =>
          init?.signal?.addEventListener("abort", () => rej(new DOMException("t", "TimeoutError"))),
        ),
    );
    const c = createClient({ fetch: hang as unknown as typeof fetch, timeoutMs: 30 });
    await expect(c.listArchives("hikaru")).rejects.toMatchObject({ code: "network" });
  });
  test("memoryCache expiry", async () => {
    let t = 0;
    const cache = memoryCache(() => t);
    await cache.set("a", 1, 10);
    expect(await cache.get("a")).toBe(1);
    t = 11;
    expect(await cache.get("a")).toBeUndefined();
  });
  test("getProfile shape-guarded", async () => {
    const c = createClient({
      fetch: vi.fn(async () =>
        json({ avatar: "javascript:alert(1)", name: 5 }),
      ) as unknown as typeof fetch,
    });
    expect(await c.getProfile("hikaru")).toEqual({ avatar: undefined, name: undefined });
    const c2 = createClient({
      fetch: vi.fn(async () =>
        json({ avatar: "https://images.chesscomfiles.com/a.png", name: "H" }),
      ) as unknown as typeof fetch,
    });
    expect(await c2.getProfile("hikaru")).toEqual({
      avatar: "https://images.chesscomfiles.com/a.png",
      name: "H",
    });
  });
});

test("findGame fresh: re-fetches last month (rollover) instead of serving a cached miss", async () => {
  const game = month.games.find((g: { rules: string }) => g.rules === "chess")!;
  const id = String(game.url.split("/").pop());
  let monthCalls = 0;
  const f = (async (url: string | URL | Request) => {
    const u = String(url);
    const body = u.endsWith("/archives")
      ? { archives: ["https://api.chess.com/pub/player/someone/games/2026/11"] }
      : { games: ++monthCalls > 1 ? [game] : [] }; // first look: not published yet
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
  // Just after midnight on Dec 1: the game ended in November.
  const c = createClient({
    fetch: f,
    cache: memoryCache(),
    now: () => new Date("2026-12-01T00:05:00Z"),
  });
  expect(await c.findGame("someone", id)).toBeNull();
  expect(await c.findGame("someone", id)).toBeNull(); // cached miss
  expect(monthCalls).toBe(1);
  expect((await c.findGame("someone", id, { fresh: true }))?.id).toBe(id);
});
