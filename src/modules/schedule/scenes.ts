import { paginate } from "../scripts/screenplay/paginate";
import type { ScreenplayDoc } from "../scripts/screenplay/model";
import { eighthsFromLines } from "./model";

/** Blocks that print with a blank line above them. */
const SPACED = new Set(["scene_heading", "action", "character", "transition", "shot"]);

/** Length of every scene in eighths of a page, from the same layout the screenplay editor uses. */
export function sceneEighths(doc: ScreenplayDoc): Map<string, number> {
  const placed = new Map(paginate(doc).blocks.map((b) => [b.id, b.lines]));
  const lines = new Map<string, number>();
  let current: string | null = null;
  for (const b of doc.blocks) {
    if (b.type === "scene_heading" && b.text.trim()) {
      current = b.id;
      lines.set(current, 0);
    }
    if (!current) continue;
    lines.set(current, (lines.get(current) ?? 0) + (placed.get(b.id) ?? 0) + (SPACED.has(b.type) ? 1 : 0));
  }
  return new Map([...lines].map(([id, n]) => [id, eighthsFromLines(n)]));
}
