import { applyCase, cycleType, nextOnEnter, promote, wrapParenthetical } from "./elements";
import { newId, type Block, type ElementType } from "./model";

/** Pure editing operations on a block list. Each returns a new list and where the caret should go next. */
export type Focus = { id: string; offset: number };
export type EditResult = { blocks: Block[]; focus: Focus };

const idx = (blocks: Block[], id: string) => blocks.findIndex((b) => b.id === id);
const replace = (blocks: Block[], i: number, b: Block) => blocks.map((x, k) => (k === i ? b : x));

/** Enter: split the block at the caret. Enter on an empty speech element turns it into action instead. */
export function splitBlock(blocks: Block[], id: string, offset: number, makeId: () => string = newId): EditResult | null {
  const i = idx(blocks, id);
  if (i === -1) return null;
  const b = blocks[i];
  if (b.type === "page_break") return null;
  const atEnd = offset >= b.text.length;

  if (b.text.trim() === "" && (b.type === "dialogue" || b.type === "parenthetical" || b.type === "character")) {
    const t: ElementType = "action";
    return { blocks: replace(blocks, i, { ...b, type: t, text: "", dual: undefined }), focus: { id, offset: 0 } };
  }
  const before = b.text.slice(0, offset);
  const after = b.text.slice(offset);
  const newType: ElementType = atEnd ? nextOnEnter(b.type, b.text) : b.type === "scene_heading" ? "action" : b.type === "character" ? "dialogue" : b.type;
  const created: Block = { id: makeId(), type: newType, text: applyCase(newType, after) };
  if (b.dual && newType !== "scene_heading" && newType !== "action") created.dual = b.dual;
  const head: Block = { ...b, text: b.type === "parenthetical" ? wrapParenthetical(before) || before : before };
  const out = [...blocks.slice(0, i), head, created, ...blocks.slice(i + 1)];
  return { blocks: out, focus: { id: created.id, offset: newType === "parenthetical" ? 0 : 0 } };
}

/** Backspace at the start of a block: join it to the previous one. */
export function mergeWithPrevious(blocks: Block[], id: string): EditResult | null {
  const i = idx(blocks, id);
  if (i <= 0) return null;
  const prev = blocks[i - 1];
  const b = blocks[i];
  if (prev.type === "page_break") return { blocks: blocks.filter((_, k) => k !== i - 1), focus: { id, offset: 0 } };
  if (b.type === "page_break") return { blocks: blocks.filter((_, k) => k !== i), focus: { id: prev.id, offset: prev.text.length } };
  const joined = { ...prev, text: prev.text + b.text };
  return { blocks: [...blocks.slice(0, i - 1), joined, ...blocks.slice(i + 1)], focus: { id: prev.id, offset: prev.text.length } };
}

/** Delete at the end of a block: pull the next block's text up into this one. */
export function mergeWithNext(blocks: Block[], id: string): EditResult | null {
  const i = idx(blocks, id);
  if (i === -1 || i >= blocks.length - 1) return null;
  const b = blocks[i];
  const next = blocks[i + 1];
  if (next.type === "page_break") return { blocks: blocks.filter((_, k) => k !== i + 1), focus: { id, offset: b.text.length } };
  return { blocks: [...blocks.slice(0, i), { ...b, text: b.text + next.text }, ...blocks.slice(i + 2)], focus: { id, offset: b.text.length } };
}

/** Change a block's element (Tab, Shift+Tab or the element menu). Text is adjusted for the new element. */
export function setBlockType(blocks: Block[], id: string, type: ElementType): EditResult | null {
  const i = idx(blocks, id);
  if (i === -1) return null;
  const b = blocks[i];
  if (b.type === type) return { blocks, focus: { id, offset: b.text.length } };
  let text = b.text;
  if (type === "parenthetical") text = text.trim() ? wrapParenthetical(text) : "()";
  else if (b.type === "parenthetical") text = text.replace(/^\(/, "").replace(/\)$/, "");
  text = applyCase(type, text);
  const next: Block = { ...b, type, text };
  if (type !== "character" && type !== "dialogue" && type !== "parenthetical") delete next.dual;
  if (type !== "scene_heading") delete next.sceneNumber;
  return { blocks: replace(blocks, i, next), focus: { id, offset: type === "parenthetical" && text === "()" ? 1 : text.length } };
}

export function cycleBlockType(blocks: Block[], id: string, direction: 1 | -1): EditResult | null {
  const b = blocks.find((x) => x.id === id);
  return b ? setBlockType(blocks, id, cycleType(b.type, direction)) : null;
}

/**
 * The text of a block changed because the writer typed. Applies capitalisation and automatic promotion
 * (INT./EXT. -> scene heading, "CUT TO:" -> transition). `caret` is the offset after the edit.
 */
export function applyTyping(blocks: Block[], id: string, rawText: string, caret: number): (EditResult & { changed: boolean }) | null {
  const i = idx(blocks, id);
  if (i === -1) return null;
  const b = blocks[i];
  let type = b.type;
  let text = rawText;
  const promoted = promote(type, text);
  if (promoted) type = promoted;
  text = applyCase(type, text);
  if (type === "parenthetical" && text && !text.startsWith("(")) {
    text = "(" + text;
    caret += 1;
  }
  if (type === b.type && text === b.text) return { blocks, focus: { id, offset: caret }, changed: false };
  const next: Block = { ...b, type, text };
  if (type !== b.type && type === "scene_heading") delete next.dual;
  return { blocks: replace(blocks, i, next), focus: { id, offset: Math.min(caret, text.length) }, changed: true };
}

/** Paste or import: replace one block with several lines, each its own block of the same element. */
export function pasteLines(blocks: Block[], id: string, offset: number, pasted: string, makeId: () => string = newId): EditResult | null {
  const i = idx(blocks, id);
  if (i === -1) return null;
  const b = blocks[i];
  const lines = pasted.replace(/\r\n?/g, "\n").split("\n");
  if (lines.length === 1) {
    const text = b.text.slice(0, offset) + lines[0] + b.text.slice(offset);
    return { blocks: replace(blocks, i, { ...b, text }), focus: { id, offset: offset + lines[0].length } };
  }
  const head = b.text.slice(0, offset) + lines[0];
  const tail = lines[lines.length - 1] + b.text.slice(offset);
  const middle = lines.slice(1, -1).filter((l) => l.trim() !== "");
  const created: Block[] = [...middle.map((t) => ({ id: makeId(), type: "action" as const, text: t })), { id: makeId(), type: b.type, text: tail }];
  return { blocks: [...blocks.slice(0, i), { ...b, text: head }, ...created, ...blocks.slice(i + 1)], focus: { id: created[created.length - 1].id, offset: lines[lines.length - 1].length } };
}

/** Insert a page break after a block. */
export function insertPageBreak(blocks: Block[], id: string, makeId: () => string = newId): EditResult | null {
  const i = idx(blocks, id);
  if (i === -1) return null;
  const pb: Block = { id: makeId(), type: "page_break", text: "" };
  const follow: Block = { id: makeId(), type: "action", text: "" };
  return { blocks: [...blocks.slice(0, i + 1), pb, follow, ...blocks.slice(i + 1)], focus: { id: follow.id, offset: 0 } };
}

/** Linear undo/redo of whole-document snapshots. Text edits coalesce so one undo reverts a burst of typing. */
export class History<T> {
  private past: T[] = [];
  private future: T[] = [];
  constructor(
    private current: T,
    private limit = 200,
  ) {}
  /** Record a new state. `coalesce` replaces the latest entry instead of adding one. */
  push(next: T, coalesce = false) {
    if (!coalesce) {
      this.past.push(this.current);
      if (this.past.length > this.limit) this.past.shift();
    }
    this.current = next;
    this.future = [];
  }
  undo(): T | null {
    const prev = this.past.pop();
    if (prev === undefined) return null;
    this.future.push(this.current);
    this.current = prev;
    return prev;
  }
  redo(): T | null {
    const next = this.future.pop();
    if (next === undefined) return null;
    this.past.push(this.current);
    this.current = next;
    return next;
  }
  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }
}

/** Search and replace across a block list. Returns the new list and how many replacements were made. */
export function findAll(blocks: Block[], query: string, matchCase = false): { blockId: string; index: number }[] {
  if (!query) return [];
  const q = matchCase ? query : query.toLowerCase();
  const out: { blockId: string; index: number }[] = [];
  for (const b of blocks) {
    const t = matchCase ? b.text : b.text.toLowerCase();
    let from = 0;
    for (;;) {
      const at = t.indexOf(q, from);
      if (at === -1) break;
      out.push({ blockId: b.id, index: at });
      from = at + q.length;
    }
  }
  return out;
}

export function replaceAll(blocks: Block[], query: string, replacement: string, matchCase = false): { blocks: Block[]; count: number } {
  if (!query) return { blocks, count: 0 };
  let count = 0;
  const flags = matchCase ? "g" : "gi";
  const re = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), flags);
  const out = blocks.map((b) => {
    const text = b.text.replace(re, () => {
      count++;
      return replacement;
    });
    return text === b.text ? b : { ...b, text: applyCase(b.type, text) };
  });
  return { blocks: out, count };
}
