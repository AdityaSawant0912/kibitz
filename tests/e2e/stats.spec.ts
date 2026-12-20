import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Seed the app's IndexedDB (created by Dexie on first visit) with synthetic reviews.
async function seed(page: Page, n: number) {
  await page.evaluate(async (n) => {
    const open = () =>
      new Promise<IDBDatabase>((res, rej) => {
        const r = indexedDB.open("kibitz");
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    let idb = await open();
    for (let i = 0; !idb.objectStoreNames.contains("reviews") && i < 50; i++) {
      idb.close();
      await new Promise((r) => setTimeout(r, 100));
      idb = await open();
    }
    const tx = idb.transaction(["games", "reviews"], "readwrite");
    const day = 86400;
    for (let i = 0; i < n; i++) {
      const id = `seed-${i}`;
      const white = i % 2 ? "opp" + i : "Tester";
      const black = i % 2 ? "Tester" : "opp" + i;
      const me = i % 2 ? "b" : "w";
      const result = i === 0 ? "0-1" : i % 2 ? "0-1" : "1-0"; // game 0 lost, rest won
      const end = 1_780_000_000 + i * day;
      const label = i === 0 ? "blunder" : "best";
      const moves = Array.from({ length: 10 }, (_, j) => ({
        ply: j,
        color: j % 2 ? "b" : "w",
        san: "x",
        uci: "a2a3",
        label: j % 2 === (me === "w" ? 0 : 1) ? label : "good",
        phase: j < 6 ? "opening" : "middlegame",
        clockMs: 60_000 - j * 1000,
        timeSpentMs: 1000,
        epBefore: 0.5,
        epAfter: 0.5,
        epLoss: 0,
        accuracy: 100,
      }));
      const acc = 60 + i * 5; // 60, 65, ... ; mean of 6 = 72.5
      const sum = (a: number) => ({ accuracy: a, accuracyByPhase: { opening: a }, counts: {} });
      tx.objectStore("games").put({
        id,
        endTime: end,
        addedAt: 0,
        username: "tester",
        game: {
          id,
          source: "chesscom",
          white: { name: white },
          black: { name: black },
          result,
          endTime: end,
          initialFen: "",
          plies: [],
        },
        summary: {
          timeClass: i < 4 ? "blitz" : "rapid",
          rated: true,
          openingName: i < 3 ? "Italian Game" : "Sicilian Defense",
        },
      });
      tx.objectStore("reviews").put({
        key: `${id}|seed`,
        gameId: id,
        createdAt: 0,
        review: {
          schemaVersion: 1,
          classifierVersion: 1,
          gameId: id,
          engine: { name: "seed", version: "0", multipv: 2 },
          settingsHash: "seed",
          createdAt: 0,
          moves,
          winPcts: [],
          summary: { w: sum(me === "w" ? acc : 50), b: sum(me === "b" ? acc : 50) },
          phaseBoundaries: {},
          keyMoments: [],
        },
      });
    }
    await new Promise((res) => (tx.oncomplete = res));
    idb.close();
  }, n);
}

test("stats: empty state, seeded charts, filters, a11y", async ({ page }) => {
  await page.goto("/stats/Tester");
  await expect(page.getByText("No analyzed games yet")).toBeVisible();
  await expect(page.getByRole("link", { name: "Analyze games" })).toHaveAttribute(
    "href",
    "/games/Tester",
  );

  await seed(page, 6);
  await page.reload();
  await expect(page.getByText("6 analyzed games on this device")).toBeVisible();
  await expect(page.getByText("6 of 6 games")).toBeVisible();
  // Spot-check reconciliation: unweighted mean of seeded per-game accuracy.
  const avg = page.getByText("Average accuracy").locator("..");
  await expect(avg).toContainText("72.5");
  await expect(avg).toContainText("Over 6 games · score 83%");
  await expect(page.getByText("Best game", { exact: true }).locator("..")).toContainText("85.0");
  await expect(page.getByRole("img", { name: /Accuracy over 6 games/ })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Italian Game" })).toBeVisible();
  // Keyboard path to a game: the trend table view has links.
  await page.getByText("Show as table").first().click();
  await expect(page.getByRole("link", { name: /Open review of game on/ }).first()).toHaveAttribute(
    "href",
    /\/review\/seed-/,
  );

  await page.getByLabel("Time control").selectOption("rapid");
  await expect(page.getByText("2 of 6 games")).toBeVisible();
  await expect(avg).toContainText("82.5");
  await page.getByLabel("Time control").selectOption("all");
  await page.getByLabel("Result").selectOption("loss");
  await expect(page.getByText("1 of 6 games")).toBeVisible();
  await expect(page.getByText("Blunders per game").locator("..")).toContainText("5.00");

  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual(
    [],
  );

  // Light theme: contrast again, then screenshots at desktop and phone widths.
  await page.getByLabel("Result").selectOption("any");
  for (const theme of ["dark", "light"] as const) {
    await page.evaluate(
      (t) =>
        localStorage.setItem(
          "kibitz.settings",
          JSON.stringify({ state: { theme: t }, version: 1 }),
        ),
      theme,
    );
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(page.getByText("6 of 6 games")).toBeVisible();
    if (theme === "light") {
      const ax = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(
        ax.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`),
      ).toEqual([]);
    }
    for (const w of [1440, 390]) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.screenshot({
        path: `docs/screenshots/phase-6-stats-${w}-${theme}.png`,
        fullPage: true,
      });
    }
  }
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.getByLabel("From").fill("2099-01-01");
  await expect(page.getByText("No analyzed games match these filters.")).toBeVisible();
});
