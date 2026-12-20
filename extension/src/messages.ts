// The single message the content script sends. Validated in the service worker (untrusted page context).
export interface OpenReview {
  type: "open-review";
  gameId: string; // app id: live ids bare, daily ids "daily-<id>" (src/lib/core/pgn.ts gameIdOf)
  players: [string, string]; // white, black
  /** DOM-scraped PGN fallback for when the public archive hasn't caught up. */
  pgn?: string;
}

const NAME = /^[A-Za-z0-9_-]{1,32}$/;
export const MAX_PGN = 64 * 1024;

export function parseOpenReview(m: unknown): OpenReview | null {
  if (typeof m !== "object" || m === null) return null;
  const o = m as Record<string, unknown>;
  if (
    o.type !== "open-review" ||
    typeof o.gameId !== "string" ||
    !/^(daily-)?\d{1,20}$/.test(o.gameId)
  )
    return null;
  if (
    !Array.isArray(o.players) ||
    o.players.length !== 2 ||
    !o.players.every((p) => typeof p === "string" && NAME.test(p))
  )
    return null;
  if (o.pgn !== undefined && (typeof o.pgn !== "string" || o.pgn.length > MAX_PGN)) return null;
  return {
    type: "open-review",
    gameId: o.gameId,
    players: [o.players[0], o.players[1]],
    pgn: o.pgn as string | undefined,
  };
}

/** Review URL in the web app. The PGN goes in the fragment: never sent to any server. */
export function reviewUrl(appUrl: string, m: OpenReview, username: string): string {
  const me = m.players.find((p) => p.toLowerCase() === username.toLowerCase()) ?? m.players[0];
  const u = new URL(`/review/${m.gameId}`, appUrl);
  u.searchParams.set("src", "ext");
  u.searchParams.set("u", me);
  if (m.pgn) u.hash = `pgn=${encodeURIComponent(m.pgn)}`;
  return u.toString();
}

/** Only https origins, or http on localhost for development. */
export function validAppUrl(v: string): string | null {
  try {
    const u = new URL(v);
    const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
    if (u.protocol === "https:" || (u.protocol === "http:" && local)) return u.origin;
  } catch {
    /* fall through */
  }
  return null;
}
