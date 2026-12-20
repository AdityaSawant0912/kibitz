// Copies the pinned Stockfish lite single-threaded WASM build into public/engine/
// and its license into public/licenses/. Runs on postinstall and prebuild.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pkgDir = dirname(require.resolve("stockfish/package.json"));
const { version } = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8")) as {
  version: string;
};
const root = join(import.meta.dirname, "..");
const engineOut = join(root, "public", "engine", version);
const licOut = join(root, "public", "licenses");
mkdirSync(engineOut, { recursive: true });
mkdirSync(licOut, { recursive: true });

for (const ext of ["js", "wasm"]) {
  copyFileSync(
    join(pkgDir, "bin", `stockfish-19-lite-single.${ext}`),
    join(engineOut, `stockfish-19-lite-single.${ext}`),
  );
}
copyFileSync(join(pkgDir, "Copying.txt"), join(licOut, "stockfish-GPL-3.0.txt"));
const pinned = readFileSync(join(root, "src", "lib", "engine", "version.ts"), "utf8");
if (!pinned.includes(`"${version}"`)) {
  throw new Error(
    `stockfish ${version} installed but src/lib/engine/version.ts pins another version`,
  );
}
console.log(`copy-engine: stockfish ${version} lite-single → public/engine/${version}`);
