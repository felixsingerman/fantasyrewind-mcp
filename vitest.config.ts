import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
    // The CLI test builds the package first.
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
});
