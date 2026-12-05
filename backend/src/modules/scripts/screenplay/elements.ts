import { UPPERCASE_TYPES, type ElementType } from "./model";

/** Editing rules that make the page format itself. Pure functions so they are tested without a browser. */

const SLUG_TYPED = /^(?:INT|EXT|EST|INT\.?\/EXT|EXT\.?\/INT|I\/E)\./i;

/** What a line of text becomes while typing. Returns null to leave the element type alone. */
export function promote(type: ElementType, text: string): ElementType | null {
  if (type === "action" && SLUG_TYPED.test(text)) return "scene_heading";
  if (type === "action" && /^[A-Z0-9 .'\-]+TO:$/.test(text.trim()) && text.trim().length > 3) return "transition";
  return null;
}

/** The element a new line gets when the writer presses Enter at the end of `type`. */
export function nextOnEnter(type: ElementType, text: string): ElementType {
  switch (type) {
    case "scene_heading":
      return "action";
    case "character":
      return "dialogue";
    case "parenthetical":
      return "dialogue";
    case "dialogue":
      return text.trim() === "" ? "action" : "character";
    case "transition":
      return "scene_heading";
    case "action":
      return "action";
    default:
      return "action";
  }
}

const TAB_CYCLE: ElementType[] = ["action", "character", "parenthetical", "dialogue", "transition", "scene_heading"];

/** Tab / Shift+Tab move the current element through the cycle, as production apps do. */
export function cycleType(type: ElementType, direction: 1 | -1): ElementType {
  const i = TAB_CYCLE.indexOf(type);
  if (i === -1) return "action";
  return TAB_CYCLE[(i + direction + TAB_CYCLE.length) % TAB_CYCLE.length];
}

/** Normalise text for the element it sits in (capitalisation only; never rewrites the writer's words). */
export function applyCase(type: ElementType, text: string): string {
  return UPPERCASE_TYPES.has(type) ? text.toUpperCase() : text;
}

/** A parenthetical is stored with its brackets so exports are exact. */
export function wrapParenthetical(text: string): string {
  const t = text.trim();
  if (!t) return "";
  return t.startsWith("(") && t.endsWith(")") ? t : `(${t.replace(/^\(|\)$/g, "")})`;
}
