import { describe, expect, it } from "vitest";
import { csvCell, departmentSections, elementRows, isReport, reportCsv, sceneSheets, REPORTS } from "@/modules/breakdown/reports";
import type { BreakdownView } from "@/modules/breakdown/service";

const scene = (blockId: string, index: number, heading: string, status = "not_started", notes: string | null = null) => ({ blockId, index, number: null, heading, status, notes, itemCount: 0 }) as unknown as BreakdownView["scenes"][number];

const view: BreakdownView = {
  scriptId: "s",
  scriptTitle: "Draft",
  scenes: [scene("a", 1, "INT. KITCHEN - NIGHT", "done", "Rain on the window"), scene("b", 2, "EXT. YARD - DAY"), scene("c", 3, "INT. HALL - DAY")],
  elements: [
    { id: "e1", category: "props", name: "Fridge", department: "Props", status: "confirmed", notes: null, sceneCount: 2 },
    { id: "e2", category: "cast", name: "Bob", department: "Cast", status: "needed", notes: "Lead, 40s", sceneCount: 1 },
    { id: "e3", category: "props", name: "=HYPERLINK(\"x\")", department: "Props", status: "needed", notes: null, sceneCount: 0 },
    { id: "e4", category: "animal", name: "Dog", department: "Animals", status: "sourced", notes: null, sceneCount: 1 },
  ],
  items: [
    { id: "i1", sceneBlockId: "a", elementId: "e1", quantity: 1, notes: null },
    { id: "i2", sceneBlockId: "b", elementId: "e1", quantity: 2, notes: "broken" },
    { id: "i3", sceneBlockId: "a", elementId: "e2", quantity: 1, notes: null },
    { id: "i4", sceneBlockId: "b", elementId: "e4", quantity: 1, notes: null },
  ],
  impact: { orphaned: [{ sceneBlockId: "z", sceneHeading: "INT. GONE - DAY", itemCount: 3 }], changed: [{ sceneBlockId: "a", was: "INT. KITCHEN - DAY", now: "INT. KITCHEN - NIGHT", itemCount: 2 }] },
};

describe("csvCell", () => {
  it("quotes commas, quotes and line breaks", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(3)).toBe("3");
  });
  it("defuses spreadsheet formulas but leaves real negative numbers alone", () => {
    for (const bad of ["=1+1", "+cmd|' /C calc'!A0", "-2+3", "@SUM(A1)", "\tTAB"]) expect(csvCell(bad).replace(/^"/, "")).toMatch(/^'/);
    expect(csvCell("-5")).toBe("-5");
    expect(csvCell(-5)).toBe("-5");
  });
});

describe("scene sheets", () => {
  it("groups each scene's items by category in the standard order, sorted by name", () => {
    const [kitchen, yard, hall] = sceneSheets(view);
    expect(kitchen.groups.map((g) => g.label)).toEqual(["Cast", "Props"]);
    expect(yard.groups.map((g) => g.label)).toEqual(["Props", "Animals"]);
    expect(yard.groups[0].items[0]).toMatchObject({ name: "Fridge", quantity: 2, notes: "broken", status: "Confirmed" });
    expect(hall.groups).toEqual([]);
    expect(kitchen.status).toBe("Done");
    expect(kitchen.notes).toBe("Rain on the window");
  });
});

describe("element and department reports", () => {
  it("lists scenes and total quantity per element, including elements in no scene", () => {
    const rows = elementRows(view);
    expect(rows.find((r) => r.name === "Fridge")).toMatchObject({ scenes: ["1", "2"], quantity: 3, status: "Confirmed", categoryLabel: "Props" });
    expect(rows.find((r) => r.name === "Dog")).toMatchObject({ scenes: ["2"], quantity: 1 });
    expect(rows.find((r) => r.id === "e3")).toMatchObject({ scenes: [], quantity: 0 });
  });
  it("orders departments as the vocabulary does, with confirmed progress, and omits empty ones", () => {
    const d = departmentSections(view);
    expect(d.map((x) => x.department)).toEqual(["Cast", "Props", "Animals"]);
    expect(d.find((x) => x.department === "Props")).toMatchObject({ total: 2, confirmed: 1 });
    expect(d.find((x) => x.department === "Cast")).toMatchObject({ total: 1, confirmed: 0 });
  });
});

describe("report CSV", () => {
  const rows = (k: Parameters<typeof reportCsv>[0]) => reportCsv(k, view).trimEnd().split("\r\n");
  it("scene report has one row per item and one for an empty scene", () => {
    const r = rows("scenes");
    expect(r[0]).toBe("Scene,Heading,Scene status,Category,Department,Element,Quantity,Element status,Item notes,Scene notes");
    expect(r).toHaveLength(1 + 4 + 1);
    expect(r.some((l) => l.startsWith("3,INT. HALL - DAY,Not started,,,"))).toBe(true);
    expect(r.some((l) => l.startsWith("2,EXT. YARD - DAY,Not started,Props,Props,Fridge,2,Confirmed,broken,"))).toBe(true);
  });
  it("element report escapes commas and neutralises formulas in names", () => {
    const r = rows("elements");
    expect(r[0]).toBe("Element,Category,Department,Status,Scenes,Total quantity,Notes");
    expect(r).toContain('Bob,Cast,Cast,Needed,1,1,"Lead, 40s"');
    expect(r.some((l) => l.startsWith("\"'=HYPERLINK(\"\"x\"\")\",Props"))).toBe(true);
    expect(r.some((l) => /^=/.test(l))).toBe(false);
  });
  it("department and change reports", () => {
    expect(rows("departments")[1]).toMatch(/^Cast,Bob,/);
    const c = rows("changes");
    expect(c).toEqual(["Change,Scene,Now reads,Items", "Heading changed,INT. KITCHEN - DAY,INT. KITCHEN - NIGHT,2", "Scene removed,INT. GONE - DAY,,3"]);
  });
  it("knows its reports", () => {
    expect(REPORTS.map((r) => r.key)).toEqual(["scenes", "elements", "departments", "changes"]);
    expect(isReport("elements")).toBe(true);
    expect(isReport("../etc")).toBe(false);
    expect(isReport(undefined)).toBe(false);
  });
});
