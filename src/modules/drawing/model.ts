/**
 * Drawing document: vector shapes on a fixed-size canvas. Pure data, no I/O. Used by storyboard frames now, and by
 * floor plans and moodboards later. Vector (not pixels) so drawings stay sharp, stay editable, undo cleanly and
 * export to SVG, PNG and PDF.
 */
export type Pt = [number, number];

type Base = { id: string };
export type PenShape = Base & { type: "pen" | "brush"; color: string; width: number; points: Pt[] };
export type LineShape = Base & { type: "line" | "arrow"; color: string; width: number; from: Pt; to: Pt };
export type BoxShape = Base & { type: "rect" | "ellipse"; color: string; width: number; x: number; y: number; w: number; h: number; fill: string | null };
export type TextShape = Base & { type: "text"; color: string; x: number; y: number; size: number; text: string };
export type ImageShape = Base & { type: "image"; assetId: string; x: number; y: number; w: number; h: number; opacity: number };
export type Shape = PenShape | LineShape | BoxShape | TextShape | ImageShape;
export type ShapeType = Shape["type"];

export const ASPECT_RATIOS = [
  { key: "16:9", label: "16:9 widescreen", w: 1600, h: 900 },
  { key: "2.39:1", label: "2.39:1 anamorphic", w: 1600, h: 670 },
  { key: "1.85:1", label: "1.85:1 theatrical", w: 1600, h: 865 },
  { key: "4:3", label: "4:3 classic", w: 1600, h: 1200 },
  { key: "1:1", label: "1:1 square", w: 1200, h: 1200 },
  { key: "4:5", label: "4:5 portrait", w: 1200, h: 1500 },
  { key: "9:16", label: "9:16 vertical", w: 900, h: 1600 },
] as const;
export type AspectKey = (typeof ASPECT_RATIOS)[number]["key"];
export const isAspect = (v: unknown): v is AspectKey => ASPECT_RATIOS.some((a) => a.key === v);
export const canvasSize = (key: AspectKey) => {
  const a = ASPECT_RATIOS.find((r) => r.key === key) as (typeof ASPECT_RATIOS)[number];
  return { width: a.w, height: a.h };
};

export type DrawingDoc = { v: 1; width: number; height: number; shapes: Shape[] };
export const emptyDrawing = (key: AspectKey = "16:9"): DrawingDoc => ({ v: 1, ...canvasSize(key), shapes: [] });

export const PALETTE = ["#1f2328", "#e5484d", "#f76808", "#e0a100", "#2f9e44", "#0b8f9f", "#3e63dd", "#8e4ec6", "#7d8590", "#ffffff"] as const;
export const WIDTHS = [2, 4, 8, 14] as const;

export const MAX_SHAPES = 2000;
export const MAX_POINTS = 4000;
export const MAX_TEXT = 500;
const MAX_COORD = 20000;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export const newShapeId = (): string => globalThis.crypto.randomUUID();

const isNum = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= MAX_COORD;
const isPt = (p: unknown): p is Pt => Array.isArray(p) && p.length === 2 && isNum(p[0]) && isNum(p[1]);
const round = (n: number) => Math.round(n * 10) / 10;

/** Validate untrusted JSON into a DrawingDoc, or return a message. Rebuilds every shape from known fields only. */
export function validateDrawing(input: unknown, opts: { aspect?: AspectKey } = {}): { ok: true; doc: DrawingDoc } | { ok: false; error: string } {
  const bad = (error: string) => ({ ok: false as const, error });
  if (typeof input !== "object" || input === null) return bad("The drawing is not valid.");
  const raw = input as { v?: unknown; width?: unknown; height?: unknown; shapes?: unknown };
  if (raw.v !== 1) return bad("The drawing version is not supported.");
  if (!Array.isArray(raw.shapes)) return bad("The drawing has no shapes.");
  if (raw.shapes.length > MAX_SHAPES) return bad("The drawing has too many shapes.");
  if (!isNum(raw.width) || !isNum(raw.height) || raw.width < 100 || raw.height < 100 || raw.width > 4000 || raw.height > 4000) return bad("The canvas size is not valid.");
  if (opts.aspect) {
    const want = canvasSize(opts.aspect);
    if (raw.width !== want.width || raw.height !== want.height) return bad("The drawing does not match the frame's aspect ratio.");
  }
  const seen = new Set<string>();
  const shapes: Shape[] = [];
  for (const s of raw.shapes as unknown[]) {
    if (typeof s !== "object" || s === null) return bad("A shape is not valid.");
    const o = s as Record<string, unknown>;
    if (typeof o.id !== "string" || o.id.length < 1 || o.id.length > 64 || seen.has(o.id)) return bad("A shape has a missing or duplicate id.");
    seen.add(o.id);
    const id = o.id;
    const stroke = () => {
      if (typeof o.color !== "string" || !COLOR_RE.test(o.color)) return null;
      if (typeof o.width !== "number" || !Number.isFinite(o.width) || o.width < 0.5 || o.width > 60) return null;
      return { color: o.color.toLowerCase(), width: round(o.width) };
    };
    switch (o.type) {
      case "pen":
      case "brush": {
        const st = stroke();
        if (!st) return bad("A stroke has an invalid colour or width.");
        if (!Array.isArray(o.points) || o.points.length < 1 || o.points.length > MAX_POINTS || !o.points.every(isPt)) return bad("A stroke has invalid points.");
        shapes.push({ id, type: o.type, ...st, points: (o.points as Pt[]).map((p) => [round(p[0]), round(p[1])] as Pt) });
        break;
      }
      case "line":
      case "arrow": {
        const st = stroke();
        if (!st) return bad("A line has an invalid colour or width.");
        if (!isPt(o.from) || !isPt(o.to)) return bad("A line has invalid points.");
        shapes.push({ id, type: o.type, ...st, from: [round(o.from[0]), round(o.from[1])], to: [round(o.to[0]), round(o.to[1])] });
        break;
      }
      case "rect":
      case "ellipse": {
        const st = stroke();
        if (!st) return bad("A shape has an invalid colour or width.");
        if (![o.x, o.y, o.w, o.h].every(isNum)) return bad("A shape has invalid dimensions.");
        if (o.fill !== null && o.fill !== undefined && (typeof o.fill !== "string" || !COLOR_RE.test(o.fill))) return bad("A shape has an invalid fill.");
        shapes.push({ id, type: o.type, ...st, x: round(o.x as number), y: round(o.y as number), w: round(o.w as number), h: round(o.h as number), fill: typeof o.fill === "string" ? o.fill.toLowerCase() : null });
        break;
      }
      case "text": {
        if (typeof o.color !== "string" || !COLOR_RE.test(o.color)) return bad("Text has an invalid colour.");
        if (typeof o.text !== "string" || o.text.length < 1 || o.text.length > MAX_TEXT) return bad("Text is empty or too long.");
        if (!isNum(o.x) || !isNum(o.y) || typeof o.size !== "number" || !(o.size >= 8 && o.size <= 200)) return bad("Text has an invalid position or size.");
        shapes.push({ id, type: "text", color: o.color.toLowerCase(), x: round(o.x), y: round(o.y), size: Math.round(o.size), text: o.text });
        break;
      }
      case "image": {
        if (typeof o.assetId !== "string" || o.assetId.length > 64) return bad("An image has an invalid reference.");
        if (![o.x, o.y, o.w, o.h].every(isNum) || (o.w as number) <= 0 || (o.h as number) <= 0) return bad("An image has invalid dimensions.");
        const opacity = typeof o.opacity === "number" && o.opacity >= 0.05 && o.opacity <= 1 ? o.opacity : 1;
        shapes.push({ id, type: "image", assetId: o.assetId, x: round(o.x as number), y: round(o.y as number), w: round(o.w as number), h: round(o.h as number), opacity });
        break;
      }
      default:
        return bad("A shape has an unknown type.");
    }
  }
  return { ok: true, doc: { v: 1, width: raw.width, height: raw.height, shapes } };
}

export const imageAssetIds = (doc: DrawingDoc): string[] => [...new Set(doc.shapes.filter((s): s is ImageShape => s.type === "image").map((s) => s.assetId))];

export type Bounds = { x: number; y: number; w: number; h: number };

export function shapeBounds(s: Shape): Bounds {
  switch (s.type) {
    case "pen":
    case "brush": {
      const xs = s.points.map((p) => p[0]);
      const ys = s.points.map((p) => p[1]);
      const x = Math.min(...xs) - s.width / 2;
      const y = Math.min(...ys) - s.width / 2;
      return { x, y, w: Math.max(...xs) - x + s.width / 2, h: Math.max(...ys) - y + s.width / 2 };
    }
    case "line":
    case "arrow": {
      const x = Math.min(s.from[0], s.to[0]);
      const y = Math.min(s.from[1], s.to[1]);
      return { x, y, w: Math.abs(s.from[0] - s.to[0]), h: Math.abs(s.from[1] - s.to[1]) };
    }
    case "rect":
    case "ellipse":
    case "image":
      return { x: Math.min(s.x, s.x + s.w), y: Math.min(s.y, s.y + s.h), w: Math.abs(s.w), h: Math.abs(s.h) };
    case "text":
      return { x: s.x, y: s.y - s.size, w: textWidth(s), h: s.size * 1.2 * s.text.split("\n").length };
  }
}

/** Rough width of a text shape (no font metrics in pure code): good enough for hit-testing and export framing. */
export const textWidth = (s: TextShape): number => Math.max(...s.text.split("\n").map((l) => l.length)) * s.size * 0.56;

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Does a point (within `radius`) touch this shape? Used by the eraser: it removes whole shapes, which keeps undo exact. */
export function hitTest(s: Shape, p: Pt, radius: number): boolean {
  switch (s.type) {
    case "pen":
    case "brush": {
      const r = radius + s.width / 2;
      if (s.points.length === 1) return Math.hypot(p[0] - s.points[0][0], p[1] - s.points[0][1]) <= r;
      for (let i = 1; i < s.points.length; i++) if (distToSegment(p, s.points[i - 1], s.points[i]) <= r) return true;
      return false;
    }
    case "line":
    case "arrow":
      return distToSegment(p, s.from, s.to) <= radius + s.width / 2;
    case "rect": {
      const b = shapeBounds(s);
      if (s.fill) return p[0] >= b.x - radius && p[0] <= b.x + b.w + radius && p[1] >= b.y - radius && p[1] <= b.y + b.h + radius;
      const r = radius + s.width / 2;
      const inOuter = p[0] >= b.x - r && p[0] <= b.x + b.w + r && p[1] >= b.y - r && p[1] <= b.y + b.h + r;
      const inInner = p[0] > b.x + r && p[0] < b.x + b.w - r && p[1] > b.y + r && p[1] < b.y + b.h - r;
      return inOuter && !inInner;
    }
    case "ellipse": {
      const b = shapeBounds(s);
      const rx = b.w / 2;
      const ry = b.h / 2;
      if (rx === 0 || ry === 0) return false;
      const k = Math.hypot((p[0] - (b.x + rx)) / rx, (p[1] - (b.y + ry)) / ry);
      if (s.fill) return k <= 1 + radius / Math.min(rx, ry);
      return Math.abs(k - 1) <= (radius + s.width / 2) / Math.min(rx, ry);
    }
    case "text":
    case "image": {
      const b = shapeBounds(s);
      return p[0] >= b.x - radius && p[0] <= b.x + b.w + radius && p[1] >= b.y - radius && p[1] <= b.y + b.h + radius;
    }
  }
}

/** The topmost shape under a point, or null. */
export function shapeAt(shapes: Shape[], p: Pt, radius: number): Shape | null {
  for (let i = shapes.length - 1; i >= 0; i--) if (hitTest(shapes[i], p, radius)) return shapes[i];
  return null;
}

/** Thin out a freehand stroke: drop points closer than `min` to the previous kept point (always keep the last). */
export function simplifyStroke(points: Pt[], min = 1.5): Pt[] {
  if (points.length <= 2) return points;
  const out: Pt[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const last = out[out.length - 1];
    if (Math.hypot(points[i][0] - last[0], points[i][1] - last[1]) >= min) out.push(points[i]);
  }
  out.push(points[points.length - 1]);
  return out.slice(0, MAX_POINTS);
}

export function arrowHead(from: Pt, to: Pt, size: number): [Pt, Pt] {
  const a = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const spread = Math.PI / 7;
  return [
    [to[0] - size * Math.cos(a - spread), to[1] - size * Math.sin(a - spread)],
    [to[0] - size * Math.cos(a + spread), to[1] - size * Math.sin(a + spread)],
  ];
}

/** Smooth path through freehand points (quadratic midpoints). */
export function strokePath(points: Pt[]): string {
  if (points.length === 1) {
    const [x, y] = points[0];
    return `M${x} ${y}l0.01 0`;
  }
  let d = `M${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length - 1; i++) {
    const mx = (points[i][0] + points[i + 1][0]) / 2;
    const my = (points[i][1] + points[i + 1][1]) / 2;
    d += `Q${points[i][0]} ${points[i][1]} ${mx} ${my}`;
  }
  const last = points[points.length - 1];
  return d + `L${last[0]} ${last[1]}`;
}

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Serialize a drawing to a standalone SVG string (white page). `imageHref` maps an asset id to a URL or data URI;
 * images it cannot resolve are skipped. Used for export, thumbnails and PDF.
 */
export function drawingToSvg(doc: DrawingDoc, imageHref: (assetId: string) => string | null = () => null): string {
  const parts: string[] = [];
  for (const s of doc.shapes) {
    switch (s.type) {
      case "pen":
      case "brush":
        parts.push(`<path d="${strokePath(s.points)}" fill="none" stroke="${s.color}" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round"${s.type === "brush" ? ' opacity="0.7"' : ""}/>`);
        break;
      case "line":
        parts.push(`<line x1="${s.from[0]}" y1="${s.from[1]}" x2="${s.to[0]}" y2="${s.to[1]}" stroke="${s.color}" stroke-width="${s.width}" stroke-linecap="round"/>`);
        break;
      case "arrow": {
        const [a, b] = arrowHead(s.from, s.to, 12 + s.width * 2);
        parts.push(`<g stroke="${s.color}" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round" fill="none"><line x1="${s.from[0]}" y1="${s.from[1]}" x2="${s.to[0]}" y2="${s.to[1]}"/><polyline points="${a[0]},${a[1]} ${s.to[0]},${s.to[1]} ${b[0]},${b[1]}"/></g>`);
        break;
      }
      case "rect": {
        const b = shapeBounds(s);
        parts.push(`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${s.fill ?? "none"}" stroke="${s.color}" stroke-width="${s.width}" stroke-linejoin="round"/>`);
        break;
      }
      case "ellipse": {
        const b = shapeBounds(s);
        parts.push(`<ellipse cx="${b.x + b.w / 2}" cy="${b.y + b.h / 2}" rx="${b.w / 2}" ry="${b.h / 2}" fill="${s.fill ?? "none"}" stroke="${s.color}" stroke-width="${s.width}"/>`);
        break;
      }
      case "text":
        parts.push(`<text x="${s.x}" y="${s.y}" fill="${s.color}" font-size="${s.size}" font-family="Arial, Helvetica, sans-serif">${s.text.split("\n").map((l, i) => `<tspan x="${s.x}" dy="${i === 0 ? 0 : s.size * 1.2}">${esc(l)}</tspan>`).join("")}</text>`);
        break;
      case "image": {
        const href = imageHref(s.assetId);
        if (href) parts.push(`<image href="${esc(href)}" x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" preserveAspectRatio="xMidYMid meet" opacity="${s.opacity}"/>`);
        break;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${doc.width} ${doc.height}" width="${doc.width}" height="${doc.height}"><rect width="${doc.width}" height="${doc.height}" fill="#ffffff"/>${parts.join("")}</svg>`;
}
