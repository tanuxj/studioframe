import { defineConfig } from "vitest/config";
import path from "node:path";

const testDb =
  process.env.TEST_DATABASE_URL ?? "postgres://studioframe:studioframe@localhost:5433/studioframe_test";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    globalSetup: ["tests/global-setup.ts"],
    env: {
      DATABASE_URL: testDb,
      // Storage tests talk to the local S3 gateway (pnpm db:up) using a separate bucket.
      R2_ENDPOINT: process.env.R2_ENDPOINT ?? "http://localhost:9100",
      R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID ?? "studioframe",
      R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY ?? "studioframe-dev-secret",
      R2_BUCKET: "studioframe-test",
    },
    fileParallelism: false, // integration tests share one database
    testTimeout: 30_000, // argon2 + a shared dev machine can be slow
    hookTimeout: 30_000,
  },
});
