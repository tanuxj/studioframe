import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vitest/config";

const roots = [path.resolve(__dirname, "src"), path.resolve(__dirname, "../backend/src")];

/** "@/x" looks in this app first, then in the backend source (shared pure modules), like tsconfig paths. */
function sharedAlias(): Plugin {
  return {
    name: "shared-alias",
    enforce: "pre",
    resolveId(id) {
      if (!id.startsWith("@/")) return null;
      for (const root of roots) {
        for (const ext of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) {
          const file = path.join(root, id.slice(2) + ext);
          if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
        }
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [sharedAlias()],
  test: { include: ["tests/**/*.test.{ts,tsx}"], environment: "jsdom" },
});
