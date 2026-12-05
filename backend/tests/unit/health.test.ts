import { describe, expect, it } from "vitest";


import { GET } from "@/routes/health/route";

describe("GET /api/health", () => {
  it("reports ok in the standard response shape", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { status: "ok" } });
  });
});
