import { describe, expect, it } from "vitest";
import { arrowHead, canvasSize, drawingToSvg, emptyDrawing, hitTest, imageAssetIds, shapeAt, shapeBounds, simplifyStroke, strokePath, validateDrawing, type DrawingDoc, type Shape } from "@/modules/drawing/model";

const pen: Shape = { id: "p", type: "pen", color: "#1f2328", width: 4, points: [[0, 0], [100, 0]] };
const rect: Shape = { id: "r", type: "rect", color: "#e5484d", width: 4, x: 200, y: 200, w: 100, h: 60, fill: null };
const filled: Shape = { ...rect, id: "rf", fill: "#ffffff" };
const doc = (shapes: Shape[]): DrawingDoc => ({ ...emptyDrawing(), shapes });

describe("validateDrawing", () => {
  it("accepts every shape type and rounds coordinates", () => {
    const shapes: Shape[] = [
      pen,
      { id: "b", type: "brush", color: "#E5484D", width: 8, points: [[1.234, 2.345]] },
      { id: "l", type: "line", color: "#1f2328", width: 2, from: [0, 0], to: [5, 5] },
      { id: "a", type: "arrow", color: "#1f2328", width: 2, from: [0, 0], to: [5, 5] },
      rect,
      { id: "e", type: "ellipse", color: "#1f2328", width: 2, x: 1, y: 1, w: 50, h: 20, fill: "#ffffff" },
      { id: "t", type: "text", color: "#1f2328", x: 10, y: 40, size: 32, text: "Pan left" },
      { id: "i", type: "image", assetId: "0f0c4c2c-1111-4222-8333-444455556666", x: 0, y: 0, w: 400, h: 300, opacity: 0.5 },
    ];
    const r = validateDrawing(doc(shapes));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.doc.shapes).toHaveLength(8);
      expect(r.doc.shapes[1]).toMatchObject({ color: "#e5484d", points: [[1.2, 2.3]] });
    }
  });
  it("strips unknown fields (never stores what it did not validate)", () => {
    const r = validateDrawing({ ...doc([]), shapes: [{ ...pen, evil: "<script>" }] });
    expect(r.ok && "evil" in r.doc.shapes[0]).toBe(false);
  });
  it("rejects bad documents and shapes", () => {
    const bad = (x: unknown) => expect(validateDrawing(x).ok).toBe(false);
    bad(null);
    bad({});
    bad({ ...doc([]), v: 2 });
    bad({ ...doc([]), shapes: "x" });
    bad({ ...doc([]), width: 10 });
    bad({ ...doc([]), width: 99999 });
    bad(doc([pen, pen])); // duplicate id
    bad(doc([{ ...pen, color: "red" }]));
    bad(doc([{ ...pen, color: "#12345" }]));
    bad(doc([{ ...pen, width: 0 }]));
    bad(doc([{ ...pen, width: 500 }]));
    bad(doc([{ ...pen, points: [] }]));
    bad(doc([{ ...pen, points: [[NaN, 1]] } as unknown as Shape]));
    bad(doc([{ ...pen, points: Array.from({ length: 4001 }, () => [1, 1]) } as unknown as Shape]));
    bad(doc([{ ...rect, fill: "bad" } as unknown as Shape]));
    bad(doc([{ id: "t", type: "text", color: "#000000", x: 0, y: 0, size: 32, text: "" }]));
    bad(doc([{ id: "t", type: "text", color: "#000000", x: 0, y: 0, size: 3, text: "x" }]));
    bad(doc([{ id: "t", type: "text", color: "#000000", x: 0, y: 0, size: 32, text: "x".repeat(501) }]));
    bad(doc([{ id: "i", type: "image", assetId: "a", x: 0, y: 0, w: 0, h: 5, opacity: 1 }]));
    bad(doc([{ id: "z", type: "blob" } as unknown as Shape]));
    bad(doc(Array.from({ length: 2001 }, (_, i) => ({ ...pen, id: `s${i}` }))));
  });
  it("can require the frame's aspect ratio", () => {
    expect(validateDrawing(emptyDrawing("9:16"), { aspect: "9:16" }).ok).toBe(true);
    expect(validateDrawing(emptyDrawing("16:9"), { aspect: "9:16" }).ok).toBe(false);
    expect(canvasSize("1:1")).toEqual({ width: 1200, height: 1200 });
  });
  it("lists the images a drawing references once each", () => {
    const img = (id: string, assetId: string): Shape => ({ id, type: "image", assetId, x: 0, y: 0, w: 10, h: 10, opacity: 1 });
    expect(imageAssetIds(doc([img("1", "a"), img("2", "a"), img("3", "b"), pen]))).toEqual(["a", "b"]);
  });
});

describe("geometry", () => {
  it("computes bounds including stroke width", () => {
    expect(shapeBounds(pen)).toEqual({ x: -2, y: -2, w: 104, h: 4 });
    expect(shapeBounds(rect)).toEqual({ x: 200, y: 200, w: 100, h: 60 });
    expect(shapeBounds({ ...rect, w: -100, h: -60 })).toEqual({ x: 100, y: 140, w: 100, h: 60 });
  });
  it("hit-tests strokes, outlines vs fills, lines, ellipses and text", () => {
    expect(hitTest(pen, [50, 3], 4)).toBe(true);
    expect(hitTest(pen, [50, 30], 4)).toBe(false);
    expect(hitTest(rect, [250, 230], 4)).toBe(false); // inside an unfilled rectangle
    expect(hitTest(rect, [200, 230], 4)).toBe(true); // on its edge
    expect(hitTest(filled, [250, 230], 4)).toBe(true);
    expect(hitTest({ id: "l", type: "line", color: "#000000", width: 2, from: [0, 0], to: [100, 100] }, [50, 52], 4)).toBe(true);
    const ell: Shape = { id: "e", type: "ellipse", color: "#000000", width: 2, x: 0, y: 0, w: 100, h: 100, fill: null };
    expect(hitTest(ell, [50, 0], 4)).toBe(true);
    expect(hitTest(ell, [50, 50], 4)).toBe(false);
    const txt: Shape = { id: "t", type: "text", color: "#000000", x: 10, y: 50, size: 20, text: "Hello" };
    expect(hitTest(txt, [30, 40], 2)).toBe(true);
    expect(hitTest(txt, [300, 40], 2)).toBe(false);
  });
  it("picks the topmost shape", () => {
    expect(shapeAt([rect, filled], [250, 230], 2)?.id).toBe("rf");
    expect(shapeAt([rect], [0, 0], 2)).toBeNull();
  });
  it("simplifies strokes but keeps their ends", () => {
    const pts = Array.from({ length: 100 }, (_, i) => [i * 0.2, 0] as [number, number]);
    const s = simplifyStroke(pts, 1.5);
    expect(s.length).toBeLessThan(25);
    expect(s[0]).toEqual(pts[0]);
    expect(s[s.length - 1]).toEqual(pts[99]);
    expect(simplifyStroke([[0, 0], [1, 1]])).toHaveLength(2);
  });
  it("builds arrow heads and smooth paths", () => {
    const [a, b] = arrowHead([0, 0], [100, 0], 10);
    expect(a[0]).toBeCloseTo(b[0]);
    expect(a[1]).toBeCloseTo(-b[1]);
    expect(strokePath([[0, 0], [10, 10], [20, 0]])).toMatch(/^M0 0Q10 10 15 5L20 0$/);
    expect(strokePath([[5, 5]])).toBe("M5 5l0.01 0");
  });
});

describe("drawingToSvg", () => {
  it("renders every shape type, escapes text and skips unresolved images", () => {
    const shapes: Shape[] = [
      pen,
      { id: "a", type: "arrow", color: "#1f2328", width: 2, from: [0, 0], to: [50, 50] },
      rect,
      { id: "t", type: "text", color: "#1f2328", x: 10, y: 40, size: 32, text: "A <b> & \"c\"\nline 2" },
      { id: "i1", type: "image", assetId: "yes", x: 0, y: 0, w: 10, h: 10, opacity: 1 },
      { id: "i2", type: "image", assetId: "no", x: 0, y: 0, w: 10, h: 10, opacity: 1 },
    ];
    const svg = drawingToSvg(doc(shapes), (id) => (id === "yes" ? "data:image/png;base64,AAAA" : null));
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain('viewBox="0 0 1600 900"');
    expect(svg).toContain("A &lt;b&gt; &amp; &quot;c&quot;");
    expect(svg).toContain("<polyline");
    expect(svg.match(/<image /g)).toHaveLength(1);
    expect(svg).not.toContain("<script");
  });
});
