// Fails if the extension's content script contains engine code or an engine loader (spec §9.2.1).
// The extension ships no engine at all; this guards against one being imported by accident.
// Usage: node scripts/check-ext-bundle.ts   (after `pnpm ext:build`)
import { readdirSync, readFileSync } from "node:fs";

const DIST = "extension/dist";
const BANNED = [
  /stockfish/i,
  /\.wasm\b/i,
  /wasm-unsafe-eval/i,
  /\bbestmove\b/,
  /\buciok\b/,
  /\bisready\b/,
  /\bgo depth\b/,
  /\/engine\//,
  /new Worker\(/,
  /WebAssembly\./,
];

const files = readdirSync(DIST).filter((f) => f.endsWith(".js"));
if (!files.includes("content.js"))
  throw new Error("extension/dist/content.js missing: run pnpm ext:build first");
let bad = 0;
for (const f of files) {
  const src = readFileSync(`${DIST}/${f}`, "utf8");
  for (const re of BANNED)
    if (re.test(src)) {
      console.error(`✗ ${f}: matches ${re}`);
      bad++;
    }
}
const manifest = readFileSync(`${DIST}/manifest.json`, "utf8");
if (/wasm|offscreen|"tabs"|<all_urls>/.test(manifest)) {
  console.error("✗ manifest.json: requests engine/broad permissions");
  bad++;
}
if (bad) process.exit(1);
console.log(`✓ extension bundle clean (${files.join(", ")}): no engine code, minimal permissions`);
