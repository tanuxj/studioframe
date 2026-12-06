import type { Block, ElementType, ScreenplayDoc } from "./model";
import { LINES_PER_PAGE, MEASURE, paginate } from "./paginate";

/**
 * Line-by-line layout of a screenplay, for the plain-text and PDF exports. Page assignment comes from `paginate`, the
 * same function the editor uses, so an exported page holds the same blocks as the page the writer sees. Columns are
 * counted in Courier characters (10 per inch) from the left text margin.
 */
export type PlacedLine = { row: number; col: number; text: string; bold?: boolean; italic?: boolean };
export type PageLayout = PlacedLine[];

/** Greedy word wrap that returns the lines. Mirrors `wrapLines` exactly (a test keeps the two equal). */
export function wrapText(text: string, width: number): string[] {
  if (width <= 0) return [text];
  const out: string[] = [];
  for (const para of text.split("\n")) {
    if (para.trim() === "") {
      out.push("");
      continue;
    }
    let cur = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      let w = word;
      while (w.length > width) {
        if (cur) {
          out.push(cur);
          cur = "";
        }
        out.push(w.slice(0, width));
        w = w.slice(width);
      }
      if (!cur) cur = w;
      else if (cur.length + 1 + w.length <= width) cur += " " + w;
      else {
        out.push(cur);
        cur = w;
      }
    }
    out.push(cur);
  }
  return out.length ? out : [""];
}

const SPACE_BEFORE: Record<ElementType, number> = { scene_heading: 2, action: 1, character: 1, dialogue: 0, parenthetical: 0, transition: 1, shot: 1, lyric: 1, centered: 1, page_break: 0 };
/** Left column of each element, as in the editor (character 3.7in, dialogue 2.5in, parenthetical 3.1in; text starts at 1.5in). */
const COL: Partial<Record<ElementType, number>> = { character: 22, dialogue: 10, parenthetical: 16, lyric: 10 };
const DUAL_COL = { left: { character: 8, dialogue: 3, parenthetical: 5 }, right: { character: 34, dialogue: 29, parenthetical: 31 } } as const;
const DUAL_MEASURE: Partial<Record<ElementType, number>> = { character: 18, dialogue: 18, parenthetical: 14 };
export const TEXT_WIDTH = 60;

const upper = (b: Block) => (b.type === "scene_heading" || b.type === "character" || b.type === "transition" || b.type === "shot" ? b.text.toUpperCase() : b.text);

function place(b: Block, lines: string[]): { col: number; text: string }[] {
  const dual = b.dual ? DUAL_COL[b.dual] : undefined;
  const dualCol = dual && (dual as Record<string, number>)[b.type];
  return lines.map((t) => {
    let col = dualCol ?? COL[b.type] ?? 0;
    if (!dualCol) {
      if (b.type === "transition") col = TEXT_WIDTH - t.length;
      else if (b.type === "centered") col = Math.max(0, Math.floor((TEXT_WIDTH - t.length) / 2));
    }
    return { col, text: t };
  });
}

/** Lay every block of the script out on pages of `LINES_PER_PAGE` rows. The title page is not included. */
export function layoutScreenplay(doc: ScreenplayDoc): PageLayout[] {
  const placedBlocks = paginate(doc).blocks;
  const pages: PageLayout[] = [[]];
  let page = 0; // index into pages
  let used = 0;
  let prevExists = false;
  let dualPage = 0;
  let dualRow = 0;
  let rightRow = 0;
  let speaker = "";

  const emit = (p: number, row: number, b: Block, text: string, col: number) => {
    while (pages.length <= p) pages.push([]);
    pages[p].push({ row, col, text, bold: b.type === "scene_heading", italic: b.type === "lyric" });
  };

  doc.blocks.forEach((b, i) => {
    const info = placedBlocks[i];
    if (b.type === "page_break") {
      page++;
      used = 0;
      while (pages.length <= page) pages.push([]);
      prevExists = true;
      return;
    }
    const lines = wrapText(upper(b), (b.dual && DUAL_MEASURE[b.type]) || MEASURE[b.type]);
    if (b.dual === "right") {
      if (b.type === "character") rightRow = dualRow;
      let r = rightRow;
      for (const l of place(b, lines)) {
        emit(dualPage, r, b, l.text, l.col);
        r++;
      }
      rightRow = r;
      prevExists = true;
      return;
    }
    // Pagination may have moved the block to a later page (keep-with-next, unsplittable blocks).
    if (info.startPage - 1 > page) {
      page = info.startPage - 1;
      used = 0;
    }
    if (b.type === "character" && !b.dual) speaker = b.text.toUpperCase().replace(/\s*\(CONT'D\)\s*$/i, "").trim();
    const before = used === 0 || !prevExists ? 0 : SPACE_BEFORE[b.type];
    let row = used + before;
    const placed = place(b, lines);
    if (b.dual === "left" && b.type === "character") {
      dualPage = page;
      dualRow = row;
    }
    // Speech that runs over a page break: close the page with (MORE) and open the next with the speaker's name and (CONT'D).
    const splittable = b.type === "dialogue" && !b.dual && speaker !== "";
    placed.forEach((l, li) => {
      if (splittable && li > 0 && row >= LINES_PER_PAGE - 1 && !(li === placed.length - 1 && row === LINES_PER_PAGE - 1)) {
        emit(page, row, b, "(MORE)", COL.character ?? 0);
        page++;
        emit(page, 0, b, `${speaker} (CONT'D)`, COL.character ?? 0);
        row = 1;
      } else if (row >= LINES_PER_PAGE) {
        page++;
        row = 0;
      }
      emit(page, row, b, l.text, l.col);
      row++;
    });
    used = row;
    prevExists = true;
  });
  return pages;
}

/** Plain text: each page as fixed-width lines (60 characters of text), the page number at the top right from page 2. */
export function renderPlainText(doc: ScreenplayDoc): string {
  const t = doc.titlePage;
  const out: string[] = [];
  const hasTitle = [t.title, t.credit, t.author, t.source, t.draftDate, t.contact].some(Boolean);
  if (hasTitle) {
    const centered = [t.title?.toUpperCase(), t.credit, t.author, t.source, t.draftDate].filter(Boolean) as string[];
    const rows: string[] = ["", "", "", "", "", "", "", ""];
    for (const c of centered) {
      for (const l of wrapText(c, TEXT_WIDTH)) rows.push(" ".repeat(Math.max(0, Math.floor((TEXT_WIDTH - l.length) / 2))) + l);
      rows.push("");
    }
    if (t.contact) rows.push("", "", "", "", "", "", ...t.contact.split("\n"));
    out.push(rows.join("\n"));
  }
  layoutScreenplay(doc).forEach((rowsOfPage, idx) => {
    const grid: string[] = [];
    for (const l of rowsOfPage) {
      const cur = (grid[l.row] ?? "").padEnd(l.col);
      grid[l.row] = cur.slice(0, l.col) + l.text;
    }
    const body = Array.from({ length: grid.length }, (_, k) => (grid[k] ?? "").trimEnd());
    const head = idx > 0 ? " ".repeat(TEXT_WIDTH - String(idx + 1).length - 1) + `${idx + 1}.` : "";
    out.push([head, ...body].join("\n").replace(/^\n/, ""));
  });
  return out.join("\n\n\f\n").replace(/\r/g, "") + "\n";
}
