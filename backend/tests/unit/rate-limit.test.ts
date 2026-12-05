import { describe, expect, it } from "vitest";
import { createLimiter } from "@/server/http/rate-limit";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

describe("limiter", () => {
  it("allows up to the limit in a window, then refuses, then recovers", () => {
    const l = createLimiter(3, 1000);
    expect([1, 2, 3, 4, 5].map(() => l.hit("a", 0))).toEqual([true, true, true, false, false]);
    expect(l.hit("a", 999)).toBe(false);
    expect(l.hit("a", 1000)).toBe(true);
  });
  it("counts each client separately", () => {
    const l = createLimiter(1, 1000);
    expect(l.hit("a", 0)).toBe(true);
    expect(l.hit("b", 0)).toBe(true);
    expect(l.hit("a", 1)).toBe(false);
  });
});

describe("public routes", () => {
  it("every route under routes/shared uses the rate-limited wrapper", () => {
    const root = path.join(__dirname, "../../src/routes/shared");
    const files: string[] = [];
    const walk = (d: string) => readdirSync(d).forEach((n) => (statSync(path.join(d, n)).isDirectory() ? walk(path.join(d, n)) : n === "route.ts" && files.push(path.join(d, n))));
    walk(root);
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      expect(src, f).toContain("publicRoute(");
      expect(src, f).not.toMatch(/\breturn route\(/);
    }
  });
});
