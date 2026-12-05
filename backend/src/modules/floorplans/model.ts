/**
 * A floor plan is one JSON document: a top-down plan of a location with walls, doors, windows, furniture, people,
 * cameras, lights, movement paths and labels. Units are plan units; one grid square is 50 units (1 metre).
 * Elements render to SVG strings by a single serializer used by the editor, the exports and the print view; everything
 * that reaches the markup is validated numbers, palette colours or escaped text.
 */

export const PLAN_W = 2000;
export const PLAN_H = 1400;
export const GRID = 50;
export const SNAP = 10;
export const MAX_ELEMENTS = 500;
export const MAX_PATH_POINTS = 60;
export const MAX_LABEL = 120;

export const COLORS = ["#1f2328", "#d1242f", "#bf5700", "#9a6700", "#1a7f37", "#0f766e", "#0969da", "#8250df", "#6e7781"] as const;

export const FURNITURE = [
  { kind: "bed", label: "Bed", w: 100, h: 200 },
  { kind: "sofa", label: "Sofa", w: 200, h: 90 },
  { kind: "table", label: "Table", w: 120, h: 80 },
  { kind: "round_table", label: "Round table", w: 100, h: 100 },
  { kind: "chair", label: "Chair", w: 45, h: 45 },
  { kind: "desk", label: "Desk", w: 140, h: 70 },
  { kind: "shelf", label: "Shelf", w: 120, h: 35 },
  { kind: "counter", label: "Counter", w: 240, h: 60 },
  { kind: "tv", label: "TV", w: 100, h: 20 },
  { kind: "plant", label: "Plant", w: 40, h: 40 },
  { kind: "car", label: "Car", w: 180, h: 420 },
  { kind: "prop", label: "Prop", w: 50, h: 50 },
] as const;
export type FurnitureKind = (typeof FURNITURE)[number]["kind"];
const KINDS = new Set<string>(FURNITURE.map((f) => f.kind));

export const LIGHT_KINDS = ["key", "fill", "back", "practical", "bounce"] as const;
export type LightKind = (typeof LIGHT_KINDS)[number];

type Base = { id: string };
export type Element =
  | (Base & { type: "room"; x: number; y: number; w: number; h: number; label: string })
  | (Base & { type: "wall"; x1: number; y1: number; x2: number; y2: number })
  | (Base & { type: "door"; x: number; y: number; rot: number })
  | (Base & { type: "window"; x: number; y: number; rot: number })
  | (Base & { type: "furniture"; kind: FurnitureKind; x: number; y: number; rot: number; w: number; h: number; label: string })
  | (Base & { type: "character"; x: number; y: number; rot: number; label: string; color: string })
  | (Base & { type: "camera"; x: number; y: number; rot: number; label: string })
  | (Base & { type: "light"; kind: LightKind; x: number; y: number; rot: number; label: string })
  | (Base & { type: "path"; points: [number, number][]; label: string; color: string })
  | (Base & { type: "label"; x: number; y: number; text: string });

export type PlanDoc = { v: 1; width: number; height: number; elements: Element[] };
export const emptyPlan = (): PlanDoc => ({ v: 1, width: PLAN_W, height: PLAN_H, elements: [] });

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, min: number, max: number): number | null => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? Math.round(v * 100) / 100 : null);
const str = (v: unknown, max: number): string | null => (typeof v === "string" && v.length <= max ? v : null);
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const inPlan = (v: unknown, max: number) => num(v, -200, max + 200);
const color = (v: unknown): string | null => (typeof v === "string" && (COLORS as readonly string[]).includes(v) ? v : null);

export type Validated = { ok: true; doc: PlanDoc } | { ok: false; error: string };
const bad = (what: string): Validated => ({ ok: false, error: `${what} on this floor plan is not valid.` });

export function validatePlan(input: unknown): Validated {
  if (!isObj(input) || input.v !== 1 || !Array.isArray(input.elements)) return { ok: false, error: "This floor plan is not in a format we can save." };
  if (input.elements.length > MAX_ELEMENTS) return { ok: false, error: `A floor plan can hold up to ${MAX_ELEMENTS} elements.` };
  const seen = new Set<string>();
  const out: Element[] = [];
  for (const r of input.elements) {
    if (!isObj(r) || typeof r.id !== "string" || !ID.test(r.id) || seen.has(r.id)) return bad("An element");
    seen.add(r.id);
    const id = r.id;
    const label = str(r.label ?? "", MAX_LABEL);
    switch (r.type) {
      case "room": {
        const x = inPlan(r.x, PLAN_W), y = inPlan(r.y, PLAN_H), w = num(r.w, 10, PLAN_W + 400), h = num(r.h, 10, PLAN_H + 400);
        if (x === null || y === null || w === null || h === null || label === null) return bad("A room");
        out.push({ id, type: "room", x, y, w, h, label });
        break;
      }
      case "wall": {
        const x1 = inPlan(r.x1, PLAN_W), y1 = inPlan(r.y1, PLAN_H), x2 = inPlan(r.x2, PLAN_W), y2 = inPlan(r.y2, PLAN_H);
        if (x1 === null || y1 === null || x2 === null || y2 === null) return bad("A wall");
        out.push({ id, type: "wall", x1, y1, x2, y2 });
        break;
      }
      case "door":
      case "window": {
        const x = inPlan(r.x, PLAN_W), y = inPlan(r.y, PLAN_H), rot = num(r.rot, -360, 720);
        if (x === null || y === null || rot === null) return bad(`A ${r.type}`);
        out.push({ id, type: r.type, x, y, rot });
        break;
      }
      case "furniture": {
        const x = inPlan(r.x, PLAN_W), y = inPlan(r.y, PLAN_H), rot = num(r.rot, -360, 720), w = num(r.w, 10, 800), h = num(r.h, 10, 800);
        if (x === null || y === null || rot === null || w === null || h === null || label === null || typeof r.kind !== "string" || !KINDS.has(r.kind)) return bad("A piece of furniture");
        out.push({ id, type: "furniture", kind: r.kind as FurnitureKind, x, y, rot, w, h, label });
        break;
      }
      case "character": {
        const x = inPlan(r.x, PLAN_W), y = inPlan(r.y, PLAN_H), rot = num(r.rot, -360, 720), c = color(r.color);
        if (x === null || y === null || rot === null || c === null || label === null) return bad("A character");
        out.push({ id, type: "character", x, y, rot, label, color: c });
        break;
      }
      case "camera": {
        const x = inPlan(r.x, PLAN_W), y = inPlan(r.y, PLAN_H), rot = num(r.rot, -360, 720);
        if (x === null || y === null || rot === null || label === null) return bad("A camera");
        out.push({ id, type: "camera", x, y, rot, label });
        break;
      }
      case "light": {
        const x = inPlan(r.x, PLAN_W), y = inPlan(r.y, PLAN_H), rot = num(r.rot, -360, 720);
        if (x === null || y === null || rot === null || label === null || typeof r.kind !== "string" || !(LIGHT_KINDS as readonly string[]).includes(r.kind)) return bad("A light");
        out.push({ id, type: "light", kind: r.kind as LightKind, x, y, rot, label });
        break;
      }
      case "path": {
        const c = color(r.color);
        if (!Array.isArray(r.points) || r.points.length < 2 || r.points.length > MAX_PATH_POINTS || c === null || label === null) return bad("A movement path");
        const points: [number, number][] = [];
        for (const p of r.points) {
          const px = Array.isArray(p) ? inPlan(p[0], PLAN_W) : null;
          const py = Array.isArray(p) ? inPlan(p[1], PLAN_H) : null;
          if (px === null || py === null) return bad("A movement path");
          points.push([px, py]);
        }
        out.push({ id, type: "path", points, label, color: c });
        break;
      }
      case "label": {
        const x = inPlan(r.x, PLAN_W), y = inPlan(r.y, PLAN_H), text = str(r.text, MAX_LABEL);
        if (x === null || y === null || text === null) return bad("A label");
        out.push({ id, type: "label", x, y, text });
        break;
      }
      default:
        return bad("An element of an unknown type");
    }
  }
  return { ok: true, doc: { v: 1, width: PLAN_W, height: PLAN_H, elements: out } };
}

export const newElementId = (): string => "e" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const snap = (v: number, step = SNAP): number => Math.round(v / step) * step;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Number the cameras for the slate: A, B, C... in the order they appear. */
export const cameraLetter = (n: number): string => String.fromCharCode(65 + (n % 26));

/** SVG markup for one element (a `<g>` without the id, which the editor adds). */
export function elementSvg(e: Element): string {
  switch (e.type) {
    case "room":
      return `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" fill="#f3f5f6" stroke="#c4cacf" stroke-width="2"/>${e.label ? `<text x="${e.x + 10}" y="${e.y + 24}" font-size="18" fill="#6e7781" font-family="Arial, Helvetica, sans-serif">${esc(e.label)}</text>` : ""}`;
    case "wall":
      return `<line x1="${e.x1}" y1="${e.y1}" x2="${e.x2}" y2="${e.y2}" stroke="#3b4148" stroke-width="10" stroke-linecap="square"/>`;
    case "door":
      return `<g transform="translate(${e.x} ${e.y}) rotate(${e.rot})"><rect x="-45" y="-6" width="90" height="12" fill="#ffffff" stroke="none"/><line x1="-45" y1="0" x2="-45" y2="-90" stroke="#3b4148" stroke-width="3"/><path d="M -45 -90 A 90 90 0 0 1 45 0" fill="none" stroke="#6e7781" stroke-width="2" stroke-dasharray="6 4"/></g>`;
    case "window":
      return `<g transform="translate(${e.x} ${e.y}) rotate(${e.rot})"><rect x="-60" y="-6" width="120" height="12" fill="#dff1fb" stroke="#3b4148" stroke-width="2"/><line x1="-60" y1="0" x2="60" y2="0" stroke="#0969da" stroke-width="2"/></g>`;
    case "furniture": {
      const hw = e.w / 2, hh = e.h / 2;
      const shape = e.kind === "round_table" || e.kind === "plant" ? `<ellipse cx="0" cy="0" rx="${hw}" ry="${hh}" fill="${e.kind === "plant" ? "#d3efd6" : "#efe6d8"}" stroke="#6e7781" stroke-width="2"/>` : `<rect x="${-hw}" y="${-hh}" width="${e.w}" height="${e.h}" rx="${e.kind === "chair" ? 8 : 3}" fill="#efe6d8" stroke="#6e7781" stroke-width="2"/>`;
      const extra = e.kind === "bed" ? `<rect x="${-hw + 8}" y="${-hh + 8}" width="${e.w - 16}" height="34" rx="6" fill="#ffffff" stroke="#9aa4ad"/>` : e.kind === "sofa" ? `<rect x="${-hw}" y="${-hh}" width="${e.w}" height="22" rx="3" fill="#dccfbb" stroke="#6e7781" stroke-width="2"/>` : "";
      const name = e.label || FURNITURE.find((f) => f.kind === e.kind)?.label || "";
      return `<g transform="translate(${e.x} ${e.y}) rotate(${e.rot})">${shape}${extra}<text x="0" y="5" text-anchor="middle" font-size="14" fill="#3b4148" font-family="Arial, Helvetica, sans-serif" transform="rotate(${-e.rot})">${esc(name)}</text></g>`;
    }
    case "character":
      return `<g transform="translate(${e.x} ${e.y}) rotate(${e.rot})"><circle r="20" fill="${e.color}" stroke="#ffffff" stroke-width="3"/><path d="M 0 -26 L 8 -16 L -8 -16 Z" fill="${e.color}"/></g><text x="${e.x}" y="${e.y + 38}" text-anchor="middle" font-size="15" font-weight="600" fill="${e.color}" font-family="Arial, Helvetica, sans-serif">${esc(e.label)}</text>`;
    case "camera":
      return `<g transform="translate(${e.x} ${e.y}) rotate(${e.rot})"><path d="M 0 0 L -95 -190 L 95 -190 Z" fill="#0969da" fill-opacity="0.12" stroke="#0969da" stroke-opacity="0.5" stroke-dasharray="8 6"/><rect x="-18" y="-14" width="36" height="28" rx="4" fill="#1f2328"/><rect x="-10" y="-26" width="20" height="14" rx="3" fill="#1f2328"/><text x="0" y="6" text-anchor="middle" font-size="16" font-weight="700" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" transform="rotate(${-e.rot})">${esc(e.label)}</text></g>`;
    case "light":
      return `<g transform="translate(${e.x} ${e.y}) rotate(${e.rot})"><path d="M 0 0 L -50 -110 L 50 -110 Z" fill="#fbbf24" fill-opacity="0.2" stroke="#bf8700" stroke-opacity="0.5" stroke-dasharray="5 4"/><circle r="16" fill="#fff3bf" stroke="#bf8700" stroke-width="3"/><path d="M -8 -8 L 8 8 M 8 -8 L -8 8" stroke="#bf8700" stroke-width="2"/></g><text x="${e.x}" y="${e.y + 34}" text-anchor="middle" font-size="14" fill="#7d4e00" font-family="Arial, Helvetica, sans-serif">${esc(e.label || e.kind)}</text>`;
    case "path": {
      const pts = e.points.map((p) => `${p[0]},${p[1]}`).join(" ");
      const n = e.points.length;
      const [ax, ay] = e.points[n - 2];
      const [bx, by] = e.points[n - 1];
      const ang = Math.atan2(by - ay, bx - ax);
      const h1: [number, number] = [bx - 18 * Math.cos(ang - 0.45), by - 18 * Math.sin(ang - 0.45)];
      const h2: [number, number] = [bx - 18 * Math.cos(ang + 0.45), by - 18 * Math.sin(ang + 0.45)];
      return `<polyline points="${pts}" fill="none" stroke="${e.color}" stroke-width="4" stroke-dasharray="12 8" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${r1(h1[0])},${r1(h1[1])} ${bx},${by} ${r1(h2[0])},${r1(h2[1])}" fill="none" stroke="${e.color}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>${e.label ? `<text x="${e.points[0][0] + 8}" y="${e.points[0][1] - 10}" font-size="15" fill="${e.color}" font-family="Arial, Helvetica, sans-serif">${esc(e.label)}</text>` : ""}`;
    }
    case "label":
      return `<text x="${e.x}" y="${e.y}" font-size="22" fill="#1f2328" font-family="Arial, Helvetica, sans-serif">${esc(e.text)}</text>`;
  }
}

/** A whole plan as a standalone SVG string (grid, elements in order). */
export function planToSvg(doc: PlanDoc, opts: { grid?: boolean } = {}): string {
  const grid = opts.grid !== false;
  const lines: string[] = [];
  if (grid) {
    for (let x = 0; x <= doc.width; x += GRID) lines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${doc.height}" stroke="${x % (GRID * 5) === 0 ? "#d0d5d9" : "#e8ebed"}" stroke-width="1"/>`);
    for (let y = 0; y <= doc.height; y += GRID) lines.push(`<line x1="0" y1="${y}" x2="${doc.width}" y2="${y}" stroke="${y % (GRID * 5) === 0 ? "#d0d5d9" : "#e8ebed"}" stroke-width="1"/>`);
  }
  const body = doc.elements.map((e) => `<g>${elementSvg(e)}</g>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${doc.width} ${doc.height}" width="${doc.width}" height="${doc.height}"><rect width="100%" height="100%" fill="#ffffff"/>${lines.join("")}${body}</svg>`;
}

// ---------------------------------------------------------------- geometry for selecting and moving

export type Box = { x: number; y: number; w: number; h: number };

export function elementBox(e: Element): Box {
  switch (e.type) {
    case "room":
      return { x: e.x, y: e.y, w: e.w, h: e.h };
    case "wall":
      return { x: Math.min(e.x1, e.x2) - 6, y: Math.min(e.y1, e.y2) - 6, w: Math.abs(e.x2 - e.x1) + 12, h: Math.abs(e.y2 - e.y1) + 12 };
    case "path": {
      const xs = e.points.map((p) => p[0]), ys = e.points.map((p) => p[1]);
      return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    }
    case "label":
      return { x: e.x, y: e.y - 22, w: Math.max(40, e.text.length * 12), h: 28 };
    case "furniture": {
      const r = (e.rot * Math.PI) / 180;
      const w = Math.abs(e.w * Math.cos(r)) + Math.abs(e.h * Math.sin(r));
      const h = Math.abs(e.w * Math.sin(r)) + Math.abs(e.h * Math.cos(r));
      return { x: e.x - w / 2, y: e.y - h / 2, w, h };
    }
    case "door":
      return { x: e.x - 50, y: e.y - 50, w: 100, h: 100 };
    case "window":
      return { x: e.x - 60, y: e.y - 20, w: 120, h: 40 };
    case "character":
      return { x: e.x - 24, y: e.y - 28, w: 48, h: 70 };
    case "camera":
      return { x: e.x - 24, y: e.y - 30, w: 48, h: 60 };
    case "light":
      return { x: e.x - 20, y: e.y - 20, w: 40, h: 56 };
  }
}

/** Move an element by (dx, dy), snapping to the grid step. */
export function moveElement(e: Element, dx: number, dy: number): Element {
  const m = (v: number) => Math.round(v * 100) / 100;
  switch (e.type) {
    case "wall":
      return { ...e, x1: m(e.x1 + dx), y1: m(e.y1 + dy), x2: m(e.x2 + dx), y2: m(e.y2 + dy) };
    case "path":
      return { ...e, points: e.points.map((p) => [m(p[0] + dx), m(p[1] + dy)] as [number, number]) };
    default:
      return { ...e, x: m(e.x + dx), y: m(e.y + dy) } as Element;
  }
}

export const hasRotation = (e: Element): e is Extract<Element, { rot: number }> => "rot" in e;

export function rotateElement(e: Element, deg: number): Element {
  if (!hasRotation(e)) return e;
  return { ...e, rot: (((e.rot + deg) % 360) + 360) % 360 } as Element;
}

export function duplicateElement(e: Element): Element {
  return { ...moveElement(e, 50, 50), id: newElementId() };
}

export const defaultLabel = (e: Element): string => ("label" in e ? e.label : e.type === "label" ? e.text : "");

export function clampToPlan(e: Element): Element {
  const b = elementBox(e);
  let dx = 0, dy = 0;
  if (b.x < 0) dx = -b.x;
  else if (b.x + b.w > PLAN_W) dx = PLAN_W - (b.x + b.w);
  if (b.y < 0) dy = -b.y;
  else if (b.y + b.h > PLAN_H) dy = PLAN_H - (b.y + b.h);
  return dx || dy ? moveElement(e, dx, dy) : e;
}
