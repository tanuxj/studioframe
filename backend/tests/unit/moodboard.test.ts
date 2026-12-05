import { describe, expect, it } from "vitest";
import { emptyBoard, groupMembers, imageAssetIds, moveItems, reorder, resizeItem, validateBoard, type BoardDoc, type Item } from "@/modules/moodboards/model";

const note = (id: string, x = 0, y = 0, z = 1): Item => ({ id, type: "note", x, y, w: 200, h: 120, z, text: "hi", color: "#fff4c2" });
const doc = (items: Item[]): BoardDoc => ({ ...emptyBoard(), items });

describe("validateBoard", () => {
  it("accepts every item type and normalises the swatch colour", () => {
    const r = validateBoard(
      doc([
        note("a"),
        { id: "b", type: "image", assetId: "11111111-1111-4111-8111-111111111111", x: 10, y: 10, w: 300, h: 200, z: 2, caption: "Rooftop" },
        { id: "c", type: "swatch", x: 0, y: 0, w: 100, h: 100, z: 3, hex: "#AABBCC", label: "Dusk" },
        { id: "d", type: "group", x: 0, y: 0, w: 600, h: 400, z: 0, title: "Costume" },
      ]),
    );
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.doc.items.find((i) => i.type === "swatch")).toMatchObject({ hex: "#aabbcc" });
  });
  it("rejects bad shapes, duplicate ids, colours, sizes and too many items", () => {
    expect(validateBoard(null).ok).toBe(false);
    expect(validateBoard({ v: 2, items: [] }).ok).toBe(false);
    expect(validateBoard(doc([note("a"), note("a")])).ok).toBe(false);
    expect(validateBoard(doc([{ ...note("a"), color: "red" } as Item])).ok).toBe(false);
    expect(validateBoard(doc([{ id: "s", type: "swatch", x: 0, y: 0, w: 50, h: 50, z: 1, hex: "javascript:", label: "" }])).ok).toBe(false);
    expect(validateBoard(doc([{ ...note("a"), w: 5 }])).ok).toBe(false);
    expect(validateBoard(doc([{ ...note("a"), x: Number.NaN }])).ok).toBe(false);
    expect(validateBoard(doc([{ ...note("a"), text: "x".repeat(1001) } as Item])).ok).toBe(false);
    expect(validateBoard({ v: 1, items: [{ id: "q", type: "script", x: 0, y: 0, w: 50, h: 50, z: 1 }] }).ok).toBe(false);
    expect(validateBoard(doc(Array.from({ length: 401 }, (_, i) => note("n" + i)))).ok).toBe(false);
  });
  it("lists each image asset once", () => {
    const img = (id: string, a: string): Item => ({ id, type: "image", assetId: a, x: 0, y: 0, w: 50, h: 50, z: 1, caption: "" });
    expect(imageAssetIds(doc([img("a", "x"), img("b", "x"), img("c", "y"), note("n")]))).toEqual(["x", "y"]);
  });
});

describe("editing helpers", () => {
  it("moves only the chosen items", () => {
    const d = moveItems(doc([note("a", 0, 0), note("b", 5, 5)]), new Set(["a"]), 10, 20);
    expect(d.items.map((i) => [i.x, i.y])).toEqual([[10, 20], [5, 5]]);
  });
  it("finds the items inside a group by their centre", () => {
    const g: Item = { id: "g", type: "group", x: 0, y: 0, w: 500, h: 400, z: 0, title: "Locations" };
    const d = doc([g, note("in", 100, 100), note("out", 900, 900), note("edge", 450, 100)]);
    expect(groupMembers(d, "g").map((i) => i.id)).toEqual(["in"]);
  });
  it("reorders to front and back and keeps groups underneath", () => {
    const g: Item = { id: "g", type: "group", x: 0, y: 0, w: 500, h: 400, z: 5, title: "G" };
    let d = doc([note("a", 0, 0, 1), note("b", 0, 0, 2), g]);
    d = reorder(d, "a", true);
    const z = (id: string) => d.items.find((i) => i.id === id)!.z;
    expect(z("a")).toBeGreaterThan(z("b"));
    expect(z("g")).toBeLessThan(z("b"));
    d = reorder(d, "g", true);
    expect(z("g")).toBeLessThan(z("a"));
    d = reorder(d, "a", false);
    expect(z("a")).toBeLessThan(z("b"));
  });
  it("clamps resizing", () => {
    const d = resizeItem(doc([note("a")]), "a", 5, 99999);
    expect(d.items[0]).toMatchObject({ w: 40, h: 2000 });
  });
});
