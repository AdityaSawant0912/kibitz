import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  define: { __APP_URL__: JSON.stringify("https://app.test") }, // extension build constant
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/ext/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/lib/core/**"],
      thresholds: { lines: 90, functions: 100 },
    },
  },
});
