import { expect, test } from "@playwright/test";

test("home page renders app name", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kibitz");
});
