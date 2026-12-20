import { expect, test } from "vitest";
import { validateExport } from "@/app/settings/SettingsForm";

const ply = { san: "e4", uci: "e2e4", fenBefore: "x", fenAfter: "y" };
const game = {
  id: "g",
  game: { plies: [ply], white: { name: "a" }, black: { name: "b" }, initialFen: "x" },
};
const side = { accuracyByPhase: {}, counts: {} };
const move = { ply: 0, color: "w", san: "e4", label: "book", accuracy: 100 };
const review = {
  key: "k",
  gameId: "g",
  review: { schemaVersion: 1, moves: [move], winPcts: [], summary: { w: side, b: side } },
};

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
