import type { Block, ElementType, ScreenplayDoc } from "./model";

/**
 * Production page geometry in Courier 12pt (10 characters per inch, 6 lines per inch).
 * US Letter with 1in top/bottom margins gives 54-55 lines of text; one page is about one minute of screen time.
 */
export const LINES_PER_PAGE = 55;

/** Measure (characters per line) of each element, from the standard element indents. */
export const MEASURE: Record<ElementType, number> = {
  scene_heading: 60,
  action: 60,
  character: 38,
  dialogue: 35,
  parenthetical: 25,
  transition: 15,
  shot: 60,
  lyric: 35,
  centered: 60,
  page_break: 0,
};
/** Dual dialogue prints two columns, each about half the dialogue measure. */
const DUAL_MEASURE: Partial<Record<ElementType, number>> = { character: 18, dialogue: 18, parenthetical: 14 };

/** Blank lines that precede an element when it follows another one. */
const SPACE_BEFORE: Record<ElementType, number> = {
  scene_heading: 2,
  action: 1,
  character: 1,
  dialogue: 0,
  parenthetical: 0,
  transition: 1,
  shot: 1,
  lyric: 1,
  centered: 1,
  page_break: 0,
};

/** Greedy word wrap. A word longer than the measure is split so nothing can overflow. */
export function wrapLines(text: string, width: number): number {
  if (width <= 0) return 1;
  let lines = 0;
  for (const para of text.split("\n")) {
    if (para.trim() === "") {
      lines += 1;
      continue;
    }
    let len = 0;
    let n = 1;
    for (const word of para.split(/\s+/).filter(Boolean)) {
      let w = word.length;
      while (w > width) {
        if (len > 0) {
          n++;
          len = 0;
        }
        w -= width;
        n++;
      }
      if (len === 0) len = w;
      else if (len + 1 + w <= width) len += 1 + w;
      else {
        n++;
        len = w;
      }
    }
    lines += n;
  }
  return Math.max(1, lines);
}

export type PlacedBlock = { id: string; lines: number; startPage: number; endPage: number };
export type Pagination = { blocks: PlacedBlock[]; pages: number; runtimeMinutes: number };

const lineCount = (b: Block): number => wrapLines(b.type === "scene_heading" || b.type === "character" || b.type === "transition" ? b.text.toUpperCase() : b.text, (b.dual && DUAL_MEASURE[b.type]) || MEASURE[b.type]);

/**
 * Lay the script out on pages. Rules: a scene heading never ends a page alone; a character cue stays with its first
 * line of speech; long action and dialogue may split across pages (at least two lines on each side). A speech that
 * splits adds (MORE) and a "NAME (CONT'D)" line, which `layoutScreenplay` prints and this counts.
 * Dual dialogue is laid out as one column pair, so the right side takes no vertical space of its own.
 */
export function paginate(doc: ScreenplayDoc): Pagination {
  const placed: PlacedBlock[] = [];
  let page = 1;
  let used = 0; // lines used on the current page
  let prev: Block | null = null;
  let hasSpeaker = false;

  const blocks = doc.blocks;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === "page_break") {
      placed.push({ id: b.id, lines: 0, startPage: page, endPage: page });
      page++;
      used = 0;
      prev = b;
      continue;
    }
    const rightSide = b.dual === "right";
    if (b.type === "character" && !b.dual) hasSpeaker = true;
    // Right-hand dual dialogue sits beside the left side: no extra height beyond what exceeds the left column.
    const lines = lineCount(b);
    let before = used === 0 || !prev ? 0 : SPACE_BEFORE[b.type];
    if (rightSide) {
      const leftStart = placed.length ? placed[placed.length - 1] : null;
      placed.push({ id: b.id, lines, startPage: leftStart?.endPage ?? page, endPage: leftStart?.endPage ?? page });
      prev = b;
      continue;
    }
    // Keep-with-next: reserve room for the following line(s).
    const next = blocks[i + 1];
    const nextCost = next ? SPACE_BEFORE[next.type] + Math.min(lineCount(next), b.type === "scene_heading" ? 2 : 1) : 0;
    const keep = b.type === "scene_heading" || b.type === "character" || (b.type === "parenthetical" && next) ? nextCost : 0;
    const need = before + Math.min(lines, 1 + (b.type === "scene_heading" || b.type === "character" ? 0 : 1)) + keep;

    if (used + need > LINES_PER_PAGE && used > 0) {
      page++;
      used = 0;
      before = 0;
    }
    const startPage = page;
    const room = LINES_PER_PAGE - used - before;
    if (lines <= room) {
      used += before + lines;
    } else if (b.type === "dialogue" && !b.dual && hasSpeaker && room - 1 >= 2 && lines - (room - 1) >= 2) {
      // A speech that runs over the page break gets "(MORE)" on this page and "NAME (CONT'D)" on the next, each taking a line.
      let rest = lines - (room - 1);
      page++;
      while (1 + rest > LINES_PER_PAGE) {
        rest -= LINES_PER_PAGE - 2;
        page++;
      }
      used = 1 + rest;
    } else if (b.type === "action" && room >= 2 && lines - room >= 2) {
      // Split across the page break: the remainder starts the next page.
      page++;
      used = lines - room;
      while (used > LINES_PER_PAGE) {
        page++;
        used -= LINES_PER_PAGE;
      }
    } else {
      // Does not fit and may not split: start a fresh page.
      page++;
      used = lines;
      while (used > LINES_PER_PAGE) {
        page++;
        used -= LINES_PER_PAGE;
      }
      placed.push({ id: b.id, lines, startPage: page, endPage: page });
      prev = b;
      continue;
    }
    placed.push({ id: b.id, lines, startPage, endPage: page });
    prev = b;
  }
  const pages = Math.max(1, page);
  const runtimeMinutes = Math.max(0, Math.round(((pages - 1) * LINES_PER_PAGE + used) / LINES_PER_PAGE));
  return { blocks: placed, pages, runtimeMinutes };
}
