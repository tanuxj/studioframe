/**
 * A moodboard is one JSON document: a large free canvas holding images, notes, colour swatches and labelled groups.
 * Order is the `z` value. A group is a labelled frame; items whose centre lies inside it move with it (client side),
 * so the server only has to validate shapes, limits and colours.
 */

export const BOARD_W = 3200;
export const BOARD_H = 2000;
export const MAX_ITEMS = 400;
export const MAX_TEXT = 1000;

export const NOTE_COLORS = ["#fff4c2", "#d8f0ec", "#fde0e0", "#e1e8fb", "#ece1f7", "#ffffff"] as const;
export const SECTIONS = ["Reference images", "Colour palette", "Visual themes", "Locations", "Costume", "Production design", "Lighting", "Camera"] as const;

export type Item =
  | { id: string; type: "image"; assetId: string; x: number; y: number; w: number; h: number; z: number; caption: string }
  | { id: string; type: "note"; x: number; y: number; w: number; h: number; z: number; text: string; color: string }
  | { id: string; type: "swatch"; x: number; y: number; w: number; h: number; z: number; hex: string; label: string }
  | { id: string; type: "group"; x: number; y: number; w: number; h: number; z: number; title: string };

export type BoardDoc = { v: 1; width: number; height: number; items: Item[] };

export const emptyBoard = (): BoardDoc => ({ v: 1, width: BOARD_W, height: BOARD_H, items: [] });

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, min: number, max: number): number | null => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? Math.round(v * 100) / 100 : null);
const str = (v: unknown, max: number): string | null => (typeof v === "string" && v.length <= max ? v : null);
const HEX = /^#[0-9a-fA-F]{6}$/;
const ID = /^[A-Za-z0-9_-]{1,40}$/;

export type Validated = { ok: true; doc: BoardDoc } | { ok: false; error: string };

export function validateBoard(input: unknown): Validated {
  if (!isObj(input) || input.v !== 1 || !Array.isArray(input.items)) return { ok: false, error: "This moodboard is not in a format we can save." };
  if (input.items.length > MAX_ITEMS) return { ok: false, error: `A moodboard can hold up to ${MAX_ITEMS} items.` };
  const seen = new Set<string>();
  const items: Item[] = [];
  for (const raw of input.items) {
    if (!isObj(raw) || typeof raw.id !== "string" || !ID.test(raw.id) || seen.has(raw.id)) return { ok: false, error: "An item on this moodboard is not valid." };
    seen.add(raw.id);
    const x = num(raw.x, -BOARD_W, BOARD_W * 2);
    const y = num(raw.y, -BOARD_H, BOARD_H * 2);
    const w = num(raw.w, 20, BOARD_W);
    const h = num(raw.h, 20, BOARD_H);
    const z = num(raw.z, 0, 1_000_000);
    if (x === null || y === null || w === null || h === null || z === null) return { ok: false, error: "An item on this moodboard has an invalid position or size." };
    const base = { id: raw.id, x, y, w, h, z };
    switch (raw.type) {
      case "image": {
        const caption = str(raw.caption ?? "", MAX_TEXT);
        if (typeof raw.assetId !== "string" || raw.assetId.length > 64 || caption === null) return { ok: false, error: "An image on this moodboard is not valid." };
        items.push({ ...base, type: "image", assetId: raw.assetId, caption });
        break;
      }
      case "note": {
        const text = str(raw.text ?? "", MAX_TEXT);
        if (text === null || typeof raw.color !== "string" || !(NOTE_COLORS as readonly string[]).includes(raw.color)) return { ok: false, error: "A note on this moodboard is not valid." };
        items.push({ ...base, type: "note", text, color: raw.color });
        break;
      }
      case "swatch": {
        const label = str(raw.label ?? "", 60);
        if (typeof raw.hex !== "string" || !HEX.test(raw.hex) || label === null) return { ok: false, error: "A colour swatch on this moodboard is not valid." };
        items.push({ ...base, type: "swatch", hex: raw.hex.toLowerCase(), label });
        break;
      }
      case "group": {
        const title = str(raw.title ?? "", 80);
        if (title === null) return { ok: false, error: "A group on this moodboard is not valid." };
        items.push({ ...base, type: "group", title });
        break;
      }
      default:
        return { ok: false, error: "An item on this moodboard has an unknown type." };
    }
  }
  return { ok: true, doc: { v: 1, width: BOARD_W, height: BOARD_H, items } };
}

export const imageAssetIds = (doc: BoardDoc): string[] => [...new Set(doc.items.flatMap((i) => (i.type === "image" ? [i.assetId] : [])))];

export function newItemId(): string {
  return "i" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export const topZ = (doc: BoardDoc): number => doc.items.reduce((m, i) => Math.max(m, i.z), 0);

/** Items whose centre lies inside the group frame (the group itself excluded). */
export function groupMembers(doc: BoardDoc, groupId: string): Item[] {
  const g = doc.items.find((i) => i.id === groupId && i.type === "group");
  if (!g) return [];
  return doc.items.filter((i) => i.id !== g.id && i.x + i.w / 2 >= g.x && i.x + i.w / 2 <= g.x + g.w && i.y + i.h / 2 >= g.y && i.y + i.h / 2 <= g.y + g.h);
}

export function moveItems(doc: BoardDoc, ids: Set<string>, dx: number, dy: number): BoardDoc {
  return { ...doc, items: doc.items.map((i) => (ids.has(i.id) ? { ...i, x: Math.round((i.x + dx) * 100) / 100, y: Math.round((i.y + dy) * 100) / 100 } : i)) };
}

/** Send an item to the front or back by renumbering z. Groups always stay below non-group items. */
export function reorder(doc: BoardDoc, id: string, toFront: boolean): BoardDoc {
  const target = doc.items.find((i) => i.id === id);
  if (!target) return doc;
  const others = doc.items.filter((i) => i.id !== id).sort((a, b) => a.z - b.z);
  const ordered = toFront ? [...others, target] : [target, ...others];
  const groups = ordered.filter((i) => i.type === "group");
  const rest = ordered.filter((i) => i.type !== "group");
  const final = [...groups, ...rest];
  const z = new Map(final.map((i, n) => [i.id, n + 1]));
  return { ...doc, items: doc.items.map((i) => ({ ...i, z: z.get(i.id) ?? i.z })) };
}

export function resizeItem(doc: BoardDoc, id: string, w: number, h: number): BoardDoc {
  return { ...doc, items: doc.items.map((i) => (i.id === id ? { ...i, w: Math.min(BOARD_W, Math.max(40, Math.round(w))), h: Math.min(BOARD_H, Math.max(40, Math.round(h))) } : i)) };
}
