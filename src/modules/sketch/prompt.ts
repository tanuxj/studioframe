import type { ScreenplayDoc } from "../scripts/screenplay/model";
import { normalizeCue, parseSlugline } from "../scripts/screenplay/outline";

export const STYLES = [
  { key: "pencil", label: "Pencil storyboard", text: "loose graphite pencil storyboard panel on off-white paper, visible construction lines, soft shading, hand-drawn" },
  { key: "ink", label: "Ink panel", text: "black ink line storyboard panel, confident brush-pen contours, minimal hatching, flat white background" },
  { key: "blocking", label: "Rough blocking", text: "very rough blocking sketch, simple shapes and stick-like figures, arrows for movement, quick marker lines" },
  { key: "thumbnail", label: "Value thumbnail", text: "small value thumbnail in three greys, big simple shapes, strong light and shadow masses, no detail" },
] as const;
export type StyleKey = (typeof STYLES)[number]["key"];
export const STYLE_KEYS = STYLES.map((s) => s.key) as unknown as [StyleKey, ...StyleKey[]];

export const MAX_TRANSCRIPT = 1500;
export const MAX_REFINEMENT = 400;

export type SceneContext = { slugline: string; setting: string | null; time: string | null; location: string; characters: string[]; action: string };

/**
 * Only the one scene is ever read out of the screenplay: its heading, who speaks in it and a short excerpt of its
 * action lines. The rest of the script never goes near a provider.
 */
export function sceneContext(doc: ScreenplayDoc, sceneBlockId: string): SceneContext | null {
  const start = doc.blocks.findIndex((b) => b.id === sceneBlockId && b.type === "scene_heading");
  if (start < 0) return null;
  const heading = doc.blocks[start].text.trim().toUpperCase();
  const slug = parseSlugline(heading);
  const characters = new Set<string>();
  const action: string[] = [];
  for (let i = start + 1; i < doc.blocks.length && doc.blocks[i].type !== "scene_heading"; i++) {
    const b = doc.blocks[i];
    if (b.type === "character") {
      const n = normalizeCue(b.text);
      if (n) characters.add(n);
    } else if (b.type === "action" && b.text.trim()) action.push(b.text.trim());
  }
  return { slugline: heading, setting: slug.setting, time: slug.time, location: slug.location, characters: [...characters].slice(0, 8), action: action.join(" ").slice(0, 600) };
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** The text sent to the image provider: the user's description first, then the scene facts, then the style. */
export function buildPrompt(input: { transcript: string; style: StyleKey; refinement?: string | null; scene?: SceneContext | null }): string {
  const style = STYLES.find((s) => s.key === input.style) ?? STYLES[0];
  const parts = [`Storyboard panel: ${clean(input.transcript).slice(0, MAX_TRANSCRIPT)}`];
  if (input.refinement && clean(input.refinement)) parts.push(`Change from the previous attempt: ${clean(input.refinement).slice(0, MAX_REFINEMENT)}`);
  const s = input.scene;
  if (s) {
    const facts = [s.setting ? (s.setting === "INT" ? "interior" : s.setting === "EXT" ? "exterior" : "interior and exterior") : null, s.location ? s.location.toLowerCase() : null, s.time ? s.time.toLowerCase() : null].filter(Boolean).join(", ");
    if (facts) parts.push(`Scene setting: ${facts}.`);
    if (s.characters.length) parts.push(`Characters in the scene: ${s.characters.map((c) => c.toLowerCase()).join(", ")}.`);
    if (s.action) parts.push(`Scene action for context: ${s.action}`);
  }
  parts.push(`Style: ${style.text}. This is a planning sketch for a film storyboard, not a finished picture.`);
  parts.push("Do not render photorealistic images, colour film stills or finished concept art. No text, captions, logos or watermarks. Do not depict real people or likenesses of real actors.");
  return parts.join(" ");
}

/** A short, human-readable summary of what will be sent (shown next to the result). */
export function promptSummary(input: { style: StyleKey; hasScene: boolean; refined: boolean }): string {
  const style = STYLES.find((s) => s.key === input.style)?.label ?? "Pencil storyboard";
  return `${style}${input.hasScene ? " · with scene context" : ""}${input.refined ? " · refined" : ""}`;
}
