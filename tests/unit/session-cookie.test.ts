import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

import { cookieSecure } from "@/server/auth/session-cookie";

const original = process.env.APP_URL;
afterEach(() => {
  process.env.APP_URL = original;
});

describe("cookieSecure", () => {
  it("is on for https deployments", () => {
    process.env.APP_URL = "https://studioframe.example.com";
    expect(cookieSecure()).toBe(true);
  });

  it("is off for plain-http local runs, where browsers would drop a Secure cookie", () => {
    process.env.APP_URL = "http://localhost:3000";
    expect(cookieSecure()).toBe(false);
  });

  it("defaults to off when APP_URL is unset (local default is http)", () => {
    delete process.env.APP_URL;
    expect(cookieSecure()).toBe(false);
  });
});
