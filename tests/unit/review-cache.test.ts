import "fake-indexeddb/auto";
import { expect, test, vi } from "vitest";
import { getOrBuildReview } from "@/lib/analysis/review";
import * as core from "@/lib/core/review";
import { parsePgn } from "@/lib/core/pgn";
import { reviewKey } from "@/lib/core/keys";
import { KibitzDb } from "@/lib/db";
import { fixture } from "./helpers";

test("re-classifies from cached evals once per classifier version, no engine", async () => {
  const database = new KibitzDb(`t-${Math.random()}`);
  const game = parsePgn(fixture("pgn", "opera-game.pgn"));
  const { evals } = JSON.parse(fixture("evals", "opera-game.json"));
  const spy = vi.spyOn(core, "buildReview");
  const s = { depth: 14, multipv: 2 };
  const idx = {};
  const a = await getOrBuildReview(database, game, evals, "SF@19.0.2", s, idx);
  const b = await getOrBuildReview(database, game, evals, "SF@19.0.2", s, idx);
  expect(b).toEqual(a);
  expect(spy).toHaveBeenCalledTimes(1);
  // an older classifier version's row is ignored (different key) → lazy recompute
  await database.reviews.clear();
  await database.reviews.put({
    key: reviewKey(game.id, "SF@19.0.2", s, 0),
    gameId: game.id,
    review: a,
    createdAt: 0,
  });
  await getOrBuildReview(database, game, evals, "SF@19.0.2", s, idx);
  expect(spy).toHaveBeenCalledTimes(2);
  expect(a.engine).toMatchObject({ name: "SF", version: "19.0.2" });
});

test("review without the opening index is not cached", async () => {
  const database = new KibitzDb(`t-${Math.random()}`);
  const game = parsePgn(fixture("pgn", "scholars-mate.pgn"));
  const { evals } = JSON.parse(fixture("evals", "scholars-mate.json"));
  await getOrBuildReview(database, game, evals, "SF@19.0.2", { depth: 14, multipv: 2 }, null);
  expect(await database.reviews.count()).toBe(0);
});

test("loadOpenings retries after a non-OK response", async () => {
  const { loadOpenings } = await import("@/lib/analysis/review");
  const bad = vi.fn(async () => new Response("", { status: 500 }));
  expect(await loadOpenings(bad as unknown as typeof fetch)).toBeNull();
  const good = vi.fn(async () => Response.json({ x: 0 }));
  expect(await loadOpenings(good as unknown as typeof fetch)).toEqual({ x: 0 });
});
