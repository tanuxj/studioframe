import { extractScenes, normalizeCue, parseSlugline } from "../scripts/screenplay/outline";
import type { ScreenplayDoc } from "../scripts/screenplay/model";
import { elementKey, type CategoryKey } from "./categories";

/** A proposed breakdown item. Never applied automatically: the user reviews and accepts. */
export type Suggestion = { sceneBlockId: string; category: CategoryKey; name: string; reason: string };

const VEHICLES = ["car", "truck", "van", "bus", "taxi", "cab", "motorcycle", "motorbike", "bicycle", "bike", "helicopter", "plane", "boat", "ship", "train", "ambulance", "limo", "limousine", "jeep", "scooter"];
const ANIMALS = ["dog", "cat", "horse", "bird", "cow", "pig", "snake", "wolf", "bear", "deer", "puppy", "kitten", "parrot", "fish"];
const STUNTS = ["fight", "punches", "kicks", "jumps off", "falls from", "crashes", "tumbles", "dives", "leaps"];
const SFX = ["explosion", "explodes", "fire", "smoke", "rain", "snow", "fog", "gunshot", "shoots", "blood"];
const NOT_PROPS = new Set(["INT", "EXT", "CUT", "FADE", "DISSOLVE", "CONTINUOUS", "LATER", "DAY", "NIGHT", "MORNING", "EVENING", "SUPER", "TITLE", "ANGLE", "CLOSE", "WIDE", "POV", "INSERT", "BACK", "FLASHBACK", "BEGIN", "END", "OVER", "THE", "AND", "BUT", "FOR", "WITH", "FROM", "INTO", "ONTO"]);

const wordRe = (w: string) => new RegExp(`\\b${w}\\b`, "i");

/**
 * Suggest breakdown items for every scene of a screenplay: speaking characters (cast), the location from the heading,
 * ALL-CAPS words in action lines (the usual convention for props and notable elements), and a few keyword-based
 * hints for vehicles, animals, stunts and effects. Items in `existing` ("sceneBlockId|category|key") are skipped.
 */
export function suggestBreakdown(doc: ScreenplayDoc, existing: ReadonlySet<string> = new Set()): Suggestion[] {
  const scenes = extractScenes(doc);
  const out: Suggestion[] = [];
  const seen = new Set<string>();
  const add = (sceneBlockId: string, category: CategoryKey, name: string, reason: string) => {
    const clean = name.trim().replace(/\s+/g, " ");
    if (!clean || clean.length > 120) return;
    const id = `${sceneBlockId}|${category}|${elementKey(clean)}`;
    if (seen.has(id) || existing.has(id)) return;
    seen.add(id);
    out.push({ sceneBlockId, category, name: clean, reason });
  };

  const speakers = new Set(doc.blocks.filter((b) => b.type === "character").map((b) => normalizeCue(b.text)));
  const sceneIds = new Set(scenes.map((s) => s.blockId));
  let current: string | null = null;
  for (const b of doc.blocks) {
    if (b.type === "scene_heading" && sceneIds.has(b.id)) {
      current = b.id;
      const loc = parseSlugline(b.text).location;
      if (loc) add(b.id, "location", titleCase(loc), "Scene heading");
      continue;
    }
    if (!current) continue;
    if (b.type === "character") {
      const name = normalizeCue(b.text);
      if (name) add(current, "cast", titleCase(name), "Speaks in the scene");
    } else if (b.type === "action") {
      const text = b.text;
      for (const m of text.matchAll(/\b[A-Z][A-Z'’-]{2,}(?:\s+[A-Z][A-Z'’-]{2,})*\b/g)) {
        const phrase = m[0];
        const first = phrase.split(/\s+/)[0];
        if (NOT_PROPS.has(first) && !phrase.includes(" ")) continue;
        if (speakers.has(phrase)) {
          add(current, "cast", titleCase(phrase), "Named in action");
          continue;
        }
        if (phrase.split(/\s+/).every((w) => NOT_PROPS.has(w))) continue;
        add(current, "props", titleCase(phrase), "Capitalized in action");
      }
      const lower = text.toLowerCase();
      for (const w of VEHICLES) if (wordRe(w).test(lower)) add(current, "vehicle", titleCase(w), "Mentioned in action");
      for (const w of ANIMALS) if (wordRe(w).test(lower)) add(current, "animal", titleCase(w), "Mentioned in action");
      for (const w of STUNTS) if (wordRe(w).test(lower)) add(current, "stunt", titleCase(w), "Possible stunt");
      for (const w of SFX) if (wordRe(w).test(lower)) add(current, "special_effect", titleCase(w), "Possible effect");
    }
  }
  return out;
}

function titleCase(s: string): string {
  return s.toLowerCase().replace(/(^|[\s/-])([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase());
}
