import { describe, expect, it } from "vitest";
import { buildPrompt, promptSummary, sceneContext } from "@/modules/sketch/prompt";
import { parseFountain } from "@/modules/scripts/screenplay/fountain";
import { createImageProvider } from "@/modules/sketch/provider";

const doc = parseFountain(
  [
    "INT. KITCHEN - NIGHT",
    "",
    "Bob opens the fridge. Rain taps the window.",
    "",
    "BOB",
    "Where is it?",
    "",
    "ANNA (O.S.)",
    "Top shelf.",
    "",
    "EXT. ALLEY - DAY",
    "",
    "A cat crosses the street and nobody notices.",
  ].join("\n"),
);
const headings = doc.blocks.filter((b) => b.type === "scene_heading");

describe("sceneContext", () => {
  it("reads only the chosen scene: heading, speakers and a short action excerpt", () => {
    const c = sceneContext(doc, headings[0].id)!;
    expect(c).toMatchObject({ slugline: "INT. KITCHEN - NIGHT", setting: "INT", time: "NIGHT", location: "KITCHEN" });
    expect(c.characters).toEqual(["BOB", "ANNA"]);
    expect(c.action).toContain("Bob opens the fridge");
    expect(c.action).not.toContain("cat");
  });
  it("returns null for a block that is not a scene heading", () => {
    expect(sceneContext(doc, doc.blocks.find((b) => b.type === "action")!.id)).toBeNull();
    expect(sceneContext(doc, "nope")).toBeNull();
  });
});

describe("buildPrompt", () => {
  it("puts the description first, adds scene facts and always forces the sketch look", () => {
    const p = buildPrompt({ transcript: "wide shot, two figures under a streetlamp", style: "ink", scene: sceneContext(doc, headings[0].id) });
    expect(p.startsWith("Storyboard panel: wide shot, two figures under a streetlamp")).toBe(true);
    expect(p).toContain("interior, kitchen, night");
    expect(p).toContain("bob, anna");
    expect(p).toContain("black ink line storyboard panel");
    expect(p).toMatch(/Do not render photorealistic/);
    expect(p).toMatch(/Do not depict real people/);
  });
  it("adds a refinement and trims long input", () => {
    const p = buildPrompt({ transcript: "x".repeat(5000), style: "pencil", refinement: "make it a close-up" });
    expect(p).toContain("Change from the previous attempt: make it a close-up");
    expect(p.length).toBeLessThan(2400);
  });
  it("summarises what was used", () => {
    expect(promptSummary({ style: "thumbnail", hasScene: true, refined: true })).toBe("Value thumbnail · with scene context · refined");
    expect(promptSummary({ style: "pencil", hasScene: false, refined: false })).toBe("Pencil storyboard");
  });
});

describe("image provider", () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]).toString("base64");
  const withFetch = async (answer: () => Response, run: () => Promise<unknown>) => {
    const real = globalThis.fetch;
    globalThis.fetch = (async () => answer()) as typeof fetch;
    try {
      return await run();
    } finally {
      globalThis.fetch = real;
    }
  };
  const p = createImageProvider("https://images.example.com/v1/", "secret", "m");
  it("accepts an inline PNG", async () => {
    const out = (await withFetch(() => Response.json({ data: [{ b64_json: png }] }), () => p.generate("x"))) as { contentType: string };
    expect(out.contentType).toBe("image/png");
  });
  it("refuses URLs, errors and non-images, so the server never follows a provider's link", async () => {
    await expect(withFetch(() => Response.json({ data: [{ url: "http://169.254.169.254/latest" }] }), () => p.generate("x"))).rejects.toThrow();
    await expect(withFetch(() => new Response("no", { status: 500 }), () => p.generate("x"))).rejects.toThrow();
    await expect(withFetch(() => Response.json({ data: [{ b64_json: Buffer.from("<svg onload=alert(1)>xxxxxxxxxxxxxxxxxxxxxxxx").toString("base64") }] }), () => p.generate("x"))).rejects.toThrow();
  });
  it("names itself by host only, never by key", () => {
    expect(p.name).toBe("images.example.com");
  });
});
