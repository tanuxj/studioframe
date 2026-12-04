import { describe, expect, it } from "vitest";
import { safeNext } from "@/server/auth/redirect";

describe("safeNext", () => {
  it("allows same-site paths, including query strings", () => {
    expect(safeNext("/invite?token=abc")).toBe("/invite?token=abc");
    expect(safeNext("/settings/members")).toBe("/settings/members");
  });

  it.each([
    "https://evil.example.com",
    "//evil.example.com",
    "/\\evil.example.com",
    "\\\\evil.example.com",
    "javascript:alert(1)",
    "evil.example.com",
    "/%0d%0aSet-Cookie:x=y".replace("%0d%0a", "\r\n"),
    "",
    "/" + "a".repeat(600),
  ])("falls back for %j", (bad) => {
    expect(safeNext(bad)).toBe("/home");
  });

  it("falls back for non-strings and honours a custom fallback", () => {
    expect(safeNext(undefined)).toBe("/home");
    expect(safeNext(null, "/x")).toBe("/x");
    expect(safeNext(["/a"])).toBe("/home");
  });
});
