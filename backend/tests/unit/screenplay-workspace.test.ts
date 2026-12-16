import { describe, expect, it } from "vitest";
import {
  validateScreenplay,
  type Block,
  type ScreenplayDoc,
} from "@/modules/scripts/screenplay/model";
import {
  characterAppearances,
  sceneCast,
  deleteScene,
  duplicateScene,
  mergeSceneWithPrevious,
  moveSceneBefore,
  moveSceneToSection,
  renameCharacterWorkspace,
  setDualDialogue,
  splitSceneAt,
  suggestElements,
} from "@/modules/scripts/screenplay/workspace";
import { layoutDocument } from "@/modules/scripts/screenplay/page-layout";
import { pageGeometry } from "@/modules/scripts/screenplay/geometry";
import { paginate } from "@/modules/scripts/screenplay/paginate";
import { renderPlainText } from "@/modules/scripts/screenplay/layout";
import { renderScreenplayPdf } from "@/modules/scripts/screenplay/pdf";
import { serializeFountain } from "@/modules/scripts/screenplay/fountain";
import { wrapSource } from "@/modules/scripts/screenplay/wrapping";

const b = (id: string, type: Block["type"], text: string): Block => ({
  id,
  type,
  text,
});
const make = (): ScreenplayDoc => ({
  titlePage: {},
  blocks: [
    b("s1", "scene_heading", "INT. CAFE - DAY"),
    b("a1", "action", "Mara waits."),
    b("c1", "character", "MARA"),
    b("d1", "dialogue", "You came back."),
    b("s2", "scene_heading", "EXT. PIER - NIGHT"),
    b("a2", "action", "An empty pier."),
    b("s3", "scene_heading", "INT. TRAIN - DAY"),
    b("a3", "action", "A train leaves."),
  ],
});

describe("connected screenplay authoring", () => {
  it("moves whole scenes, keeping their source block IDs and preamble", () => {
    const blocks = [b("pre", "general", "Prologue"), ...make().blocks];
    const next = moveSceneBefore(blocks, "s3", "s1");
    expect(next.map((b) => b.id)).toEqual([
      "pre",
      "s3",
      "a3",
      "s1",
      "a1",
      "c1",
      "d1",
      "s2",
      "a2",
    ]);
    expect(new Set(next.map((b) => b.id))).toEqual(
      new Set(blocks.map((b) => b.id)),
    );
    expect(moveSceneBefore(blocks, "s1", "missing")).toBe(blocks);
  });
  it("duplicates content using new IDs, without duplicating locked scene numbers", () => {
    const doc = make();
    doc.blocks[0].sceneNumber = "12";
    let id = 0;
    const result = duplicateScene(doc.blocks, "s1", () => `copy-${++id}`)!;
    expect(result.sceneId).toBe("copy-1");
    expect(result.blocks.slice(4, 8).map((b) => b.text)).toEqual(
      doc.blocks.slice(0, 4).map((b) => b.text),
    );
    expect(result.blocks[4].sceneNumber).toBeUndefined();
    expect(new Set(result.blocks.map((b) => b.id)).size).toBe(
      result.blocks.length,
    );
    expect(result.blocks.slice(0, 4)).toEqual(doc.blocks.slice(0, 4));
  });
  it("deletes a complete scene and keeps a last-scene deletion editable", () => {
    expect(deleteScene(make().blocks, "s1").map((b) => b.id)).toEqual([
      "s2",
      "a2",
      "s3",
      "a3",
    ]);
    expect(deleteScene(make().blocks.slice(0, 4), "s1", () => "blank")).toEqual(
      [b("blank", "scene_heading", "")],
    );
  });
  it("merges and splits without changing the IDs of surviving paragraphs", () => {
    const merged = mergeSceneWithPrevious(make().blocks, "s2")!;
    expect(merged.some((b) => b.id === "s2")).toBe(false);
    expect(merged.some((b) => b.id === "a2")).toBe(true);
    expect(mergeSceneWithPrevious(make().blocks, "s1")).toBeNull();
    const split = splitSceneAt(merged, "a2", () => "new-scene")!;
    expect(split.blocks[4].id).toBe("new-scene");
    expect(split.blocks[5].id).toBe("a2");
  });
  it("moves an outline card into a sequence and updates the actual screenplay order", () => {
    const doc = make();
    doc.workspace = {
      acts: [
        {
          id: "act1",
          title: "Setup",
          sequences: [{ id: "seq1", title: "Arrival" }],
        },
        { id: "act2", title: "Resolution", sequences: [] },
      ],
      scenes: {
        s1: { actId: "act1", sequenceId: "seq1" },
        s2: { actId: "act2" },
        s3: { actId: "act2" },
      },
    };
    const next = moveSceneToSection(doc, "s3", "act1", "seq1", "s1");
    expect(
      next.blocks.filter((b) => b.type === "scene_heading").map((b) => b.id),
    ).toEqual(["s3", "s1", "s2"]);
    expect(next.workspace?.scenes?.s3).toMatchObject({
      actId: "act1",
      sequenceId: "seq1",
    });
    expect(moveSceneToSection(doc, "s3", "missing")).toBe(doc);
  });
  it("dual dialogue toggles two complete speech groups and preserves every spoken word", () => {
    const blocks = [
      b("ca", "character", "MARA"),
      b("da", "dialogue", "Come back."),
      b("cb", "character", "ELI"),
      b("pb", "parenthetical", "(quietly)"),
      b("db", "dialogue", "I never left."),
    ];
    const dual = setDualDialogue(blocks, "db")!;
    expect(dual.blocks.map((b) => b.dual)).toEqual([
      "left",
      "left",
      "right",
      "right",
      "right",
    ]);
    expect(setDualDialogue(dual.blocks, "db")?.blocks).toEqual(blocks);
    const rows = layoutDocument({ titlePage: {}, blocks: dual.blocks })
      .pages[0];
    expect(rows.find((l) => l.text === "MARA")?.row).toBe(
      rows.find((l) => l.text === "ELI")?.row,
    );
  });
  it("offers existing locations, cue profiles, times and transitions without changing content", () => {
    const doc = make();
    doc.workspace = { characters: { ELI: { motivation: "To stay" } } };
    doc.blocks.push(b("typing", "scene_heading", "INT. CA"));
    expect(suggestElements(doc, "typing")).toContain("INT. CAFE - ");
    doc.blocks[doc.blocks.length - 1] = b(
      "typing",
      "scene_heading",
      "EXT. PIER - NI",
    );
    expect(suggestElements(doc, "typing")).toContain("EXT. PIER - NIGHT");
    doc.blocks.push(
      b("cue", "character", "E"),
      b("transition", "transition", "MAT"),
    );
    expect(suggestElements(doc, "cue")).toContain("ELI");
    expect(suggestElements(doc, "transition")).toContain("MATCH CUT TO:");
  });
  it("renames profiles and relationship endpoints together", () => {
    expect(
      renameCharacterWorkspace(
        {
          characters: { MARA: { arc: "Learns to stay" } },
          relationships: [
            { id: "r", from: "MARA", to: "ELI", label: "Siblings" },
          ],
        },
        "MARA",
        "MAYA",
      ),
    ).toMatchObject({
      characters: { MAYA: { arc: "Learns to stay" } },
      relationships: [{ from: "MAYA", to: "ELI" }],
    });
  });
  it("counts named action appearances even before a character has a speaking cue", () => {
    const doc = make();
    doc.blocks[1].text = "Mara and Eli watch the door.";
    doc.workspace = { characters: { ELI: { role: "Supporting" } } };
    expect(sceneCast(doc, "s1")).toContain("ELI");
    expect(characterAppearances(doc, "ELI")[0]).toMatchObject({
      blockId: "s1",
      lines: 0,
      number: "1",
    });
    doc.blocks[1].text = "An elixir sits on the counter.";
    expect(sceneCast(doc, "s1")).not.toContain("ELI");
  });
});

describe("durable authoring metadata", () => {
  it("keeps outline, profiles and draft settings through the server validator", () => {
    const doc = make();
    doc.settings = {
      paperSize: "a4",
      sceneNumbers: true,
      draft: { status: "shooting", label: "Blue revisions", color: "blue" },
    };
    doc.workspace = {
      acts: [{ id: "act", title: "Setup", sequences: [] }],
      scenes: {
        s1: {
          notes: "Never exported",
          beat: "Invitation",
          color: "sage",
          durationSeconds: 90,
        },
      },
      characters: { MARA: { ageRange: "30s", motivation: "To belong" } },
      relationships: [{ id: "r", from: "MARA", to: "ELI", label: "Friends" }],
    };
    expect(validateScreenplay(JSON.parse(JSON.stringify(doc)))).toEqual({
      ok: true,
      doc,
    });
    expect(serializeFountain(doc)).not.toContain("Never exported");
    expect(renderPlainText(doc)).not.toContain("Invitation");
  });
  it("rejects malformed metadata, duplicate structure IDs and prototype keys", () => {
    const doc = make();
    expect(
      validateScreenplay({ ...doc, settings: { paperSize: "poster" } }).ok,
    ).toBe(false);
    expect(
      validateScreenplay({
        ...doc,
        workspace: {
          acts: [
            {
              id: "a",
              title: "One",
              sequences: [{ id: "a", title: "Duplicate" }],
            },
          ],
        },
      }).ok,
    ).toBe(false);
    expect(
      validateScreenplay({
        ...doc,
        workspace: { scenes: JSON.parse('{"__proto__":{"notes":"unsafe"}}') },
      }).ok,
    ).toBe(false);
    expect(
      validateScreenplay({
        ...doc,
        workspace: { scenes: { s1: { durationSeconds: Infinity } } },
      }).ok,
    ).toBe(false);
  });
});

describe("shared production pages", () => {
  it("repeats continuing dual-dialogue cues and reserves markers inside the page", () => {
    const blocks: Block[] = [
      { ...b("left-cue", "character", "MARA"), dual: "left" },
      {
        ...b(
          "left-speech",
          "dialogue",
          "We remember the sound of the sea. ".repeat(100),
        ),
        dual: "left",
      },
      { ...b("right-cue", "character", "ELI"), dual: "right" },
      {
        ...b(
          "right-speech",
          "dialogue",
          "We remember the light over the harbor. ".repeat(120),
        ),
        dual: "right",
      },
      b("after-dual", "action", "Silence returns."),
    ];
    const doc = { titlePage: {}, blocks };
    const layout = layoutDocument(doc);
    expect(layout.pages.length).toBeGreaterThan(1);
    expect(layout.pages.flat().some((l) => l.text === "MARA (CONT'D)")).toBe(
      true,
    );
    expect(layout.pages.flat().some((l) => l.text === "ELI (CONT'D)")).toBe(
      true,
    );
    for (const page of layout.pages)
      for (const line of page)
        expect(line.row).toBeLessThan(pageGeometry(doc).lines);
    for (const block of blocks.filter((b) => b.type === "dialogue")) {
      expect(
        layout.pages
          .flat()
          .filter((l) => l.blockId === block.id)
          .map((l) => block.text.slice(l.start, l.end))
          .join(""),
      ).toBe(block.text);
    }
  });
  it("uses the same A4 page count and geometry for pagination and PDF", async () => {
    const doc = make();
    doc.settings = { paperSize: "a4" };
    doc.blocks.push(
      b(
        "long",
        "action",
        "An ordinary day becomes something else. ".repeat(550),
      ),
    );
    const layout = layoutDocument(doc);
    expect(layout.pages.length).toBe(paginate(doc).pages);
    for (const page of layout.pages)
      for (const line of page)
        expect(line.row).toBeLessThan(pageGeometry(doc).lines);
    const pdf = await renderScreenplayPdf(doc, "A4 draft");
    const raw = pdf.toString("latin1");
    expect(raw).toContain("595.28 841.89");
    expect((raw.match(/\/Type \/Page\b/g) ?? []).length).toBe(
      layout.pages.length,
    );
  });
  it("keeps continuation source ranges lossless across pages", () => {
    const text = "  One  long paragraph, with spaces.\nAnd another. ".repeat(
      250,
    );
    const block = b("long", "action", text),
      layout = layoutDocument({ titlePage: {}, blocks: [block] });
    const lines = layout.pages.flat().filter((l) => l.blockId === "long");
    const reconstructed = lines.map((l) => text.slice(l.start, l.end)).join("");
    expect(reconstructed).toBe(text);
    expect(layout.pages.length).toBeGreaterThan(1);
    const spans = wrapSource(text, 60);
    expect(spans[0].start).toBe(0);
    expect(spans.at(-1)?.end).toBe(text.length);
  });
  it("a taller right-hand dual column reserves its full height before the next action", () => {
    const blocks: Block[] = [
      { ...b("a", "character", "MARA"), dual: "left" },
      { ...b("b", "dialogue", "Hi."), dual: "left" },
      { ...b("c", "character", "ELI"), dual: "right" },
      {
        ...b(
          "d",
          "dialogue",
          "This takes more than a moment to explain. ".repeat(10),
        ),
        dual: "right",
      },
      b("after", "action", "They leave."),
    ];
    const lines = layoutDocument({ titlePage: {}, blocks }).pages[0];
    expect(lines.find((l) => l.blockId === "after")!.row).toBeGreaterThan(
      Math.max(...lines.filter((l) => l.blockId === "d").map((l) => l.row)),
    );
  });
});
