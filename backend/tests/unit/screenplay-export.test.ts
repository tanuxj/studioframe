import { describe, expect, it } from "vitest";
import { layoutScreenplay, renderPlainText, wrapText } from "@/modules/scripts/screenplay/layout";
import { LINES_PER_PAGE, MEASURE, paginate, wrapLines } from "@/modules/scripts/screenplay/paginate";
import { pdfSafe, renderScreenplayPdf } from "@/modules/scripts/screenplay/pdf";
import type { Block, ScreenplayDoc } from "@/modules/scripts/screenplay/model";

let n = 0;
const block = (type: Block["type"], text: string, extra: Partial<Block> = {}): Block => ({ id: `e${++n}`, type, text, ...extra });
const doc = (blocks: Block[], titlePage: ScreenplayDoc["titlePage"] = {}): ScreenplayDoc => ({ titlePage, blocks });

/** A script long enough for several pages: scenes of action plus an exchange of dialogue. */
function longScript(scenes: number): ScreenplayDoc {
  const blocks: Block[] = [];
  for (let i = 1; i <= scenes; i++) {
    blocks.push(block("scene_heading", `INT. ROOM ${i} - DAY`));
    blocks.push(block("action", "Arjun crosses the room and picks up the phone. ".repeat(4).trim()));
    blocks.push(block("character", "ARJUN"));
    blocks.push(block("dialogue", "I thought you would never come back, and yet here we are in the same place again. ".repeat(2).trim()));
    blocks.push(block("transition", "CUT TO:"));
  }
  return doc(blocks, { title: "Night Drive", author: "Ada" });
}

describe("wrapText", () => {
  it("returns exactly as many lines as wrapLines counts, for any text and width", () => {
    const words = ["a", "to", "screenplay", "extraordinarily-long-unbreakable-word-that-exceeds-the-measure-by-far", "INT.", "x".repeat(70), ""];
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 400; k++) {
      const text = Array.from({ length: Math.floor(rnd() * 25) }, () => words[Math.floor(rnd() * words.length)] + (rnd() < 0.1 ? "\n" : " ")).join("");
      for (const w of [14, 25, 35, 60]) expect(wrapText(text, w).length, JSON.stringify([text, w])).toBe(wrapLines(text, w));
    }
  });
  it("never produces a line longer than the width", () => {
    for (const l of wrapText("supercalifragilisticexpialidocious ".repeat(5), 12)) expect(l.length).toBeLessThanOrEqual(12);
  });
});

describe("dialogue that runs over a page break", () => {
  it("ends the page with (MORE) and starts the next with the speaker and (CONT'D)", () => {
    const blocks: Block[] = [block("scene_heading", "INT. ROOM - DAY"), ...Array.from({ length: 4 }, () => block("action", "The room is quiet and nothing moves for a long while. ".repeat(8).trim())), block("character", "ARJUN"), block("dialogue", "I thought you would never come back to this place again. ".repeat(14).trim())];
    const text = renderPlainText(doc(blocks));
    expect(text).toContain("(MORE)");
    expect(text).toContain("ARJUN (CONT'D)");
    const pages = layoutScreenplay(doc(blocks));
    for (const pg of pages) expect(Math.max(...pg.map((l) => l.row))).toBeLessThan(LINES_PER_PAGE);
    const more = pages.findIndex((pg) => pg.some((l) => l.text === "(MORE)"));
    expect(pages[more + 1][0].text).toBe("ARJUN (CONT'D)");
  });
  it("never adds markers when the speech fits on its page", () => {
    expect(renderPlainText(longScript(2))).not.toContain("(MORE)");
  });
});

describe("layoutScreenplay", () => {
  it("puts every block on the page the editor's pagination says, and fits 55 rows", () => {
    const d = longScript(30);
    const pag = paginate(d);
    const pages = layoutScreenplay(d);
    expect(pages.length).toBe(pag.pages);
    for (const rows of pages) for (const l of rows) expect(l.row).toBeGreaterThanOrEqual(0), expect(l.row).toBeLessThan(LINES_PER_PAGE);
    // The first line of each scene heading is on the page `paginate` assigned to it.
    d.blocks.forEach((b, i) => {
      if (b.type !== "scene_heading") return;
      const page = pages.findIndex((rows) => rows.some((l) => l.text === b.text.toUpperCase()));
      expect(page + 1).toBe(pag.blocks[i].startPage);
    });
  });

  it("uses the element columns: action at the margin, dialogue at 1in, cue at 2.2in, transition flush right", () => {
    const [rows] = layoutScreenplay(doc([block("scene_heading", "int. cafe - night"), block("action", "He waits."), block("character", "Ada"), block("dialogue", "Hello."), block("transition", "cut to:")]));
    const col = (t: string) => rows.find((l) => l.text === t)!.col;
    expect(col("INT. CAFE - NIGHT")).toBe(0);
    expect(col("He waits.")).toBe(0);
    expect(col("ADA")).toBe(22);
    expect(col("Hello.")).toBe(10);
    expect(col("CUT TO:")).toBe(60 - "CUT TO:".length);
    expect(rows.find((l) => l.text === "INT. CAFE - NIGHT")!.bold).toBe(true);
  });

  it("leaves blank rows between elements, none between a cue and its speech, and none at the top of a page", () => {
    const [rows] = layoutScreenplay(doc([block("scene_heading", "INT. A - DAY"), block("action", "Hi."), block("character", "BO"), block("dialogue", "Yo.")]));
    const rowOf = (t: string) => rows.find((l) => l.text === t)!.row;
    expect(rowOf("INT. A - DAY")).toBe(0);
    expect(rowOf("Hi.")).toBe(2);
    expect(rowOf("BO")).toBe(4);
    expect(rowOf("Yo.")).toBe(5);
  });

  it("starts a new page at a page break and splits long dialogue across pages", () => {
    const pages = layoutScreenplay(doc([block("action", "One."), block("page_break", ""), block("action", "Two.")]));
    expect(pages.length).toBe(2);
    expect(pages[1][0].text).toBe("Two.");
    const long = layoutScreenplay(doc([block("action", "Line.\n".repeat(50).trim()), block("character", "ADA"), block("dialogue", "word ".repeat(120).trim())]));
    expect(long.length).toBe(2);
    expect(long[0].some((l) => l.col === 10)).toBe(true);
    expect(long[1].some((l) => l.col === 10)).toBe(true);
  });

  it("puts the right side of dual dialogue beside the left", () => {
    const [rows] = layoutScreenplay(doc([block("character", "ADA", { dual: "left" }), block("dialogue", "Hi.", { dual: "left" }), block("character", "BO", { dual: "right" }), block("dialogue", "Yo.", { dual: "right" })]));
    const a = rows.find((l) => l.text === "ADA")!;
    const b = rows.find((l) => l.text === "BO")!;
    expect(b.row).toBe(a.row);
    expect(b.col).toBeGreaterThan(a.col);
    expect(Math.max(...rows.map((l) => l.col + l.text.length))).toBeLessThanOrEqual(MEASURE.action);
  });
});

describe("plain text export", () => {
  it("is fixed-width text with a title page, page numbers from page 2 and no line over 60 characters of text", () => {
    const text = renderPlainText(longScript(12));
    const pages = text.split("\f");
    expect(pages.length).toBe(paginate(longScript(12)).pages + 1); // title page + script pages
    expect(pages[0]).toContain("NIGHT DRIVE");
    expect(pages[2]).toMatch(/\s2\.\n/);
    for (const line of text.split("\n")) expect(line.length).toBeLessThanOrEqual(60);
    expect(text).toContain("INT. ROOM 1 - DAY");
    expect(text).not.toContain("\r");
  });
});

describe("pdf export", () => {
  it("renders a PDF with one page per laid-out page plus the title page, Courier only", async () => {
    const d = longScript(12);
    const buf = await renderScreenplayPdf(d, "Night Drive");
    expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
    const raw = buf.toString("latin1");
    expect((raw.match(/\/Type \/Page\b/g) ?? []).length).toBe(paginate(d).pages + 1);
    expect(raw).toContain("/Courier");
    expect(raw).toContain("/MediaBox [0 0 612 792]");
    expect(raw).not.toContain("Helvetica");
  });
  it("has no title page when none is set, and survives characters the standard font cannot draw", async () => {
    const d = doc([block("scene_heading", "INT. घर - DAY"), block("action", "He says “hello” — and 😀 leaves.")]);
    const buf = await renderScreenplayPdf(d, "x");
    expect((buf.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length).toBe(1);
    expect(pdfSafe("घर “a” é")).toBe("?? “a” é");
  });
});
