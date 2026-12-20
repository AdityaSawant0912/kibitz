// Builds the extension into extension/dist: one self-contained IIFE per entry (content scripts
// can't be ES modules), then copies the manifest, options page and icons.
// Usage: node extension/build.ts [--zip]   (EXT_APP_URL overrides the default app origin)
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { APP_NAME, EXTENSION_NAME } from "../src/lib/core/app.ts";
import { validAppUrl } from "./src/messages.ts";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, "dist");
const wanted = process.env.EXT_APP_URL || "https://kibitz.adityasawant.dev";
const appUrl = validAppUrl(wanted);
if (appUrl !== wanted)
  throw new Error(`EXT_APP_URL must be a bare https origin (or http://localhost): ${wanted}`);

rmSync(out, { recursive: true, force: true });
const entries = {
  content: "src/content/index.ts",
  background: "src/background.ts",
  options: "src/options/options.ts",
};
for (const [name, entry] of Object.entries(entries)) {
  await build({
    configFile: false,
    logLevel: "warn",
    root: here,
    define: { __APP_URL__: JSON.stringify(appUrl) },
    build: {
      outDir: out,
      emptyOutDir: false,
      minify: true,
      target: "chrome120",
      lib: {
        entry: resolve(here, entry),
        formats: ["iife"],
        name: `kibitz_${name}`,
        fileName: () => `${name}.js`,
      },
    },
  });
}
// Product name comes only from src/lib/core/app.ts (APP_NAME rule).
const named = (file: string) =>
  readFileSync(resolve(here, file), "utf8")
    .replaceAll("%EXTENSION_NAME%", EXTENSION_NAME)
    .replaceAll("%APP_NAME%", APP_NAME);
const manifest = JSON.parse(named("manifest.json"));
manifest.version = JSON.parse(readFileSync(resolve(here, "../package.json"), "utf8")).version;
writeFileSync(resolve(out, "manifest.json"), JSON.stringify(manifest, null, 2));
writeFileSync(resolve(out, "options.html"), named("src/options/options.html"));
mkdirSync(resolve(out, "icons"), { recursive: true });
cpSync(resolve(here, "public/icons"), resolve(out, "icons"), { recursive: true });
console.log(`extension built → ${out} (app ${appUrl})`);
