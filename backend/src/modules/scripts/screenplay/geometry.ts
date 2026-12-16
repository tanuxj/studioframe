import type { ScreenplayDoc } from "./model";

export type PaperSize = "letter" | "a4";
export const LINES_PER_PAGE = 55;
export const MEASURE = {
  scene_heading: 60,
  action: 60,
  character: 38,
  dialogue: 35,
  parenthetical: 25,
  transition: 15,
  shot: 60,
  general: 60,
  lyric: 35,
  centered: 60,
  page_break: 0,
} as const;
export const SPACE_BEFORE = {
  scene_heading: 2,
  action: 1,
  character: 1,
  dialogue: 0,
  parenthetical: 0,
  transition: 1,
  shot: 1,
  general: 1,
  lyric: 1,
  centered: 1,
  page_break: 0,
} as const;
export const ELEMENT_COL = {
  character: 22,
  dialogue: 10,
  parenthetical: 16,
  lyric: 10,
} as const;
export const DUAL_COL = {
  left: { character: 8, dialogue: 3, parenthetical: 5 },
  right: { character: 34, dialogue: 29, parenthetical: 31 },
} as const;

export function pageGeometry(doc: ScreenplayDoc) {
  const a4 = doc.settings?.paperSize === "a4";
  return {
    paperSize: a4 ? ("a4" as const) : ("letter" as const),
    width: a4 ? 595.28 : 612,
    height: a4 ? 841.89 : 792,
    lines: a4 ? 58 : LINES_PER_PAGE,
    columns: a4 ? 57 : 60,
    left: 108,
    top: 66,
    lineHeight: 12,
    characterWidth: 7.2,
  };
}
