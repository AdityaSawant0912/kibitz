// Fails if the extension could load an engine or reach the network from chess.com pages
// (spec §9.2.1). The extension ships no engine at all; this guards against one creeping in.
// Usage: node scripts/check-ext-bundle.ts   (after `pnpm ext:build`)
import { readdirSync, readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

const DIST = "extension/dist";
const problems: string[] = [];

// 1) Exactly the files we build: a stray chunk (e.g. from a dynamic import) fails.
const files = readdirSync(DIST).sort();
const EXPECTED = [
  "background.js",
  "content.js",
  "icons",
  "manifest.json",
  "options.html",
  "options.js",
];
if (!isDeepStrictEqual(files, EXPECTED))
  problems.push(`dist files ${files.join(", ")} ≠ ${EXPECTED.join(", ")}`);

// 2) Engine markers in any script.
const ENGINE = [
  /stockfish/i,
  /\.wasm\b/i,
  /wasm-unsafe-eval/i,
  /\bbestmove\b/,
  /\buciok\b/,
  /\bisready\b/,
  /\bgo depth\b/,
  /\/engine\//,
  /\bWorker\(/,
  /WebAssembly/,
  /importScripts/,
];
// 3) The content script runs on chess.com: no network, no code loading, no big blobs.
const CONTENT_ONLY = [
  /\bfetch\(/,
  /XMLHttpRequest/,
  /WebSocket/,
  /sendBeacon/,
  /\beval\(/,
  /new Function\(/,
  /[A-Za-z0-9+/]{2000,}/,
];
for (const f of files.filter((f) => f.endsWith(".js"))) {
  const src = readFileSync(`${DIST}/${f}`, "utf8");
  for (const re of [...ENGINE, ...(f === "content.js" ? CONTENT_ONLY : [])])
    if (re.test(src)) problems.push(`${f}: matches ${re}`);
}
const contentSize = readFileSync(`${DIST}/content.js`).length;
if (contentSize > 20_000)
  problems.push(`content.js is ${contentSize} bytes (> 20 KB): what got bundled?`);

// 4) Product name injected at build (src/lib/core/app.ts): no placeholder may ship.
for (const f of ["manifest.json", "options.html"])
  if (/%(APP|EXTENSION)_NAME%/.test(readFileSync(`${DIST}/${f}`, "utf8")))
    problems.push(`${f}: name placeholder not replaced`);

// 5) Manifest: exact permissions and match patterns, nothing more.
const m = JSON.parse(readFileSync(`${DIST}/manifest.json`, "utf8"));
const expect = (what: string, got: unknown, want: unknown) => {
  if (!isDeepStrictEqual(got, want))
    problems.push(`manifest ${what}: ${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`);
};
expect("permissions", m.permissions, ["storage"]);
expect("host_permissions", m.host_permissions, ["https://www.chess.com/*"]);
expect("optional_permissions", m.optional_permissions, undefined);
expect("content_scripts", m.content_scripts, [
  {
    matches: ["https://www.chess.com/game/live/*", "https://www.chess.com/game/daily/*"],
    js: ["content.js"],
    run_at: "document_idle",
  },
]);
expect("web_accessible_resources", m.web_accessible_resources, undefined);
expect("content_security_policy", m.content_security_policy, {
  extension_pages: "script-src 'self'; object-src 'self'",
});

if (problems.length) {
  for (const p of problems) console.error(`✗ ${p}`);
  process.exit(1);
}
console.log(
  `✓ extension bundle clean (content.js ${contentSize} B): no engine, no network in content script, exact permissions`,
);
