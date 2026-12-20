import { describe, expect, test } from "vitest";
import { gameIdFromUrl } from "../../extension/src/content/detector";
import { parseOpenReview, reviewUrl } from "../../extension/src/messages";

describe("gameIdFromUrl", () => {
  test("live and daily game pages only", () => {
    expect(gameIdFromUrl("https://www.chess.com/game/live/190175188928")).toEqual({
      id: "190175188928",
      kind: "live",
    });
    expect(gameIdFromUrl("https://www.chess.com/game/daily/123?tab=x")).toEqual({
      id: "123",
      kind: "daily",
    });
    // Shapes seen on chess.com in Dec 2026: /live/game/<id> (redirect target), /game/<id> (playing).
    expect(gameIdFromUrl("https://www.chess.com/live/game/190175188928")).toEqual({
      id: "190175188928",
      kind: "live",
    });
    expect(gameIdFromUrl("https://www.chess.com/daily/game/55")).toEqual({
      id: "55",
      kind: "daily",
    });
    expect(gameIdFromUrl("https://www.chess.com/game/190175188928")).toEqual({
      id: "190175188928",
      kind: "unknown",
    });
    for (const u of [
      "https://www.chess.com/play/online",
      "https://evil.com/game/live/1",
      "https://www.chess.com/game/live/abc",
      "nope",
    ])
      expect(gameIdFromUrl(u)).toBeNull();
  });
});

describe("message validation", () => {
  const ok = { type: "open-review", gameId: "42", players: ["Ann", "bob_2"] };
  test("accepts a well-formed message", () => {
    expect(parseOpenReview(ok)).toEqual({ ...ok, pgn: undefined });
  });
  test("daily games use the app's daily- id", () => {
    expect(parseOpenReview({ ...ok, gameId: "daily-123" })?.gameId).toBe("daily-123");
    expect(parseOpenReview({ ...ok, gameId: "weekly-123" })).toBeNull();
  });
  test("rejects anything else", () => {
    for (const bad of [
      null,
      "x",
      { ...ok, type: "eval" },
      { ...ok, gameId: "4a" },
      { ...ok, players: ["a"] },
      { ...ok, players: ["<b>", "c"] },
      { ...ok, pgn: "x".repeat(70_000) },
    ])
      expect(parseOpenReview(bad)).toBeNull();
  });
  test("review URL: username picks the side, PGN only in the fragment", () => {
    const u = new URL(
      reviewUrl(
        "https://app.test",
        { ...ok, type: "open-review", players: ["Ann", "bob_2"], pgn: "1. e4 *" },
        "BOB_2",
      ),
    );
    expect(u.pathname).toBe("/review/42");
    expect(u.searchParams.get("u")).toBe("bob_2");
    expect(u.searchParams.get("src")).toBe("ext");
    expect(u.search).not.toContain("e4");
    expect(decodeURIComponent(u.hash)).toBe("#pgn=1. e4 *");
  });
});
