import { describe, expect, it } from "vitest";
import { clampToPlan, duplicateElement, elementBox, elementSvg, emptyPlan, moveElement, planToSvg, rotateElement, snap, validatePlan, type Element, type PlanDoc } from "@/modules/floorplans/model";

const plan = (elements: Element[]): PlanDoc => ({ ...emptyPlan(), elements });
const sofa: Element = { id: "s1", type: "furniture", kind: "sofa", x: 400, y: 300, rot: 0, w: 200, h: 90, label: "Sofa" };

describe("validatePlan", () => {
  it("accepts every element type", () => {
    const r = validatePlan(
      plan([
        { id: "a", type: "room", x: 100, y: 100, w: 800, h: 600, label: "Kitchen" },
        { id: "b", type: "wall", x1: 100, y1: 100, x2: 900, y2: 100 },
        { id: "c", type: "door", x: 300, y: 100, rot: 0 },
        { id: "d", type: "window", x: 600, y: 100, rot: 0 },
        sofa,
        { id: "e", type: "character", x: 200, y: 200, rot: 90, label: "BOB", color: "#d1242f" },
        { id: "f", type: "camera", x: 500, y: 600, rot: 180, label: "A" },
        { id: "g", type: "light", kind: "key", x: 700, y: 600, rot: 270, label: "" },
        { id: "h", type: "path", points: [[200, 200], [400, 250], [500, 500]], label: "Bob crosses", color: "#0969da" },
        { id: "i", type: "label", x: 50, y: 50, text: "North" },
      ]),
    );
    expect(r.ok).toBe(true);
  });
  it("rejects bad documents, duplicates, unknown kinds, colours, ranges and limits", () => {
    expect(validatePlan(null).ok).toBe(false);
    expect(validatePlan({ v: 2, elements: [] }).ok).toBe(false);
    expect(validatePlan(plan([sofa, sofa])).ok).toBe(false);
    expect(validatePlan(plan([{ ...sofa, kind: "spaceship" } as unknown as Element])).ok).toBe(false);
    expect(validatePlan(plan([{ id: "c", type: "character", x: 1, y: 1, rot: 0, label: "x", color: "javascript:alert(1)" } as Element])).ok).toBe(false);
    expect(validatePlan(plan([{ ...sofa, x: Number.POSITIVE_INFINITY }])).ok).toBe(false);
    expect(validatePlan(plan([{ ...sofa, x: 99999 }])).ok).toBe(false);
    expect(validatePlan(plan([{ ...sofa, label: "x".repeat(121) }])).ok).toBe(false);
    expect(validatePlan(plan([{ id: "p", type: "path", points: [[1, 1]], label: "", color: "#1f2328" }])).ok).toBe(false);
    expect(validatePlan({ v: 1, elements: [{ id: "z", type: "script" }] }).ok).toBe(false);
    expect(validatePlan(plan(Array.from({ length: 501 }, (_, i) => ({ ...sofa, id: "e" + i })))).ok).toBe(false);
  });
});

describe("rendering", () => {
  it("escapes labels so nothing can break out of the markup", () => {
    const svg = elementSvg({ id: "l", type: "label", x: 1, y: 1, text: '<script>alert("x")</script>' });
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;script&gt;");
  });
  it("renders a whole plan with a grid and without", () => {
    const withGrid = planToSvg(plan([sofa]));
    const without = planToSvg(plan([sofa]), { grid: false });
    expect(withGrid.startsWith("<svg")).toBe(true);
    expect(withGrid.length).toBeGreaterThan(without.length);
    expect(without).toContain("Sofa");
  });
});

describe("editing helpers", () => {
  it("snaps to the grid step", () => {
    expect([snap(14), snap(16), snap(124, 50), snap(126, 50)]).toEqual([10, 20, 100, 150]);
  });
  it("moves, rotates and duplicates elements", () => {
    expect(moveElement(sofa, 10, -20)).toMatchObject({ x: 410, y: 280 });
    expect(moveElement({ id: "w", type: "wall", x1: 0, y1: 0, x2: 100, y2: 0 }, 5, 5)).toMatchObject({ x1: 5, y1: 5, x2: 105, y2: 5 });
    expect(rotateElement(sofa, 90)).toMatchObject({ rot: 90 });
    expect(rotateElement({ ...sofa, rot: 350 }, 30)).toMatchObject({ rot: 20 });
    expect(rotateElement({ id: "l", type: "label", x: 0, y: 0, text: "x" }, 90)).toMatchObject({ type: "label" });
    const d = duplicateElement(sofa);
    expect(d.id).not.toBe(sofa.id);
    expect(d).toMatchObject({ x: 450, y: 350 });
  });
  it("boxes follow rotation and stay inside the plan when clamped", () => {
    const b0 = elementBox(sofa);
    const b1 = elementBox({ ...sofa, rot: 90 });
    expect(Math.round(b0.w)).toBe(200);
    expect(Math.round(b1.w)).toBe(90);
    const off = clampToPlan({ ...sofa, x: 1990 });
    expect(elementBox(off).x + elementBox(off).w).toBeLessThanOrEqual(2000.01);
  });
});
