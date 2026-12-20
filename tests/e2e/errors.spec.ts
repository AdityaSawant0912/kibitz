import { expect, test } from "@playwright/test";

const cors = { "access-control-allow-origin": "*" };

test("unknown chess.com user → friendly message and a way back", async ({ page }) => {
  await page.route("https://api.chess.com/**", (r) =>
    r.fulfill({ status: 404, headers: cors, json: { message: "not found" } }),
  );
  await page.goto("/games/no_such_player_123");
  await expect(
    page.getByRole("alert").filter({ hasText: /No chess.com player called/ }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Try another username" })).toHaveAttribute(
    "href",
    "/games",
  );
});

test("rate limited → clear message and Retry", async ({ page }) => {
  test.setTimeout(60_000);
  await page.route("https://api.chess.com/**", (r) =>
    r.fulfill({ status: 429, headers: cors, json: {} }),
  );
  await page.goto("/games/hikaru");
  await expect(page.getByRole("alert").filter({ hasText: /rate limit/i })).toBeVisible({
    timeout: 45_000,
  });
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
});

test("offline → network message, Retry recovers", async ({ page }) => {
  let offline = true;
  await page.route("https://api.chess.com/**", (r) =>
    offline
      ? r.abort("internetdisconnected")
      : r.fulfill({
          headers: cors,
          json: r.request().url().endsWith("/archives") ? { archives: [] } : { games: [] },
        }),
  );
  await page.goto("/games/hikaru");
  await expect(page.getByRole("alert").filter({ hasText: /offline/i })).toBeVisible();
  offline = false;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("No public games found for this player.")).toBeVisible();
});

test("review of a game that can't be found → error page with recovery links", async ({ page }) => {
  await page.route("https://api.chess.com/**", (r) =>
    r.fulfill({
      headers: cors,
      json: r.request().url().endsWith("/archives") ? { archives: [] } : { games: [] },
    }),
  );
  await page.goto("/review/123456?u=hikaru");
  await expect(page.getByRole("heading", { name: /Couldn.t open this game/ })).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: /not found/i })).toBeVisible();
});
