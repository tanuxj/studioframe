import { describe, expect, it } from "vitest";
import { parseFdx, serializeFdx } from "@/modules/scripts/screenplay/fdx";
import {
  parseFountain,
  serializeFountain,
} from "@/modules/scripts/screenplay/fountain";
import {
  validateScreenplay,
  type Block,
  type ScreenplayDoc,
} from "@/modules/scripts/screenplay/model";

const ids = () => {
  let n = 0;
  return () => `b${++n}`;
};
const shape = (blocks: Block[]) =>
  blocks.map((b) => [b.type, b.text, b.sceneNumber ?? null, b.dual ?? null]);

const DOC: ScreenplayDoc = {
  titlePage: { title: "Night Drive", author: "Wanda Writer" },
  blocks: [
    {
      id: "1",
      type: "scene_heading",
      text: "INT. KITCHEN - NIGHT",
      sceneNumber: "1",
    },
    { id: "2", type: "action", text: "Mary pours coffee.\nSteam rises." },
    { id: "3", type: "character", text: "MARY" },
    { id: "4", type: "parenthetical", text: "(quietly)" },
    { id: "5", type: "dialogue", text: "Morning, Tom & Jerry." },
    { id: "6", type: "transition", text: "CUT TO:" },
    { id: "7", type: "page_break", text: "" },
    {
      id: "8",
      type: "scene_heading",
      text: "EXT. YARD - DAY",
      sceneNumber: "2",
    },
    { id: "9", type: "centered", text: "THE END" },
  ],
};

describe("FDX", () => {
  it("round-trips every element type, scene numbers, multi-line text, page breaks and the title", () => {
    const back = parseFdx(serializeFdx(DOC), ids());
    expect(shape(back.blocks)).toEqual(shape(DOC.blocks));
    expect(back.titlePage.title).toBe("NIGHT DRIVE");
    expect(validateScreenplay(back).ok).toBe(true);
  });

  it("round-trips dual dialogue as one wrapped pair", () => {
    const dual: ScreenplayDoc = {
      titlePage: {},
      blocks: [
        { id: "1", type: "scene_heading", text: "INT. BAR - NIGHT" },
        { id: "2", type: "character", text: "ANN", dual: "left" },
        { id: "3", type: "dialogue", text: "Hello." },
        { id: "4", type: "character", text: "BOB", dual: "right" },
        { id: "5", type: "dialogue", text: "Hi." },
        { id: "6", type: "action", text: "They drink." },
      ],
    };
    const xml = serializeFdx(dual);
    expect(xml).toContain("<DualDialogue>");
    expect(shape(parseFdx(xml, ids()).blocks)).toEqual(shape(dual.blocks));
  });

  it("escapes markup in text and drops characters XML cannot hold", () => {
    const xml = serializeFdx({
      titlePage: {},
      blocks: [
        { id: "1", type: "action", text: `a < b & "c" > d \u0001\u000b ok` },
      ],
    });
    expect(xml).not.toContain("a < b");
    expect(xml).toContain("a &lt; b &amp; &quot;c&quot; &gt; d  ok");
    expect(parseFdx(xml, ids()).blocks[0].text).toBe(`a < b & "c" > d  ok`);
  });

  it("reads a file as Final Draft writes it: styled runs, General, entities, an unknown type", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="3">
  <Content>
    <Paragraph Type="Scene Heading"><SceneProperties Length="2/8" Page="1" Title="x"/><Text>int. lab - day</Text></Paragraph>
    <Paragraph Type="General"><Text Style="Bold">Tom </Text><Text Style="Italic">enters &amp; waits.</Text></Paragraph>
    <Paragraph Type="Character"><Text>tom</Text></Paragraph>
    <Paragraph Type="Dialogue"><Text>It&apos;s &#65;live &#x42;.</Text></Paragraph>
    <Paragraph Type="Something New"><Text>Fallback.</Text></Paragraph>
  </Content>
</FinalDraft>`;
    const d = parseFdx(xml, ids());
    expect(shape(d.blocks)).toEqual([
      ["scene_heading", "INT. LAB - DAY", null, null],
      ["general", "Tom enters & waits.", null, null],
      ["character", "TOM", null, null],
      ["dialogue", "It's Alive B.", null, null],
      ["action", "Fallback.", null, null],
    ]);
  });

  it("reads the title page's first line as the title and a 'Written by' author", () => {
    const xml = `<FinalDraft><Content><Paragraph Type="Action"><Text>x</Text></Paragraph></Content><TitlePage><Content>
      <Paragraph Alignment="Center"><Text>MY FILM</Text></Paragraph><Paragraph><Text></Text></Paragraph>
      <Paragraph Alignment="Center"><Text>Written by</Text></Paragraph><Paragraph Alignment="Center"><Text>Ada Lovelace</Text></Paragraph></Content></TitlePage></FinalDraft>`;
    expect(parseFdx(xml, ids()).titlePage).toEqual({
      title: "MY FILM",
      author: "Ada Lovelace",
    });
  });

  it("refuses files that are not Final Draft, and gives an empty file one blank scene", () => {
    expect(() => parseFdx("<html><body>hi</body></html>")).toThrow(
      /Final Draft/,
    );
    expect(() => parseFdx("just text")).toThrow();
    const d = parseFdx("<FinalDraft><Content></Content></FinalDraft>", ids());
    expect(shape(d.blocks)).toEqual([["scene_heading", "", null, null]]);
  });

  it("never expands entities or reads files named by a hostile DOCTYPE", () => {
    const xml = `<?xml version="1.0"?><!DOCTYPE FinalDraft [<!ENTITY xxe SYSTEM "file:///etc/passwd"><!ENTITY big "AAAAAAAAAA">]>
<FinalDraft><Content><Paragraph Type="Action"><Text>&xxe; &big; end</Text></Paragraph></Content></FinalDraft>`;
    const d = parseFdx(xml, ids());
    expect(d.blocks[0].text).toBe("&xxe; &big; end");
  });

  it("copes with hostile scene numbers and very long text through the same validator as a save", () => {
    const xml = `<FinalDraft><Content><Paragraph Type="Scene Heading"><SceneProperties Number="${"9".repeat(40)}"/><Text>INT. A - DAY</Text></Paragraph></Content></FinalDraft>`;
    const d = parseFdx(xml, ids());
    expect(d.blocks[0].sceneNumber?.length).toBe(12);
    expect(validateScreenplay(d).ok).toBe(true);
    const huge = parseFdx(
      `<FinalDraft><Content><Paragraph Type="Action"><Text>${"x".repeat(30000)}</Text></Paragraph></Content></FinalDraft>`,
      ids(),
    );
    expect(validateScreenplay(huge).ok).toBe(false);
  });

  it("agrees with Fountain: the same script exported both ways reads back to the same elements", () => {
    const src =
      "INT. KITCHEN - NIGHT\n\nMary pours coffee.\n\nMARY\n(quietly)\nMorning.\n\nCUT TO:\n\nEXT. YARD - DAY\n\nA dog barks.\n";
    const viaFountain = parseFountain(
      serializeFountain(parseFountain(src, ids())),
      ids(),
    );
    const viaFdx = parseFdx(serializeFdx(parseFountain(src, ids())), ids());
    expect(shape(viaFdx.blocks)).toEqual(shape(viaFountain.blocks));
  });
});
