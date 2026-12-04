import { paginate } from "./paginate";
import type { ScreenplayDoc } from "./model";

export type Slugline = { setting: "INT" | "EXT" | "INT/EXT" | null; location: string; time: string | null };

const SETTING_RE = /^(INT\.?\/EXT|EXT\.?\/INT|I\/E|INT|EXT|EST)\.?\s+/i;

/** "INT. KITCHEN - NIGHT" -> { setting: "INT", location: "KITCHEN", time: "NIGHT" }. Tolerant of odd input. */
export function parseSlugline(text: string): Slugline {
  let rest = text.trim().replace(/\s+/g, " ");
  let setting: Slugline["setting"] = null;
  const m = SETTING_RE.exec(rest);
  if (m) {
    const s = m[1].toUpperCase().replace(".", "");
    setting = s === "INT/EXT" || s === "EXT/INT" || s === "I/E" ? "INT/EXT" : s === "EXT" || s === "EST" ? "EXT" : "INT";
    rest = rest.slice(m[0].length);
  }
  const dash = rest.lastIndexOf(" - ");
  if (dash > 0) return { setting, location: rest.slice(0, dash).trim().toUpperCase(), time: rest.slice(dash + 3).trim().toUpperCase() || null };
  return { setting, location: rest.toUpperCase(), time: null };
}

export type SceneEntry = { blockId: string; index: number; number: string | null; heading: string; page: number } & Slugline;

/** The live scene list shown in the navigator. Scenes with an empty heading are skipped. */
export function extractScenes(doc: ScreenplayDoc): SceneEntry[] {
  const pag = paginate(doc);
  const page = new Map(pag.blocks.map((b) => [b.id, b.startPage]));
  const scenes: SceneEntry[] = [];
  for (const b of doc.blocks) {
    if (b.type !== "scene_heading" || !b.text.trim()) continue;
    scenes.push({ blockId: b.id, index: scenes.length + 1, number: b.sceneNumber ?? null, heading: b.text.trim().toUpperCase(), page: page.get(b.id) ?? 1, ...parseSlugline(b.text) });
  }
  return scenes;
}

/** "BOB (V.O.)", "BOB (CONT'D)", "BOB ^" -> "BOB". */
export function normalizeCue(text: string): string {
  return text.replace(/\^/g, "").replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim().toUpperCase();
}

export type CharacterEntry = { name: string; lines: number; firstScene: number | null };

/** Characters detected from cues, with how many speeches they have and the first scene they speak in. */
export function extractCharacters(doc: ScreenplayDoc): CharacterEntry[] {
  const map = new Map<string, CharacterEntry>();
  let scene = 0;
  for (const b of doc.blocks) {
    if (b.type === "scene_heading" && b.text.trim()) scene++;
    if (b.type !== "character") continue;
    const name = normalizeCue(b.text);
    if (!name) continue;
    const e = map.get(name) ?? { name, lines: 0, firstScene: scene || null };
    e.lines++;
    map.set(name, e);
  }
  return [...map.values()].sort((a, b) => b.lines - a.lines || a.name.localeCompare(b.name));
}

/** Word count of everything that is spoken or described (title page excluded). */
export function wordCount(doc: ScreenplayDoc): number {
  let n = 0;
  for (const b of doc.blocks) n += b.text.trim() ? b.text.trim().split(/\s+/).length : 0;
  return n;
}
