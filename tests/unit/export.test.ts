import { expect, test } from "vitest";
import { validateExport } from "@/app/settings/SettingsForm";

const game = { id: "g", game: { plies: [], white: { name: "a" }, black: { name: "b" } } };
const review = { key: "k", gameId: "g", review: { schemaVersion: 1, moves: [], summary: {} } };

test("validateExport accepts a well-formed export", () => {
  expect(validateExport({ app: "kibitz", games: [game], reviews: [review] })).toMatchObject({
    games: [game],
    reviews: [review],
    evals: [],
  });
});

test("validateExport rejects foreign or malformed files", () => {
  expect(() => validateExport({ games: [], reviews: [] })).toThrow(/export file/);
  expect(() => validateExport(null)).toThrow();
  expect(() => validateExport({ app: "kibitz", games: [{ id: "x" }], reviews: [] })).toThrow(
    /game #1/,
  );
  expect(() =>
    validateExport({
      app: "kibitz",
      games: [],
      reviews: [{ ...review, review: { schemaVersion: 2 } }],
    }),
  ).toThrow(/review #1/);
  expect(() =>
    validateExport({ app: "kibitz", games: [], reviews: [], evals: [{ key: "k" }] }),
  ).toThrow(/analysis #1/);
});
