import { describe, expect, it } from "vitest";
import {
  applyTyping, cycleBlockType, findAll, History, insertPageBreak, mergeWithNext, mergeWithPrevious, pasteLines, replaceAll, setBlockType, splitBlock,
} from "@/modules/scripts/screenplay/editing";
import type { Block } from "@/modules/scripts/screenplay/model";

let n = 0;
const mk = () => `n${++n}`;
const b = (id: string, type: Block["type"], text: string, extra: Partial<Block> = {}): Block => ({ id, type, text, ...extra });
const types = (bs: Block[]) => bs.map((x) => x.type);
const texts = (bs: Block[]) => bs.map((x) => x.text);

describe("Enter (splitBlock)", () => {
  it("at the end of a scene heading starts action; of a character starts dialogue; of dialogue starts a character", () => {
    expect(types(splitBlock([b("a", "scene_heading", "INT. A - DAY")], "a", 12, mk)!.blocks)).toEqual(["scene_heading", "action"]);
    expect(types(splitBlock([b("a", "character", "BOB")], "a", 3, mk)!.blocks)).toEqual(["character", "dialogue"]);
    expect(types(splitBlock([b("a", "dialogue", "Hi.")], "a", 3, mk)!.blocks)).toEqual(["dialogue", "character"]);
    expect(types(splitBlock([b("a", "action", "Walks.")], "a", 6, mk)!.blocks)).toEqual(["action", "action"]);
  });

  it("in the middle splits the text and keeps the element (scene heading tail becomes action)", () => {
    const r = splitBlock([b("a", "dialogue", "Hello there")], "a", 5, mk)!;
    expect(texts(r.blocks)).toEqual(["Hello", " there"]);
    expect(types(r.blocks)).toEqual(["dialogue", "dialogue"]);
    expect(r.focus).toEqual({ id: r.blocks[1].id, offset: 0 });
    const h = splitBlock([b("a", "scene_heading", "INT. ROOM - DAY")], "a", 9, mk)!;
    expect(types(h.blocks)).toEqual(["scene_heading", "action"]);
  });

  it("Enter on an empty dialogue/parenthetical/character turns it into action instead of adding a block", () => {
    for (const t of ["dialogue", "parenthetical", "character"] as const) {
      const r = splitBlock([b("a", t, "")], "a", 0, mk)!;
      expect(r.blocks).toHaveLength(1);
      expect(r.blocks[0].type).toBe("action");
    }
  });

  it("ignores unknown ids and page breaks", () => {
    expect(splitBlock([b("a", "action", "x")], "zzz", 0, mk)).toBeNull();
    expect(splitBlock([b("a", "page_break", "")], "a", 0, mk)).toBeNull();
  });
});

describe("Backspace / Delete merging", () => {
  it("joins with the previous block and puts the caret at the join", () => {
    const r = mergeWithPrevious([b("a", "action", "Hello "), b("b", "action", "world")], "b")!;
    expect(texts(r.blocks)).toEqual(["Hello world"]);
    expect(r.focus).toEqual({ id: "a", offset: 6 });
  });
  it("does nothing at the very start; removes an adjacent page break", () => {
    expect(mergeWithPrevious([b("a", "action", "x")], "a")).toBeNull();
    expect(types(mergeWithPrevious([b("a", "action", "x"), b("p", "page_break", ""), b("c", "action", "y")], "c")!.blocks)).toEqual(["action", "action"]);
  });
  it("Delete pulls the next block up", () => {
    const r = mergeWithNext([b("a", "action", "A"), b("b", "action", "B")], "a")!;
    expect(texts(r.blocks)).toEqual(["AB"]);
    expect(mergeWithNext([b("a", "action", "A")], "a")).toBeNull();
  });
});

describe("element changes", () => {
  it("Tab cycles and adjusts the text for the new element", () => {
    let r = cycleBlockType([b("a", "action", "bob")], "a", 1)!;
    expect(r.blocks[0]).toMatchObject({ type: "character", text: "BOB" });
    r = cycleBlockType(r.blocks, "a", 1)!;
    expect(r.blocks[0]).toMatchObject({ type: "parenthetical", text: "(BOB)" });
    r = cycleBlockType(r.blocks, "a", 1)!;
    expect(r.blocks[0]).toMatchObject({ type: "dialogue", text: "BOB" });
  });
  it("an empty block becoming a parenthetical gets brackets with the caret inside", () => {
    const r = setBlockType([b("a", "dialogue", "")], "a", "parenthetical")!;
    expect(r.blocks[0].text).toBe("()");
    expect(r.focus.offset).toBe(1);
  });
  it("dual dialogue marks are dropped when a speech element becomes something else", () => {
    const r = setBlockType([b("a", "dialogue", "x", { dual: "left" })], "a", "action")!;
    expect(r.blocks[0].dual).toBeUndefined();
  });
});

describe("typing rules", () => {
  it("uppercases scene headings and cues as you type", () => {
    const r = applyTyping([b("a", "scene_heading", "")], "a", "int. kitchen", 12)!;
    expect(r.blocks[0].text).toBe("INT. KITCHEN");
    expect(applyTyping([b("a", "character", "")], "a", "bob", 3)!.blocks[0].text).toBe("BOB");
  });
  it("typing INT. in action promotes it to a scene heading and uppercases it", () => {
    const r = applyTyping([b("a", "action", "")], "a", "int. kitchen", 12)!;
    expect(r.blocks[0]).toMatchObject({ type: "scene_heading", text: "INT. KITCHEN" });
    expect(r.changed).toBe(true);
  });
  it("typing CUT TO: promotes to a transition", () => {
    expect(applyTyping([b("a", "action", "")], "a", "CUT TO:", 7)!.blocks[0].type).toBe("transition");
  });
  it("leaves ordinary action text untouched and reports no change", () => {
    const blocks = [b("a", "action", "She runs.")];
    const r = applyTyping(blocks, "a", "She runs.", 9)!;
    expect(r.changed).toBe(false);
    expect(r.blocks).toBe(blocks);
  });
  it("dialogue is never auto-uppercased; parenthetical gets its opening bracket", () => {
    expect(applyTyping([b("a", "dialogue", "")], "a", "Hello", 5)!.blocks[0].text).toBe("Hello");
    const p = applyTyping([b("a", "parenthetical", "")], "a", "beat", 4)!;
    expect(p.blocks[0].text).toBe("(beat");
    expect(p.focus.offset).toBe(5);
  });
});

describe("paste and page breaks", () => {
  it("pasting multiple lines creates blocks; a single line inserts inline", () => {
    const one = pasteLines([b("a", "action", "AB")], "a", 1, "xx", mk)!;
    expect(texts(one.blocks)).toEqual(["AxxB"]);
    const many = pasteLines([b("a", "action", "AB")], "a", 1, "one\n\ntwo\nthree", mk)!;
    expect(texts(many.blocks)).toEqual(["Aone", "two", "threeB"]);
  });
  it("inserts a page break followed by an empty action", () => {
    const r = insertPageBreak([b("a", "action", "x")], "a", mk)!;
    expect(types(r.blocks)).toEqual(["action", "page_break", "action"]);
  });
});

describe("history", () => {
  it("undoes and redoes; new edits clear redo; coalescing merges a burst of typing", () => {
    const h = new History<string>("a");
    h.push("b");
    h.push("bc", true);
    h.push("bcd", true);
    expect(h.undo()).toBe("a"); // one undo reverts the whole burst
    expect(h.redo()).toBe("bcd");
    h.undo();
    h.push("x");
    expect(h.canRedo).toBe(false);
    expect(h.undo()).toBe("a");
    expect(h.undo()).toBeNull();
  });
  it("is bounded", () => {
    const h = new History<number>(0, 3);
    for (let i = 1; i <= 10; i++) h.push(i);
    let undone = 0;
    while (h.undo() !== null) undone++;
    expect(undone).toBe(3);
  });
});

describe("search and replace", () => {
  const blocks = [b("a", "action", "The cat sat. The CAT left."), b("b", "dialogue", "cat?")];
  it("finds all matches, case-insensitively by default", () => {
    expect(findAll(blocks, "cat")).toHaveLength(3);
    expect(findAll(blocks, "cat", true)).toHaveLength(2);
    expect(findAll(blocks, "")).toEqual([]);
  });
  it("replaces all, counts them, treats the query literally and keeps uppercase elements uppercase", () => {
    const r = replaceAll(blocks, "cat", "dog");
    expect(r.count).toBe(3);
    expect(texts(r.blocks)).toEqual(["The dog sat. The dog left.", "dog?"]);
    expect(replaceAll([b("a", "scene_heading", "INT. A. B - DAY")], "a. b", "c").blocks[0].text).toBe("INT. C - DAY");
    expect(replaceAll(blocks, "(", "x").count).toBe(0);
  });
});

describe("scene reordering and adding", () => {
  const doc = [b("pre", "action", "Opening note."), b("h1", "scene_heading", "INT. A - DAY", { sceneNumber: "1" }), b("a1", "action", "One."), b("c1", "character", "ADA"), b("d1", "dialogue", "Hi."), b("h2", "scene_heading", "EXT. B - NIGHT", { sceneNumber: "2" }), b("a2", "action", "Two."), b("h3", "scene_heading", "INT. C - DAY", { sceneNumber: "3" }), b("a3", "action", "Three.")];
  it("moves a whole scene down and up, keeping its blocks and scene number together", async () => {
    const { moveScene } = await import("@/modules/scripts/screenplay/outline");
    const down = moveScene(doc, "h1", 1)!;
    expect(down.map((x) => x.id)).toEqual(["pre", "h2", "a2", "h1", "a1", "c1", "d1", "h3", "a3"]);
    expect(down.find((x) => x.id === "h1")!.sceneNumber).toBe("1");
    const back = moveScene(down, "h1", -1)!;
    expect(back.map((x) => x.id)).toEqual(doc.map((x) => x.id));
    expect(moveScene(doc, "h3", 1)).toBeNull();
    expect(moveScene(doc, "h1", -1)).toBeNull();
    expect(moveScene(doc, "a1", 1)).toBeNull();
    expect(moveScene(doc, "h2", 1)!.map((x) => x.id).slice(-4)).toEqual(["h3", "a3", "h2", "a2"]);
  });
  it("adds an empty scene after a scene or at the end, never touching the other blocks", async () => {
    const { addScene } = await import("@/modules/scripts/screenplay/outline");
    const mid = addScene(doc, "h1", mk);
    expect(mid.blocks.length).toBe(doc.length + 2);
    expect(mid.blocks.findIndex((x) => x.id === mid.focusId)).toBe(5);
    expect(mid.blocks.filter((x) => doc.some((d) => d.id === x.id))).toEqual(doc);
    const end = addScene(doc, null, mk);
    expect(end.blocks.slice(-2).map((x) => x.type)).toEqual(["scene_heading", "action"]);
    expect(addScene([], null, mk).blocks.length).toBe(2);
  });
});

describe("characters in scenes", () => {
  const doc = [b("h1", "scene_heading", "INT. A - DAY"), b("c1", "character", "ADA"), b("p1", "parenthetical", "(quietly)"), b("d1", "dialogue", "Hi."), b("c2", "character", "BO (V.O.)"), b("d2", "dialogue", "Yo."), b("h2", "scene_heading", "EXT. B - NIGHT", { sceneNumber: "7" }), b("a2", "action", "Rain."), b("c3", "character", "Ada"), b("d3", "dialogue", "Again.")];
  it("lists who speaks in a scene, once each, with cue extensions removed", async () => {
    const { sceneCharacters } = await import("@/modules/scripts/screenplay/outline");
    expect(sceneCharacters(doc, "h1")).toEqual(["ADA", "BO"]);
    expect(sceneCharacters(doc, "h2")).toEqual(["ADA"]);
    expect(sceneCharacters(doc, "nope")).toEqual([]);
  });
  it("finds a character's scenes and speech counts, using scene numbers when present", async () => {
    const { characterScenes } = await import("@/modules/scripts/screenplay/outline");
    expect(characterScenes(doc, "ada")).toEqual([{ blockId: "h1", number: "1", heading: "INT. A - DAY", lines: 1 }, { blockId: "h2", number: "7", heading: "EXT. B - NIGHT", lines: 1 }]);
    expect(characterScenes(doc, "ZED")).toEqual([]);
  });
  it("knows who is speaking at a cue, a parenthetical or a line of dialogue, and nobody in action", async () => {
    const { speakerAt } = await import("@/modules/scripts/screenplay/outline");
    expect(speakerAt(doc, "c1")).toBe("ADA");
    expect(speakerAt(doc, "p1")).toBe("ADA");
    expect(speakerAt(doc, "d1")).toBe("ADA");
    expect(speakerAt(doc, "d2")).toBe("BO");
    expect(speakerAt(doc, "a2")).toBeNull();
    expect(speakerAt(doc, "missing")).toBeNull();
  });
  it("adds an empty character cue after a block or at the end", async () => {
    const { addCharacterCue } = await import("@/modules/scripts/screenplay/outline");
    const mid = addCharacterCue(doc, "d1", mk);
    expect(mid.blocks.findIndex((x) => x.id === mid.focusId)).toBe(4);
    expect(mid.blocks.length).toBe(doc.length + 1);
    expect(addCharacterCue(doc, null, mk).blocks.slice(-1).map((x) => x.type)).toEqual(["character"]);
  });
});
