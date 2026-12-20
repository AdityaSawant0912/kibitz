import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const theme of ["dark", "light"] as const)
  for (const path of ["/", "/games", "/settings", "/privacy", "/nope-404"])
    test(`a11y ${theme} ${path}`, async ({ page }) => {
      await page.addInitScript((t) => {
        localStorage.setItem(
          "kibitz.settings",
          JSON.stringify({ state: { theme: t }, version: 1 }),
        );
      }, theme);
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(
        axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`),
      ).toEqual([]);
    });

test("settings persist and apply", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("radio", { name: "Light" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("settings import: validates, previews, then writes", async ({ page }) => {
  await page.goto("/settings");
  const input = page.locator('input[type="file"]');
  await input.setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"nope":1}'),
  });
  await expect(page.getByText(/Import failed: not a .* export file/)).toBeVisible();
  const good = { app: "kibitz", version: 1, games: [], reviews: [], evals: [] };
  await input.setInputFiles({
    name: "ok.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(good)),
  });
  await expect(page.getByText(/Import 0 games, 0 reviews/)).toBeVisible();
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.getByText("Imported 0 games and 0 reviews.")).toBeVisible();
});
