// Chrome Web Store screenshots: 1280x800 JPEG (no alpha). Uses the local production build
// (`pnpm build && pnpm start` on :3000) and the recorded chess.com fixtures (no network).
// Usage: node scripts/store-screenshots.ts   → extension/store/*.jpg
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Page } from "@playwright/test";

const BASE = "http://localhost:3000";
const OUT = "extension/store";
const archives = readFileSync("tests/fixtures/chesscom/archives.json", "utf8");
const month = readFileSync("tests/fixtures/chesscom/month.json", "utf8");
const MONTH = (JSON.parse(archives).archives as string[]).at(-1)!.slice(-7);
const game = JSON.parse(month).games.find((g: { rules: string }) => g.rules === "chess");
const gameId = game.url.split("/").pop() as string;

async function mockApi(page: Page) {
  await page.route("https://api.chess.com/**", (route) => {
    const url = route.request().url();
    const body = url.endsWith("/archives")
      ? archives
      : url.endsWith(`/games/${MONTH}`)
        ? month
        : /\/games\/\d{4}\/\d{2}$/.test(url)
          ? '{"games":[]}'
          : "{}";
    return route.fulfill({
      contentType: "application/json",
      body,
      headers: { "access-control-allow-origin": "*" },
    });
  });
}

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `${OUT}/${name}.jpg`, type: "jpeg", quality: 92 });

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
});
const page = await ctx.newPage();
await mockApi(page);

// 1) Review: finished analysis, a few moves in so labels and the best-move arrow show.
await page.goto(`${BASE}/review/${gameId}?u=hikaru&t=${game.end_time}`);
await page
  .getByRole("img", { name: /accuracy: \d/ })
  .nth(1)
  .waitFor({ timeout: 300_000 });
await page.getByRole("heading", { level: 1 }).focus();
for (let i = 0; i < 18; i++) await page.keyboard.press("ArrowRight");
await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); // no focus ring
await page.mouse.move(0, 0);
await page.waitForTimeout(500);
await shot(page, "1-review");

// 2) Games list (the review above now shows as reviewed).
await page.goto(`${BASE}/games/hikaru`);
await page.locator(`a[href^="/review/"]`).first().waitFor();
await page.waitForTimeout(500);
await shot(page, "2-games");

// 3) Extension options page (chrome.storage stubbed).
const opts = await ctx.newPage();
await opts.addInitScript(() => {
  (globalThis as unknown as { chrome: unknown }).chrome = {
    storage: {
      sync: {
        get: async () => ({ username: "", mode: "toast" }),
        set: async () => {},
        clear: async () => {},
      },
    },
  };
});
await opts.goto(pathToFileURL(resolve("extension/dist/options.html")).href);
await opts.waitForTimeout(300);
await shot(opts, "3-options");

await browser.close();
console.log(`✓ screenshots → ${OUT}/`);
