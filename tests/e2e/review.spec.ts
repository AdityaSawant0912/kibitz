import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { Chess } from "chess.js";
import { readFileSync } from "node:fs";

// chess.com Published-Data API mocked with recorded responses (no network).
const archives = readFileSync("tests/fixtures/chesscom/archives.json", "utf8");
const month = readFileSync("tests/fixtures/chesscom/month.json", "utf8");
const firstChess = JSON.parse(month).games.find((g: { rules: string }) => g.rules === "chess");
const gameId = firstChess.url.split("/").pop() as string;
const MONTH = (JSON.parse(archives).archives as string[]).at(-1)!.slice(-7); // "YYYY/MM" of month.json

async function mockApi(page: Page, monthTag = MONTH) {
  await page.route("https://api.chess.com/**", (route) => {
    const url = route.request().url();
    const body = url.endsWith("/archives")
      ? archives
      : url.endsWith(`/games/${monthTag}`)
        ? month
        : /\/games\/\d{4}\/\d{2}$/.test(url)
          ? '{"games":[]}'
          : "{}";
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body,
      headers: { "access-control-allow-origin": "*" },
    });
  });
}

test.describe.configure({ mode: "serial" });

test("games list → review: progressive analysis, labels, keyboard, a11y", async ({ page }) => {
  test.setTimeout(240_000);
  await mockApi(page);
  await page.goto("/games/hikaru");
  const link = page.locator(`a[href^="/review/${gameId}"]`);
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/review/${gameId}`));

  // Board renders before analysis completes.
  await expect(page.getByRole("img", { name: /Starting position/ })).toBeVisible({
    timeout: 15_000,
  });
  // Analysis completes → accuracy numbers (not "—") for both players.
  await expect(page.getByRole("img", { name: /accuracy: \d/ })).toHaveCount(2, {
    timeout: 200_000,
  });

  // Summary is the landing tab; the one eval graph sits above the tabs, with clickable markers.
  await expect(page.getByRole("tab", { name: "Summary" })).toHaveAttribute("aria-selected", "true");
  const graph = page.getByRole("region", { name: "Evaluation graph" });
  await expect(graph).toHaveCount(1);
  await expect(page.locator("#panel-summary svg[viewBox='0 0 1000 200']")).toHaveCount(0);
  const [graphBox, tabsBox] = [
    await graph.boundingBox(),
    await page.getByRole("tablist").boundingBox(),
  ];
  expect(graphBox!.y + graphBox!.height).toBeLessThanOrEqual(tabsBox!.y);
  const marker = graph.getByRole("button").first();
  const move = (await marker.getAttribute("aria-label"))!.split(":")[0]; // "12… Qxc5"
  await marker.click();
  await expect(page.getByRole("img", { name: `Position after ${move}` })).toBeVisible();
  await page.keyboard.press("Home");
  await page.getByRole("tab", { name: "Summary" }).click();
  await page.getByRole("heading", { level: 1 }).focus();
  // Keyboard: → steps one ply (and switches to the Moves tab); move list marks it current.
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Moves" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("img", { name: /Position after 1\. / })).toBeVisible();
  await page.getByRole("tab", { name: "Moves" }).click();
  await expect(page.locator('[aria-current="true"]')).toHaveCount(1);
  // (Home/End switch tabs while a tab has focus — ARIA tabs pattern — so move focus off it.)
  await page.getByRole("heading", { level: 1 }).focus();
  await page.keyboard.press("End");
  await page.keyboard.press("Home");
  await expect(page.getByRole("img", { name: /Starting position/ })).toBeVisible();

  // Your own line: a move that isn't the game's branches off; ← steps back to the game.
  await page.locator('[data-square="h2"]').click();
  await page.locator('[data-square="h3"]').click();
  await expect(page.getByRole("img", { name: /Your line: position after h3/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Back to game" })).toBeVisible();
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  await page.getByRole("heading", { level: 1 }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("img", { name: /Starting position/ })).toBeVisible();
});

test("desktop: page is frozen; stepping scrolls only the move list", async ({ page }) => {
  await mockApi(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/review/${gameId}?u=hikaru&t=${firstChess.end_time}`);
  await expect(page.getByRole("img", { name: /Starting position/ })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.locator("body > footer")).toBeHidden();
  await page.keyboard.press("ArrowRight"); // switches to the Moves tab
  await page.keyboard.press("End");
  const last = page.locator('ol[aria-label="Moves"] [aria-current="true"]');
  await expect(last).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  for (const height of [900, 700, 620]) {
    await page.setViewportSize({ width: 1440, height });
    const over = await page.evaluate(() => {
      const main = document.querySelector("#main")!;
      return Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        main.scrollHeight - main.clientHeight,
      );
    });
    expect(over, `overflow at ${height}px`).toBeLessThanOrEqual(0);
  }
  // Controls sit under the review panel, not under the board.
  const panel = (await page.getByRole("region", { name: "Review" }).boundingBox())!;
  const next = (await page.getByRole("button", { name: "Next move (→)" }).boundingBox())!;
  expect(next.y).toBeGreaterThanOrEqual(panel.y + panel.height);
  expect(next.x).toBeGreaterThanOrEqual(panel.x);
  // Other pages get their footer and scrolling back (Next keeps the review page mounted, hidden).
  await page.getByRole("link", { name: "Settings" }).first().click();
  await expect(page).toHaveURL(/\/settings/);
  await expect(page.locator("body > footer")).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.body).overflowY)).not.toBe("hidden");
});

test("board input: select, drag, illegal drop, position changing mid-drag", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  await mockApi(page);
  await page.goto(`/review/${gameId}?u=hikaru&t=${firstChess.end_time}`);
  await expect(page.getByRole("img", { name: /Starting position/ })).toBeVisible({
    timeout: 15_000,
  });
  const sq = (s: string) => page.locator(`[data-square="${s}"]`);
  const selected = page.locator('[data-square][aria-pressed="true"]');
  const moveTo = async (s: string) => {
    const b = (await sq(s).boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 });
  };
  const drag = async (from: string, to: string) => {
    await moveTo(from);
    await page.mouse.down();
    await moveTo(to);
    await page.mouse.up();
  };
  const pgn = new Chess();
  pgn.loadPgn(firstChess.pgn);
  const first = pgn.history({ verbose: true })[0];
  await sq("h2").click();
  await expect(selected).toHaveCount(1);
  await expect(sq("h4")).toHaveAttribute("aria-label", /legal move/);
  await page.keyboard.press("ArrowRight");
  await expect(selected).toHaveCount(0);
  await page.keyboard.press("ArrowLeft"); // same position again: still nothing selected
  await expect(page.getByRole("img", { name: /Starting position/ })).toBeVisible();
  await expect(selected).toHaveCount(0);

  await drag("h2", "h6"); // illegal
  await expect(page.getByRole("img", { name: /Starting position/ })).toBeVisible();
  await expect(selected).toHaveCount(0);
  await drag("h2", "h3"); // legal, not the game's move
  await expect(page.getByRole("img", { name: /Your line: position after h3/ })).toBeVisible();
  await page.keyboard.press("Home");

  await drag(first.from, first.to); // the game's own move: follows the game, no side line
  await expect(page.getByRole("img", { name: /^Position after 1\. / })).toBeVisible();
  await expect(page.getByRole("button", { name: "Back to game" })).toHaveCount(0);
  await page.keyboard.press("Home");

  // The dragged piece leaves its square (→ plays the game's move): the drag ends, no crash.
  await moveTo(first.from);
  await page.mouse.down();
  await moveTo("e5");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("img", { name: /^Position after 1\. / })).toBeVisible();
  await moveTo("h5");
  await page.mouse.up();
  expect(pageErrors).toEqual([]);
  await page.keyboard.press("Home");

  // Picking a piece up pauses autoplay.
  const play = page.getByRole("button", { name: "Play / pause (Space)" });
  await play.click();
  await expect(play).toHaveAttribute("aria-pressed", "true");
  await moveTo("h2");
  await page.mouse.down();
  await moveTo("h4");
  await expect(play).toHaveAttribute("aria-pressed", "false");
  await page.mouse.up();
});

test("live engine: always on, eval bar follows your own line", async ({ page }) => {
  test.setTimeout(120_000);
  await mockApi(page);
  await page.goto(`/review/${gameId}?u=hikaru&t=${firstChess.end_time}`);
  const engine = page.getByRole("region", { name: "Engine" });
  await expect(engine.getByText(/depth \d+/)).toBeVisible({ timeout: 30_000 }); // nothing to press
  await expect(engine.getByRole("switch")).toHaveCount(0);
  await expect(engine.getByRole("listitem")).toHaveCount(3);
  const bar = page.getByRole("meter", { name: "Evaluation" });
  await expect(bar).toHaveCount(1); // beside the board only

  const play = async (from: string, to: string) => {
    await page.locator(`[data-square="${from}"]`).click();
    await page.locator(`[data-square="${to}"]`).click();
  };
  await play("f2", "f3");
  await expect(page.getByRole("img", { name: /Your line: position after f3/ })).toBeVisible();
  await expect(bar).toHaveAttribute("aria-valuetext", /^[+−]?\d+\.\d /, { timeout: 15_000 });
  await play("e7", "e5");
  await play("g2", "g4");
  await expect(bar).toHaveAttribute("aria-valuetext", /^−M1 /, { timeout: 15_000 });
  await play("d8", "h4");
  await expect(bar).toHaveAttribute("aria-valuetext", "0-1 (White 0%)");
  await expect(engine.getByText("Checkmate")).toBeVisible();
});

test("captured pieces and material lead beside the names", async ({ page }) => {
  await mockApi(page);
  await page.goto(`/review/${gameId}?u=hikaru&t=${firstChess.end_time}`);
  await expect(page.getByRole("img", { name: /Starting position/ })).toBeVisible({
    timeout: 15_000,
  });
  const captured = page.getByRole("img", { name: /^Captured by/ });
  const ahead = page.getByText(/^\+\d+ points? ahead$/);
  const play = async (from: string, to: string) => {
    await page.locator(`[data-square="${from}"]`).click();
    await page.locator(`[data-square="${to}"]`).click();
  };
  await play("e2", "e4");
  await play("d7", "d5");
  await expect(page.getByRole("img", { name: /position after d5/ })).toBeVisible();
  await expect(captured).toHaveCount(0);
  await expect(ahead).toHaveCount(0);
  await play("e4", "d5");
  await expect(page.getByRole("img", { name: "Captured by White: 1 pawn" })).toBeVisible();
  await expect(captured).toHaveCount(1);
  await expect(ahead).toHaveText(["+1 point ahead"]); // only the side that is ahead, never "−1"
  await play("d8", "d5");
  await expect(page.getByRole("img", { name: "Captured by Black: 1 pawn" })).toBeVisible();
  await expect(ahead).toHaveCount(0); // level again
  await play("b1", "c3");
  await play("d5", "e5");
  await play("f1", "e2");
  await play("e5", "c3");
  await expect(
    page.getByRole("img", { name: "Captured by Black: 1 pawn, 1 knight" }),
  ).toBeVisible();
  await expect(ahead).toHaveText(["+3 points ahead"]);
  await page.keyboard.press("Home"); // leaves the side line
  await expect(captured).toHaveCount(0);

  // Phone, end of the game (most captures): the names still have room.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.keyboard.press("End");
  await expect(captured).toHaveCount(2);
  for (const name of [firstChess.white.username, firstChess.black.username]) {
    const box = await page
      .getByRole("region", { name: "Board" })
      .getByText(name, { exact: true })
      .boundingBox();
    expect(box!.width, name).toBeGreaterThan(40);
  }
});

test("phone: long engine lines don't widen the page", async ({ page }) => {
  await mockApi(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/review/${gameId}?u=hikaru&t=${firstChess.end_time}`);
  const engine = page.getByRole("region", { name: "Engine" });
  await expect(engine.getByText(/depth (1[2-9]|2\d)/)).toBeVisible({ timeout: 30_000 });
  const wide = await page.evaluate(() =>
    Math.max(
      ...[...document.querySelectorAll("#main section")].map(
        (e) => e.getBoundingClientRect().right,
      ),
    ),
  );
  expect(wide).toBeLessThanOrEqual(390);
});

const SIZES = [
  { name: "1440", width: 1440, height: 900 },
  { name: "1024", width: 1024, height: 768 },
  { name: "390", width: 390, height: 844 },
];

for (const theme of ["dark", "light"] as const) {
  test(`screenshots ${theme}`, async ({ page }) => {
    test.setTimeout(240_000);
    await mockApi(page);
    await page.goto(`/review/${gameId}?u=hikaru&t=${firstChess.end_time}`);
    await expect(page.getByRole("img", { name: /accuracy: \d/ })).toHaveCount(2, {
      timeout: 200_000,
    });
    await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
    for (let i = 0; i < 24; i++) await page.keyboard.press("ArrowRight");
    for (const s of SIZES) {
      await page.setViewportSize({ width: s.width, height: s.height });
      await page.waitForTimeout(300);
      await page.screenshot({
        path: `docs/screenshots/phase-4-review-${s.name}-${theme}.png`,
        fullPage: s.width < 1100,
      });
      if (theme === "light") {
        const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
        expect(
          axe.violations.flatMap((v) =>
            v.nodes.map((n) => `${v.id}: ${n.target} ${n.any[0]?.message ?? ""}`),
          ),
          `axe @${s.name} light`,
        ).toEqual([]);
      }
    }
  });
}

test("cancel → resume, focus kept, error state", async ({ page }) => {
  test.setTimeout(240_000);
  await mockApi(page);
  await page.goto(`/review/${gameId}?u=hikaru&t=${firstChess.end_time}`);
  await page.getByRole("button", { name: "Cancel" }).click({ timeout: 30_000 });
  const resume = page.getByRole("button", { name: /Analysis stopped · Resume/ });
  await expect(resume).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await resume.click();
  await expect(page.getByRole("img", { name: /accuracy: \d/ })).toHaveCount(2, {
    timeout: 200_000,
  });

  // Space at the end doesn't leave autoplay armed.
  await page.keyboard.press("End");
  await page.keyboard.press("Space");
  const play = page.getByRole("button", { name: "Play / pause (Space)" });
  await expect(play).toHaveAttribute("aria-pressed", "false");
  await play.click(); // at the end: must not arm autoplay
  await expect(play).toHaveAttribute("aria-pressed", "false");

  // Unknown game, no player hint → friendly error.
  await page.goto("/review/does-not-exist");
  await expect(page.getByRole("heading", { name: /Couldn.t open this game/ })).toBeVisible();
});

test("games: filters, table view, batch queue", async ({ page }) => {
  test.setTimeout(300_000);
  await mockApi(page);
  await page.goto("/games/hikaru");
  await expect(page.getByText("5 games shown").first()).toBeVisible();
  await page.getByLabel("Time control").selectOption("rapid");
  await expect(page.getByText("1 game shown").first()).toBeVisible();
  await page.getByRole("radio", { name: "table" }).click();
  await expect(page.getByRole("table")).toContainText("Jynxzii");

  await page.getByRole("button", { name: "Analyze all shown (1)" }).click();
  await expect(page.getByRole("link", { name: /Batch analysis:/ })).toBeVisible();
  await expect(page.getByRole("table").getByText("✓ Reviewed")).toBeVisible({ timeout: 240_000 });
  await expect(page.getByRole("link", { name: /Batch analysis:/ })).toHaveCount(0);

  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual(
    [],
  );
});

test("games: date range and ticking games for batch analysis", async ({ page }) => {
  // Serve the games under the month they were really played in: the range picks archives by month.
  const [y, m] = new Date(firstChess.end_time * 1000).toISOString().split("-");
  await mockApi(page, `${y}/${m}`);
  await page.goto("/games/hikaru");
  await expect(page.getByText("5 games shown").first()).toBeVisible();
  await page.getByLabel("To", { exact: true }).fill(`${y}-${m}-15`);
  await expect(page.getByText("3 games shown").first()).toBeVisible();
  await page.getByLabel("From", { exact: true }).fill(`${y}-${m}-05`);
  await expect(page.getByText("1 game shown").first()).toBeVisible();
  await page.getByLabel("From", { exact: true }).fill("");
  await expect(page.getByText("3 games shown").first()).toBeVisible();

  // Ticking a card must not follow the card's link; the button then covers only ticked games.
  await page
    .getByRole("checkbox", { name: /Select game vs/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/games\/hikaru$/);
  await expect(page.getByRole("button", { name: "Analyze selected (1)" })).toBeVisible();
  const all = page.getByRole("checkbox", { name: "Select all" });
  await all.click();
  await expect(page.getByRole("button", { name: "Analyze selected (3)" })).toBeVisible();
  await all.click();
  await expect(page.getByRole("button", { name: "Analyze all shown (3)" })).toBeVisible();

  await page.getByRole("radio", { name: "table" }).click();
  await page
    .getByRole("checkbox", { name: /Select game vs/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Analyze selected (1)" }).click();
  await expect(page.getByRole("link", { name: /Batch analysis:.* 1 left/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Analyze all shown (2)" })).toBeVisible();
});

test("queue: pause survives reload, resume finishes", async ({ page }) => {
  test.setTimeout(300_000);
  await mockApi(page);
  await page.goto("/games/hikaru");
  await page.getByLabel("Time control").selectOption("bullet");
  await page.getByRole("button", { name: /Analyze all shown \(1\)/ }).click();
  await page.getByRole("button", { name: "Pause batch analysis" }).click();
  await expect(page.getByRole("link", { name: /Batch analysis: Paused/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: /Batch analysis: Paused · 1 left/ })).toBeVisible();
  await page.getByRole("button", { name: "Resume batch analysis" }).click();
  await expect(page.getByRole("link", { name: /Batch analysis:/ })).toHaveCount(0, {
    timeout: 240_000,
  });
  await page.getByLabel("Time control").selectOption("bullet");
  await expect(page.getByText("✓ Reviewed")).toBeVisible();
});

test("opened by the extension: waits for the archive to publish the game", async ({ page }) => {
  test.setTimeout(240_000);
  let monthCalls = 0;
  await page.route("https://api.chess.com/**", (route) => {
    const url = route.request().url();
    const lagging = url.endsWith(`/games/${MONTH}`) && ++monthCalls === 1; // first look: not there yet
    const body = url.endsWith("/archives")
      ? archives
      : url.endsWith(`/games/${MONTH}`) && !lagging
        ? month
        : '{"games":[]}';
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body,
      headers: { "access-control-allow-origin": "*" },
    });
  });
  await page.goto(`/review/${gameId}?src=ext&u=hikaru`);
  await expect(page.getByText(/Waiting for chess.com to publish this game/)).toBeVisible();
  await expect(page.getByRole("img", { name: /accuracy: \d/ })).toHaveCount(2, {
    timeout: 200_000,
  });
  expect(monthCalls).toBeGreaterThan(1);
});

test("opened by the extension: archive never shows the game → review from the page's move list", async ({
  page,
}) => {
  test.setTimeout(240_000);
  // chess.com unreachable the whole time (also exercises "a failed try is just a miss").
  await page.route("https://api.chess.com/**", (route) => route.abort("internetdisconnected"));
  const pgn =
    '[White "Ann"]\n[Black "Bob"]\n[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0\n';
  await page.goto(`/review/999000111?src=ext&u=Ann#pgn=${encodeURIComponent(pgn)}`);
  await expect(page.getByText(/Waiting for chess.com to publish this game/)).toBeVisible();
  await expect(page.getByRole("img", { name: /accuracy: \d/ })).toHaveCount(2, {
    timeout: 200_000,
  });
  await expect(page.getByText("Ann").first()).toBeVisible();
});

test("opened by the extension with an unknown username: fails at once, no 2-minute wait", async ({
  page,
}) => {
  await page.route("https://api.chess.com/**", (route) =>
    route.fulfill({ status: 404, json: {}, headers: { "access-control-allow-origin": "*" } }),
  );
  await page.goto(`/review/${gameId}?src=ext&u=nobody_here_1`);
  await expect(page.getByRole("heading", { name: /Couldn.t open this game/ })).toBeVisible({
    timeout: 10_000,
  });
});
