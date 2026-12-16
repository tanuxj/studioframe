import type { Block, ScreenplayDoc } from "./model";
import {
  DUAL_COL,
  ELEMENT_COL,
  MEASURE,
  SPACE_BEFORE,
  pageGeometry,
} from "./geometry";
import { wrapSource, type WrappedLine } from "./wrapping";

export type PlacedLine = {
  row: number;
  col: number;
  text: string;
  bold?: boolean;
  italic?: boolean;
  blockId?: string;
  start?: number;
  end?: number;
  marker?: boolean;
  dual?: "left" | "right";
  sceneNumber?: string;
};
export type PageLayout = PlacedLine[];
export type PlacedBlock = {
  id: string;
  lines: number;
  startPage: number;
  endPage: number;
};
export type DetailedLayout = {
  pages: PageLayout[];
  blocks: PlacedBlock[];
  runtimeMinutes: number;
};

/** One layout engine drives editing, pagination, print, text and PDF. Source block IDs never change. */
export function layoutDocument(doc: ScreenplayDoc): DetailedLayout {
  const geometry = pageGeometry(doc);
  const limit = geometry.lines;
  const pages: PageLayout[] = [[]];
  const positions = new Map<string, PlacedBlock>();
  let page = 0,
    used = 0,
    speaker = "";
  const nextPage = () => {
    page++;
    used = 0;
    while (pages.length <= page) pages.push([]);
  };
  const measure = (b: Block, dual = false) =>
    dual
      ? b.type === "parenthetical"
        ? 14
        : 18
      : Math.min(
          MEASURE[b.type],
          b.type === "character" ? geometry.columns - 22 : geometry.columns,
        );
  const linesOf = (b: Block, dual = false) =>
    wrapSource(b.text, measure(b, dual));
  const emit = (
    b: Block,
    line: WrappedLine,
    row: number,
    side?: "left" | "right",
  ) => {
    const text = ["scene_heading", "character", "transition", "shot"].includes(
      b.type,
    )
      ? line.text.toUpperCase()
      : line.text;
    let col = side
      ? ((DUAL_COL[side] as Partial<Record<Block["type"], number>>)[b.type] ??
        0)
      : ((ELEMENT_COL as Partial<Record<Block["type"], number>>)[b.type] ?? 0);
    if (!side && b.type === "transition") col = geometry.columns - text.length;
    if (b.type === "centered")
      col = Math.max(0, Math.floor((geometry.columns - text.length) / 2));
    pages[page].push({
      row,
      col,
      text,
      blockId: b.id,
      start: line.start,
      end: line.end,
      bold: b.type === "scene_heading",
      italic: b.type === "lyric",
      ...(side ? { dual: side } : {}),
      ...(b.type === "scene_heading" && line.start === 0 && b.sceneNumber
        ? { sceneNumber: b.sceneNumber }
        : {}),
    });
    const p = positions.get(b.id) ?? {
      id: b.id,
      lines: 0,
      startPage: page + 1,
      endPage: page + 1,
    };
    p.lines++;
    p.endPage = page + 1;
    positions.set(b.id, p);
  };
  const marker = (text: string, row: number, side?: "left" | "right") =>
    pages[page].push({
      row,
      col: side ? DUAL_COL[side].character : ELEMENT_COL.character,
      text,
      marker: true,
    });

  for (let i = 0; i < doc.blocks.length; i++) {
    const b = doc.blocks[i];
    if (b.type === "page_break") {
      positions.set(b.id, {
        id: b.id,
        lines: 0,
        startPage: page + 1,
        endPage: page + 1,
      });
      nextPage();
      speaker = "";
      continue;
    }
    // A dual pair consumes the height of its taller column. Dialogue inherits the cue's
    // side, including imported FDX files that mark only the two character paragraphs.
    if (b.type === "character" && b.dual === "left") {
      let middle = i + 1;
      while (
        middle < doc.blocks.length &&
        ["dialogue", "parenthetical"].includes(doc.blocks[middle].type)
      )
        middle++;
      if (
        doc.blocks[middle]?.type === "character" &&
        doc.blocks[middle].dual === "right"
      ) {
        let end = middle + 1;
        while (
          end < doc.blocks.length &&
          ["dialogue", "parenthetical"].includes(doc.blocks[end].type)
        )
          end++;
        const column = (bs: Block[]) =>
          bs.flatMap((block) =>
            linesOf(block, true).map((line) => ({ block, line })),
          );
        const left = column(doc.blocks.slice(i, middle)),
          right = column(doc.blocks.slice(middle, end));
        let start = used ? used + 1 : 0;
        if (limit - start < 3) {
          nextPage();
          start = 0;
        }
        const count = Math.max(left.length, right.length);
        let sourceRow = 0;
        const cue = (text: string) =>
          text
            .toUpperCase()
            .replace(/\s*\(CONT'D\)\s*$/i, "")
            .trim();
        while (sourceRow < count) {
          const remaining = count - sourceRow;
          let take = Math.min(
            remaining,
            limit - start - (remaining > limit - start ? 1 : 0),
          );
          if (remaining > take && remaining - take === 1 && take > 2) take--;
          for (let k = 0; k < take; k++, sourceRow++, start++) {
            if (left[sourceRow])
              emit(left[sourceRow].block, left[sourceRow].line, start, "left");
            if (right[sourceRow])
              emit(
                right[sourceRow].block,
                right[sourceRow].line,
                start,
                "right",
              );
          }
          if (sourceRow < count) {
            const leftContinues = sourceRow < left.length,
              rightContinues = sourceRow < right.length;
            if (leftContinues) marker("(MORE)", start, "left");
            if (rightContinues) marker("(MORE)", start, "right");
            nextPage();
            if (leftContinues) marker(`${cue(b.text)} (CONT'D)`, 0, "left");
            if (rightContinues)
              marker(`${cue(doc.blocks[middle].text)} (CONT'D)`, 0, "right");
            start = 1;
          }
        }
        used = start;
        i = end - 1;
        speaker = "";
        continue;
      }
    }
    const lines = linesOf(b);
    let before = used ? SPACE_BEFORE[b.type] : 0;
    const next = doc.blocks[i + 1];
    const keep =
      next &&
      (b.type === "scene_heading" ||
        b.type === "character" ||
        b.type === "parenthetical")
        ? SPACE_BEFORE[next.type] +
          Math.min(linesOf(next).length, b.type === "scene_heading" ? 2 : 1)
        : 0;
    const minimum =
      Math.min(
        lines.length,
        b.type === "scene_heading" || b.type === "character" ? lines.length : 2,
      ) + keep;
    if (used && used + before + minimum > limit) {
      nextPage();
      before = 0;
    }
    if (b.type === "character")
      speaker = b.text
        .toUpperCase()
        .replace(/\s*\(CONT'D\)\s*$/i, "")
        .trim();
    else if (b.type !== "dialogue" && b.type !== "parenthetical") speaker = "";
    used += before;
    let at = 0;
    while (at < lines.length) {
      let room = limit - used;
      if (room <= 0) {
        nextPage();
        room = limit;
      }
      const remaining = lines.length - at;
      const continued = b.type === "dialogue" && !!speaker && remaining > room;
      if (continued && room < 3) {
        nextPage();
        marker(`${speaker} (CONT'D)`, 0);
        used = 1;
        continue;
      }
      let take = Math.min(remaining, room - (continued ? 1 : 0));
      if (remaining > take && remaining - take === 1 && take > 2) take--;
      for (let k = 0; k < take; k++) emit(b, lines[at++], used++);
      if (at < lines.length) {
        if (continued) marker("(MORE)", used++);
        nextPage();
        if (continued) {
          marker(`${speaker} (CONT'D)`, 0);
          used = 1;
        }
      }
    }
  }
  const runtimeMinutes = doc.blocks.some((b) => b.text.trim())
    ? Math.round((page + used / limit) * 10) / 10
    : 0;
  return {
    pages,
    blocks: doc.blocks.map(
      (b) =>
        positions.get(b.id) ?? { id: b.id, lines: 0, startPage: 1, endPage: 1 },
    ),
    runtimeMinutes,
  };
}
