import { expect, test } from "@playwright/test";
import { APP_NAME } from "../../src/lib/core/app";

test("home page renders, username form routes to games", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(new RegExp(`^${APP_NAME}`));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.route("https://api.chess.com/**", (r) => r.fulfill({ json: { archives: [] } }));
  await page.getByLabel("chess.com username").fill("Some_User");
  await page.getByRole("button", { name: /Review my games/ }).click();
  await expect(page).toHaveURL(/\/games\/some_user$/i);
});
