import { describe, expect, it } from "vitest";
import { parseFountain } from "@/modules/scripts/screenplay/fountain";
import { suggestBreakdown } from "@/modules/breakdown/suggest";
import { CATEGORIES, categoryInfo, defaultDepartment, elementKey, isCategory } from "@/modules/breakdown/categories";

const script = `INT. KITCHEN - NIGHT

BOB opens the FRIDGE. A dog barks outside. A car pulls up.

BOB
Who is it?

ANN (O.S.)
Me.

EXT. YARD - DAY

The truck explodes. ANN lights a CIGARETTE LIGHTER.
`;

describe("breakdown vocabulary", () => {
  it("has the 17 categories from the spec with unique keys, colours and a department each", () => {
    expect(CATEGORIES).toHaveLength(17);
    expect(new Set(CATEGORIES.map((c) => c.key)).size).toBe(17);
    expect(new Set(CATEGORIES.map((c) => c.color)).size).toBe(17);
    expect(isCategory("props")).toBe(true);
    expect(isCategory("nope")).toBe(false);
    expect(defaultDepartment("costume")).toBe("Wardrobe");
    expect(categoryInfo("cast").label).toBe("Cast");
  });
  it("element identity ignores case and spacing", () => {
    expect(elementKey("  Red   Car ")).toBe("red car");
  });
});

describe("suggestBreakdown", () => {
  const doc = parseFountain(script);
  const sug = suggestBreakdown(doc);
  const names = (cat: string, scene = 0) => sug.filter((s) => s.category === cat && s.sceneBlockId === doc.blocks.filter((b) => b.type === "scene_heading")[scene].id).map((s) => s.name);

  it("suggests the location from each heading and speaking characters per scene", () => {
    expect(names("location", 0)).toEqual(["Kitchen"]);
    expect(names("location", 1)).toEqual(["Yard"]);
    expect(names("cast", 0).sort()).toEqual(["Ann", "Bob"]);
  });
  it("treats ALL-CAPS in action as props, and known speakers as cast", () => {
    expect(names("props", 0)).toEqual(["Fridge"]);
    expect(names("props", 1)).toEqual(["Cigarette Lighter"]);
    expect(names("cast", 1)).toContain("Ann");
  });
  it("hints vehicles, animals, effects from keywords", () => {
    expect(names("animal", 0)).toEqual(["Dog"]);
    expect(names("vehicle", 0)).toEqual(["Car"]);
    expect(names("vehicle", 1)).toEqual(["Truck"]);
    expect(names("special_effect", 1)).toContain("Explodes");
  });
  it("does not repeat itself and skips what already exists", () => {
    expect(new Set(sug.map((s) => `${s.sceneBlockId}|${s.category}|${elementKey(s.name)}`)).size).toBe(sug.length);
    const first = sug[0];
    const again = suggestBreakdown(doc, new Set([`${first.sceneBlockId}|${first.category}|${elementKey(first.name)}`]));
    expect(again).toHaveLength(sug.length - 1);
  });
  it("ignores transitions and slugline words", () => {
    const d = parseFountain("INT. ROOM - DAY\n\nCUT TO: the INSERT of a MAP.\n");
    const props = suggestBreakdown(d).filter((s) => s.category === "props").map((s) => s.name);
    expect(props).toEqual(["Map"]);
  });
  it("returns nothing for an empty script", () => {
    expect(suggestBreakdown({ titlePage: {}, blocks: [{ id: "a", type: "scene_heading", text: "" }] })).toEqual([]);
  });
});
