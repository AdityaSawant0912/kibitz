import { expect, test } from "vitest";
import { slidesFor } from "@/components/board/Board";
import { soundForSan } from "@/lib/sound";

test("slides: one piece, castling moves the rook too, reverse goes back", () => {
  expect(slidesFor("g1f3")).toEqual([{ from: "g1", to: "f3" }]);
  expect(slidesFor("e1g1", "Rg1")).toEqual([{ from: "e1", to: "g1" }]); // rook, not castling
  expect(slidesFor("e1g1", "O-O")).toEqual([
    { from: "e1", to: "g1" },
    { from: "h1", to: "f1" },
  ]);
  expect(slidesFor("e8c8", "O-O-O")).toEqual([
    { from: "e8", to: "c8" },
    { from: "a8", to: "d8" },
  ]);
  expect(slidesFor("e1g1", "O-O", true)).toEqual([
    { from: "g1", to: "e1" },
    { from: "f1", to: "h1" },
  ]);
  expect(slidesFor(undefined)).toEqual([]);
});

test("sound per move kind", () => {
  expect(soundForSan("Nf3")).toBe("move");
  expect(soundForSan("exd5")).toBe("capture");
  expect(soundForSan("O-O-O")).toBe("castle");
  expect(soundForSan("Qxf7+")).toBe("check");
  expect(soundForSan("Qxf7#")).toBe("end");
});
