import "./tests/test-env.ts";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ["tests/rules/**/*.test.ts"],
    globalSetup: "./tests/prepare-test-database.ts",
    // All files use the same database, so they take turns.
    fileParallelism: false,
  },
});
