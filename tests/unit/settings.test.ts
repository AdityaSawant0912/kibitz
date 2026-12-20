import { expect, test } from "vitest";
import { DEFAULTS, engineSettings, mergeStored, sanitize } from "@/lib/settings";

test("sanitize rejects bad stored values", () => {
  const s = sanitize({
    preset: "turbo" as never,
    customDepth: 99,
    hashMb: 0,
    multipv: 7 as never,
    theme: "neon" as never,
  });
  expect(s).toMatchObject({
    preset: "standard",
    customDepth: 30,
    hashMb: 16,
    multipv: 2,
    theme: "dark",
  });
});

test("engineSettings never throws on unknown preset", () => {
  expect(engineSettings({ preset: "x" as never, customDepth: 10, multipv: 2 })).toEqual({
    depth: 16,
    multipv: 2,
  });
  expect(
    engineSettings({ preset: "custom", customDepth: 10, customMovetimeMs: 500, multipv: 3 }),
  ).toEqual({ movetimeMs: 500, multipv: 3 });
});

test("engine memory budget: ≤ 8 workers × ≤ 64 MB hash", () => {
  expect(sanitize({ poolSize: 16, hashMb: 256 })).toMatchObject({ poolSize: 8, hashMb: 64 });
});

test("rehydrated settings are sanitized too (old, larger limits)", () => {
  const merged = mergeStored({ poolSize: 16, hashMb: 256 }, { ...DEFAULTS });
  expect(merged).toMatchObject({ poolSize: 8, hashMb: 64 });
});
