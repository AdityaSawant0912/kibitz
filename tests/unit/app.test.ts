import { expect, test } from "vitest";
import { APP_NAME, EXTENSION_NAME } from "@/lib/core/app";

test("app name constant", () => {
  expect(APP_NAME).toBe("Kibitz");
  expect(EXTENSION_NAME).toBe("Kibitz for chess.com");
});
