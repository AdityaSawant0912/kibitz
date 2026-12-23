import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const sq = (page: import("@playwright/test").Page, s: string) =>
  page.locator(`[data-square="${s}"]:visible`); // a left page stays mounted, hidden

test("analyze: play, engine, setup, PGN chooser, full review, a11y", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/analyze");
  await expect(page.getByRole("heading", { name: "Analyze", level: 1 })).toBeVisible();

  // Click-to-move.
  await sq(page, "e2").click();
  await expect(sq(page, "e4")).toHaveAttribute("aria-label", /legal move/);
  await sq(page, "e4").click();
  await expect(page.getByRole("button", { name: "e4", exact: true })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "FEN", exact: true })).toHaveValue(
    /4P3\/8\/PPPP1PPP\/RNBQKBNR b KQkq/,
  );

  // Drag-to-move (mouse): e7 → e5 without selecting first.
  const box = async (s: string) => (await sq(page, s).boundingBox())!;
  const a = await box("e7");
  const b = await box("e5");
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByRole("button", { name: "e5", exact: true })).toBeVisible();
  // ...and a plain click still works right after a drag.
  await sq(page, "g1").click();
  await sq(page, "f3").click();
  await expect(page.getByRole("button", { name: "Nf3", exact: true })).toBeVisible();

  // Engine is off until asked; then shows lines.
  const sw = page.getByRole("switch");
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await sw.click();
  await expect(page.getByText(/depth \d+/)).toBeVisible({ timeout: 30_000 });
  await sw.click();

  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual(
    [],
  );

  // Setup editor: kings only, black to move.
  await page.getByRole("button", { name: "Set up position" }).click();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.getByRole("radio", { name: "White king" }).click();
  await sq(page, "g1").click();
  await page.getByRole("radio", { name: "Black king" }).click();
  await sq(page, "g8").click();
  await page.getByLabel("Side to move").selectOption("b");
  await page.getByRole("button", { name: /^Done/ }).click();
  await expect(page.getByRole("textbox", { name: "FEN", exact: true })).toHaveValue(
    "6k1/8/8/8/8/8/8/6K1 b - - 0 1",
  );

  // Invalid FEN → error, not a crash.
  await page.getByLabel("PGN or FEN").fill("not a fen");
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: /\w/ })).toBeVisible();

  // Bare SAN without move numbers is a PGN, not a FEN.
  await page.getByLabel("PGN or FEN").fill("e4 e5 Nf3 Nc6");
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await expect(page.getByRole("button", { name: "Nc6", exact: true })).toBeVisible();

  // Two games → chooser.
  const two = `[White "Ann"]\n[Black "Bob"]\n[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0\n\n[White "Cy"]\n[Black "Di"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1\n`;
  await page.getByLabel("PGN or FEN").fill(two);
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await expect(page.getByText("2 games found")).toBeVisible();
  await page.getByRole("button", { name: /Cy – Di/ }).click();
  await expect(page.getByRole("button", { name: "Qh4#" })).toBeVisible();

  await page.getByRole("button", { name: "Run full review" }).click();
  await expect(page).toHaveURL(/\/review\/pgn-/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Cy");
  await expect(page.getByRole("img", { name: /accuracy: \d/ }).first()).toBeVisible({
    timeout: 120_000,
  });
});

test("promotion asks which piece", async ({ page }) => {
  await page.goto("/analyze");
  // Retry: text typed before hydration is dropped (WebKit).
  await expect(async () => {
    await page.getByLabel("PGN or FEN").fill(""); // same text again would fire no input event
    await page.getByLabel("PGN or FEN").fill("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
    await page.getByRole("button", { name: "Load", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "FEN", exact: true })).toHaveValue(/^4k3\/P7/, {
      timeout: 1000,
    });
  }).toPass();
  await sq(page, "a7").click();
  await sq(page, "a8").click();
  const picker = page.getByRole("dialog", { name: "Promote to" });
  await expect(picker).toBeVisible();
  await picker.getByRole("button", { name: "knight" }).click();
  await expect(page.getByRole("button", { name: "a8=N", exact: true })).toBeVisible();

  // Same on the review page, where another piece than the game's starts your own line.
  await page.getByRole("button", { name: "Run full review" }).click();
  await expect(page.getByRole("img", { name: /Starting position/ })).toBeVisible();
  await sq(page, "a7").click();
  await sq(page, "a8").click();
  await picker.getByRole("button", { name: "queen" }).click();
  await expect(page.getByRole("img", { name: /Your line: position after a8=Q/ })).toBeVisible();
  await expect(page.getByText("+9 points ahead")).toBeVisible(); // a promotion counts too
});

test("loading another position drops the selected piece", async ({ page }) => {
  await page.goto("/analyze");
  await expect(async () => {
    await sq(page, "g1").click();
    await expect(sq(page, "g1")).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass();
  await page.getByLabel("PGN or FEN").fill("e4 e5");
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await expect(page.getByRole("button", { name: "e5", exact: true })).toBeVisible();
  await expect(page.locator('[data-square][aria-pressed="true"]')).toHaveCount(0);
});
