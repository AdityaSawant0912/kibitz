import { readFileSync } from "node:fs";
import { join } from "node:path";

export const fixture = (...p: string[]) =>
  readFileSync(join(__dirname, "..", "fixtures", ...p), "utf8");
export const fixtureJson = <T>(...p: string[]): T => JSON.parse(fixture(...p)) as T;
