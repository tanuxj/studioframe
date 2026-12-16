import { defineConfig } from "vitest/config";
import path from "node:path";

// Pure document and policy tests run without resetting a database or contacting object storage.
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: { include: ["tests/unit/**/*.test.ts"], testTimeout: 30000 },
});
