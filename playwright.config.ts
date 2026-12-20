import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: !!process.env.CI,
  use: { baseURL: "http://localhost:3000" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    // Cross-browser smoke (plan Phase 8): pages, engine in WASM, error states. The extension is
    // Chrome-only and the long review/stats flows stay on Chromium.
    ...(["firefox", "webkit"] as const).map((name) => ({
      name,
      use: { ...devices[name === "firefox" ? "Desktop Firefox" : "Desktop Safari"] },
      testMatch: /(smoke|analyze|errors)\.spec\.ts/,
    })),
  ],
  webServer: {
    command: "pnpm build && pnpm start",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
