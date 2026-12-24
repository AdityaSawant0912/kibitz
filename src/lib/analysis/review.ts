import type { OpeningIndex } from "@/lib/core/book";
import { reviewKey } from "@/lib/core/keys";
import { buildReview } from "@/lib/core/review";
import type { EngineSettings, GameReview, ParsedGame, PositionEval } from "@/lib/core/types";
import type { KibitzDb } from "@/lib/db";
import { isComplete } from "./evals";

let openings: Promise<OpeningIndex | null> | undefined;
/** Lazy-load the EPD opening index once per session (≈ 0.7 MB, immutable). */
export function loadOpenings(fetchImpl: typeof fetch = fetch): Promise<OpeningIndex | null> {
  openings ??= fetchImpl("/data/openings.json")
    .then((r) => {
      if (!r.ok) throw new Error(`openings ${r.status}`);
      return r.json() as Promise<OpeningIndex>;
    })
    .catch(() => {
      openings = undefined; // retry next time; review still works without book
      return null;
    });
  return openings;
}

/**
 * Cached review if its classifier version matches; otherwise re-classify from the given
 * (usually cached) evals — no engine call — and store it (spec §7.7, plan phase 3 task 5).
 */
export async function getOrBuildReview(
  database: KibitzDb,
  game: ParsedGame,
  evals: PositionEval[],
  engineName: string,
  settings: EngineSettings,
  index: OpeningIndex | null,
): Promise<GameReview> {
  const key = reviewKey(game.id, engineName, settings);
  const hit = await database.reviews.get(key);
  if (hit) return hit.review;
  const [name, version = ""] = engineName.split("@");
  const review = buildReview({ game, evals, engine: { name, version }, settings, openings: index });
  // Without the opening index the review lacks book labels: show it, don't cache it.
  if (index && isComplete(evals)) {
    await database.reviews.put({ key, gameId: game.id, review, createdAt: review.createdAt });
  }
  return review;
}
