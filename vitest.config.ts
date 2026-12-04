import { defineConfig } from "vitest/config";
import path from "node:path";

const testDb =
  process.env.TEST_DATABASE_URL ?? "postgres://studioframe:studioframe@localhost:5433/studioframe_test";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    globalSetup: ["tests/global-setup.ts"],
    env: { DATABASE_URL: testDb },
    fileParallelism: false, // integration tests share one database
    testTimeout: 30_000, // argon2 + a shared dev machine can be slow
    hookTimeout: 30_000,
  },
});
