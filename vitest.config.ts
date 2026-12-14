import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname) },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    // Dates in the app are local-time "YYYY-MM-DD" strings; pin the zone so
    // results don't depend on where the tests run.
    env: { TZ: "Asia/Manila" },
  },
});
