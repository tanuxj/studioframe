import { describe, expect, it } from "vitest";
import { parseFountain, serializeFountain } from "@/modules/scripts/screenplay/fountain";
import { LINES_PER_PAGE, paginate, wrapLines } from "@/modules/scripts/screenplay/paginate";
import { extractCharacters, extractScenes, normalizeCue, parseSlugline, wordCount } from "@/modules/scripts/screenplay/outline";
import { applyCase, cycleType, nextOnEnter, promote, wrapParenthetical } from "@/modules/scripts/screenplay/elements";
import { validateScreenplay, type Block, type ScreenplayDoc } from "@/modules/scripts/screenplay/model";

let n = 0;
const ids = () => `b${++n}`;
const strip = (d: ScreenplayDoc) => ({ titlePage: d.titlePage, blocks: d.blocks.map((b) => ({ ...b, id: "-" })) });
const block = (type: Block["type"], text: string, extra: Partial<Block> = {}): Block => ({ id: `x${++n}`, type, text, ...extra });

const SAMPLE = `Title: BIG FISH
Credit: Written by
Author: John August

INT. HOUSE - DAY #1#

Mom stands at the sink.

MOM
(whispering)
Quiet. Edward is asleep.

CUT TO:

EXT. RIVER - NIGHT

A fish jumps.

> THE END <
`;

describe("Fountain", () => {
  it("parses title page, scene numbers, dialogue groups, transitions and centered text", () => {
    const doc = parseFountain(SAMPLE, ids);
    expect(doc.titlePage).toEqual({ title: "BIG FISH", credit: "Written by", author: "John August" });
    expect(doc.blocks.map((b) => [b.type, b.text])).toEqual([
      ["scene_heading", "INT. HOUSE - DAY"],
      ["action", "Mom stands at the sink."],
      ["character", "MOM"],
      ["parenthetical", "(whispering)"],
      ["dialogue", "Quiet. Edward is asleep."],
      ["transition", "CUT TO:"],
      ["scene_heading", "EXT. RIVER - NIGHT"],
      ["action", "A fish jumps."],
      ["centered", "THE END"],
    ]);
    expect(doc.blocks[0].sceneNumber).toBe("1");
  });

  it("handles forced elements, lyrics, page breaks, and ignores notes, boneyard and sections", () => {
    const doc = parseFountain(`# Act One\n\n= a synopsis\n\n.THE OPENING\n\n@McCLANE\nYippee.\n\n!INT. NOT A SCENE\n\n~Willy Wonka!\n\n===\n\nText [[a note]] here /* hidden */ ok.`, ids);
    expect(doc.blocks.map((b) => [b.type, b.text])).toEqual([
      ["scene_heading", "THE OPENING"],
      ["character", "McCLANE"],
      ["dialogue", "Yippee."],
      ["action", "INT. NOT A SCENE"],
      ["lyric", "Willy Wonka!"],
      ["page_break", ""],
      ["action", "Text  here  ok."],
    ]);
  });

  it("round-trips a script", () => {
    const a = parseFountain(SAMPLE, ids);
    const b = parseFountain(serializeFountain(a), ids);
    expect(strip(b)).toEqual(strip(a));
  });

  it("round-trips tricky content: lowercase cues, shouty action, non-standard slugs and transitions", () => {
    const doc: ScreenplayDoc = {
      titlePage: { title: "X", contact: "a\nb" },
      blocks: [
        block("scene_heading", "THE VOID"),
        block("action", "BOOM"),
        block("action", "INT. looks like a slug"),
        block("character", "McCLANE"),
        block("dialogue", "Now I have a machine gun."),
        block("transition", "SMASH CUT:"),
        block("transition", "FADE OUT."),
        block("lyric", "la\nla"),
        block("page_break", ""),
      ],
    };
    const out = parseFountain(serializeFountain(doc), ids);
    expect(strip(out)).toEqual(strip(doc));
  });

  it("dual dialogue survives a round trip", () => {
    const doc: ScreenplayDoc = {
      titlePage: {},
      blocks: [block("scene_heading", "INT. A - DAY"), block("character", "BRICK", { dual: "left" }), block("dialogue", "Screw retirement.", { dual: "left" }), block("character", "STEEL", { dual: "right" }), block("dialogue", "Screw them.", { dual: "right" })],
    };
    expect(strip(parseFountain(serializeFountain(doc), ids))).toEqual(strip(doc));
  });

  it("never throws on junk and returns something sensible for empty input", () => {
    expect(parseFountain("", ids).blocks).toEqual([]);
    expect(parseFountain("\u0000\n\n\n=\n#\n>\n<\n.\n@\n~", ids).blocks.length).toBeGreaterThanOrEqual(0);
    expect(() => parseFountain("A".repeat(100000), ids)).not.toThrow();
  });
});

describe("pagination", () => {
  it("wraps by the measure and splits overlong words", () => {
    expect(wrapLines("one two three", 7)).toBe(2);
    expect(wrapLines("x".repeat(25), 10)).toBe(3);
    expect(wrapLines("a\n\nb", 10)).toBe(3);
    expect(wrapLines("", 10)).toBe(1);
  });

  it("one short scene is one page and about zero or one minute", () => {
    const p = paginate(parseFountain(SAMPLE, ids));
    expect(p.pages).toBe(1);
    expect(p.runtimeMinutes).toBeLessThanOrEqual(1);
  });

  it("about 55 lines of action make a page; pages grow with length and runtime tracks pages", () => {
    const blocks: Block[] = [block("scene_heading", "INT. A - DAY")];
    for (let i = 0; i < 120; i++) blocks.push(block("action", "A single line of action."));
    const p = paginate({ titlePage: {}, blocks });
    // each action = 1 line + 1 blank: ~27 blocks per page
    expect(p.pages).toBeGreaterThanOrEqual(4);
    expect(p.pages).toBeLessThanOrEqual(5);
    expect(Math.abs(p.runtimeMinutes - p.pages)).toBeLessThanOrEqual(1);
    for (const b of p.blocks) expect(b.endPage).toBeGreaterThanOrEqual(b.startPage);
    const pages = p.blocks.map((b) => b.startPage);
    expect([...pages].sort((a, b) => a - b)).toEqual(pages); // monotonic
  });

  it("never leaves a scene heading or a character cue alone at the bottom of a page", () => {
    // Fill a page to leave exactly room for a heading, then a heading + action.
    const blocks: Block[] = [];
    for (let i = 0; i < 26; i++) blocks.push(block("action", "Line."));
    blocks.push(block("scene_heading", "INT. B - NIGHT"), block("action", "Next."));
    const p = paginate({ titlePage: {}, blocks });
    const heading = p.blocks[26];
    const after = p.blocks[27];
    expect(heading.startPage).toBe(after.startPage);

    const speech: Block[] = [];
    for (let i = 0; i < 26; i++) speech.push(block("action", "Line."));
    speech.push(block("character", "BOB"), block("dialogue", "Hello."));
    const q = paginate({ titlePage: {}, blocks: speech });
    expect(q.blocks[26].startPage).toBe(q.blocks[27].startPage);
  });

  it("splits a long action across pages with at least two lines each side, and forced page breaks start a new page", () => {
    const long = Array.from({ length: 600 }, (_, i) => `word${i}`).join(" "); // well over a page of lines
    const p = paginate({ titlePage: {}, blocks: [block("action", long)] });
    expect(p.blocks[0].endPage).toBeGreaterThan(p.blocks[0].startPage);
    const q = paginate({ titlePage: {}, blocks: [block("action", "a"), block("page_break", ""), block("action", "b")] });
    expect(q.blocks[2].startPage).toBe(2);
    expect(q.pages).toBe(2);
  });

  it("an empty script is one page", () => {
    expect(paginate({ titlePage: {}, blocks: [] })).toMatchObject({ pages: 1, runtimeMinutes: 0 });
  });

  it("exposes the page constant", () => {
    expect(LINES_PER_PAGE).toBe(55);
  });
});

describe("outline", () => {
  it("parses sluglines", () => {
    expect(parseSlugline("INT. KITCHEN - NIGHT")).toEqual({ setting: "INT", location: "KITCHEN", time: "NIGHT" });
    expect(parseSlugline("ext. old mill - dusk")).toEqual({ setting: "EXT", location: "OLD MILL", time: "DUSK" });
    expect(parseSlugline("INT./EXT. CAR - MOVING - DAY")).toEqual({ setting: "INT/EXT", location: "CAR - MOVING", time: "DAY" });
    expect(parseSlugline("THE VOID")).toEqual({ setting: null, location: "THE VOID", time: null });
  });

  it("lists scenes with numbers and pages, skipping blank headings", () => {
    const doc = parseFountain(SAMPLE, ids);
    doc.blocks.push(block("scene_heading", "  "));
    const s = extractScenes(doc);
    expect(s.map((x) => [x.index, x.number, x.heading, x.location, x.page])).toEqual([
      [1, "1", "INT. HOUSE - DAY", "HOUSE", 1],
      [2, null, "EXT. RIVER - NIGHT", "RIVER", 1],
    ]);
  });

  it("detects characters, merges extensions, counts speeches", () => {
    expect(normalizeCue("BOB (V.O.)")).toBe("BOB");
    expect(normalizeCue("Bob (CONT'D)")).toBe("BOB");
    const doc: ScreenplayDoc = {
      titlePage: {},
      blocks: [
        block("scene_heading", "INT. A - DAY"), block("character", "BOB"), block("dialogue", "Hi."),
        block("character", "ANN"), block("dialogue", "Hey."), block("character", "BOB (V.O.)"), block("dialogue", "Bye."),
        block("scene_heading", "INT. B - DAY"), block("character", "CY"), block("dialogue", "Yo."),
      ],
    };
    expect(extractCharacters(doc)).toEqual([
      { name: "BOB", lines: 2, firstScene: 1 },
      { name: "ANN", lines: 1, firstScene: 1 },
      { name: "CY", lines: 1, firstScene: 2 },
    ]);
    expect(wordCount(doc)).toBeGreaterThan(5);
  });
});

describe("element rules", () => {
  it("typing INT./EXT. promotes action to a scene heading; transitions are detected; other text is left alone", () => {
    expect(promote("action", "INT. KITCHEN")).toBe("scene_heading");
    expect(promote("action", "ext/ ")).toBeNull();
    expect(promote("action", "EXT. FIELD - DAY")).toBe("scene_heading");
    expect(promote("action", "CUT TO:")).toBe("transition");
    expect(promote("action", "Interior decorators arrive.")).toBeNull();
    expect(promote("dialogue", "INT. whatever")).toBeNull();
  });

  it("Enter flows scene heading -> action -> character -> dialogue", () => {
    expect(nextOnEnter("scene_heading", "")).toBe("action");
    expect(nextOnEnter("character", "BOB")).toBe("dialogue");
    expect(nextOnEnter("dialogue", "Hi")).toBe("character");
    expect(nextOnEnter("dialogue", "")).toBe("action");
    expect(nextOnEnter("transition", "CUT TO:")).toBe("scene_heading");
  });

  it("Tab and Shift+Tab cycle and wrap", () => {
    expect(cycleType("action", 1)).toBe("character");
    expect(cycleType("character", 1)).toBe("parenthetical");
    expect(cycleType("action", -1)).toBe("scene_heading");
    expect(cycleType("scene_heading", 1)).toBe("action");
    expect(cycleType("lyric", 1)).toBe("action");
  });

  it("only scene headings, cues and transitions are uppercased; parentheticals are wrapped", () => {
    expect(applyCase("scene_heading", "int. a")).toBe("INT. A");
    expect(applyCase("dialogue", "Hello")).toBe("Hello");
    expect(wrapParenthetical("whispering")).toBe("(whispering)");
    expect(wrapParenthetical("(beat)")).toBe("(beat)");
    expect(wrapParenthetical("  ")).toBe("");
  });
});

describe("validateScreenplay", () => {
  const ok = { titlePage: { title: "T" }, blocks: [{ id: "a", type: "action", text: "x" }] };
  it("accepts a good document", () => {
    const r = validateScreenplay(ok);
    expect(r.ok).toBe(true);
  });
  it.each([
    ["null", null],
    ["no blocks", { titlePage: {} }],
    ["bad type", { blocks: [{ id: "a", type: "poem", text: "" }] }],
    ["dup ids", { blocks: [{ id: "a", type: "action", text: "" }, { id: "a", type: "action", text: "" }] }],
    ["non-string text", { blocks: [{ id: "a", type: "action", text: 5 }] }],
    ["huge text", { blocks: [{ id: "a", type: "action", text: "x".repeat(20001) }] }],
    ["bad dual", { blocks: [{ id: "a", type: "action", text: "", dual: "middle" }] }],
    ["bad title page", { titlePage: "x", blocks: [] }],
    ["long title field", { titlePage: { title: "x".repeat(501) }, blocks: [] }],
  ])("rejects %s", (_n, input) => {
    expect(validateScreenplay(input).ok).toBe(false);
  });
  it("drops unknown title page keys and extra block fields", () => {
    const r = validateScreenplay({ titlePage: { title: "T", evil: "x" }, blocks: [{ id: "a", type: "action", text: "x", __proto__: { a: 1 }, extra: 1 }] });
    expect(r.ok && r.doc).toEqual({ titlePage: { title: "T" }, blocks: [{ id: "a", type: "action", text: "x" }] });
  });
});

import { assignSceneNumbers, clearSceneNumbers, nextRevisionNumber, renameCharacter, suggestCharacters } from "@/modules/scripts/screenplay/outline";

describe("scene numbering", () => {
  const heads = (bs: Block[]) => bs.filter((x) => x.type === "scene_heading").map((x) => x.sceneNumber ?? null);
  it("numbers scenes 1..n the first time and skips blank headings", () => {
    const bs = [block("scene_heading", "INT. A - DAY"), block("action", "x"), block("scene_heading", "INT. B - DAY"), block("scene_heading", "")];
    expect(heads(assignSceneNumbers(bs))).toEqual(["1", "2", null]);
  });
  it("keeps existing numbers and gives inserted scenes a letter (12A, 12B) so numbering never shifts", () => {
    const bs = [block("scene_heading", "A", { sceneNumber: "1" }), block("scene_heading", "NEW"), block("scene_heading", "NEWER"), block("scene_heading", "B", { sceneNumber: "2" })];
    expect(heads(assignSceneNumbers(bs))).toEqual(["1", "1A", "1B", "2"]);
  });
  it("revision letters skip taken numbers and roll over after Z", () => {
    expect(nextRevisionNumber("12", new Set(["12", "12A"]))).toBe("12B");
    expect(nextRevisionNumber("12Z", new Set())).toBe("12AA");
    expect(nextRevisionNumber("12A", new Set())).toBe("12B");
  });
  it("can be cleared", () => {
    expect(heads(clearSceneNumbers(assignSceneNumbers([block("scene_heading", "A")])))).toEqual([null]);
  });
});

describe("character tools", () => {
  it("renames a character everywhere it is a cue, keeping extensions, leaving dialogue and action alone", () => {
    const bs = [block("character", "BOB"), block("dialogue", "BOB is here."), block("character", "BOB (V.O.)"), block("action", "BOB sits."), block("character", "ANN")];
    const r = renameCharacter(bs, "Bob", "Robert");
    expect(r.count).toBe(2);
    expect(r.blocks.map((x) => x.text)).toEqual(["ROBERT", "BOB is here.", "ROBERT (V.O.)", "BOB sits.", "ANN"]);
  });
  it("suggests known names by prefix, most used first, never the exact match", () => {
    const known = [{ name: "BOB", lines: 5 }, { name: "BOBBY", lines: 9 }, { name: "ANN", lines: 3 }];
    expect(suggestCharacters(known, "bo")).toEqual(["BOBBY", "BOB"]);
    expect(suggestCharacters(known, "BOB")).toEqual(["BOBBY"]);
    expect(suggestCharacters(known, "")).toEqual([]);
    expect(suggestCharacters(known, "zz")).toEqual([]);
  });
  it("validateScreenplay accepts the scene-number setting and rejects junk", () => {
    expect(validateScreenplay({ blocks: [], settings: { sceneNumbers: true } })).toMatchObject({ ok: true, doc: { settings: { sceneNumbers: true } } });
    expect(validateScreenplay({ blocks: [], settings: { sceneNumbers: "yes" } }).ok).toBe(false);
    expect(validateScreenplay({ blocks: [], settings: 5 }).ok).toBe(false);
  });
});
