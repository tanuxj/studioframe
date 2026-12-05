import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Sequelize falls back to the class name when no modelName is given. Production builds minify class
// names, which silently breaks associations and includes (works in dev, fails in production).
describe("Sequelize models", () => {
  const dir = path.resolve(__dirname, "../../src/server/database/models");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".ts"))) {
    it(`${file} sets an explicit modelName`, () => {
      expect(readFileSync(path.join(dir, file), "utf8")).toMatch(/modelName:\s*"[A-Z]\w+"/);
    });
  }
});
