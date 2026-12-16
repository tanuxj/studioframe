import { describe, expect, it } from "vitest";
import type { ScreenplayDoc } from "@/modules/scripts/screenplay/model";
import { validateScreenplay } from "@/modules/scripts/screenplay/model";
import {
  characterDirectory,
  characterId,
  characterSceneAppearances,
  createCharacter,
  duplicateStudioCharacter,
  removeStudioCharacter,
  renameStudioCharacter,
  updateCharacter,
} from "@/modules/scripts/screenplay/characters";
const make = (): ScreenplayDoc => ({
  titlePage: {},
  blocks: [
    { id: "s1", type: "scene_heading", text: "INT. CAFE - DAY" },
    { id: "a1", type: "action", text: "Mara watches the door. Sally waits." },
    { id: "c1", type: "character", text: "MARA (V.O.)" },
    { id: "d1", type: "dialogue", text: "I remember." },
    { id: "s2", type: "scene_heading", text: "EXT. HARBOR - NIGHT" },
    { id: "a2", type: "action", text: "Mara is mentioned in a letter." },
  ],
  workspace: {
    characters: {
      MARA: {
        description: "A lighthouse keeper",
        motivation: "To return",
        background: "The old coast",
      },
      AL: { role: "Supporting" },
    },
    relationships: [{ id: "r1", from: "MARA", to: "AL", label: "Family" }],
  },
});
describe("Character Studio data integrity", () => {
  it("opens legacy profiles unchanged and gives them stable identities", () => {
    const doc = make(),
      before = JSON.stringify(doc),
      id = characterId(doc, "MARA");
    expect(
      characterDirectory(doc).find((c) => c.name === "MARA")?.profile
        .background,
    ).toBe("The old coast");
    expect(JSON.stringify(doc)).toBe(before);
    const updated = updateCharacter(doc, "MARA", { need: "To forgive" });
    expect(updated.workspace?.characters?.MARA).toMatchObject({
      id,
      background: "The old coast",
      need: "To forgive",
    });
    expect(characterId(updated, "MARA")).toBe(id);
  });
  it("creates from a name, normalizes duplicates, and duplicates into an independent profile", () => {
    const doc = createCharacter(make(), "  eli  ")!;
    expect(doc.workspace?.characters?.ELI?.id).toBeTruthy();
    expect(createCharacter(doc, "Eli")).toBeNull();
    const source = updateCharacter(doc, "MARA", {
      id: "mara-id",
      appearances: { s2: "mentioned" },
      sharedNoteKey: "MARA",
    });
    const copy = duplicateStudioCharacter(source, "MARA")!;
    expect(copy.name).toBe("MARA COPY");
    expect(copy.doc.workspace?.characters?.[copy.name]).toMatchObject({
      description: "A lighthouse keeper",
    });
    expect(copy.doc.workspace?.characters?.[copy.name].id).not.toBe("mara-id");
    expect(
      copy.doc.workspace?.characters?.[copy.name].appearances,
    ).toBeUndefined();
    expect(copy.doc.blocks).toBe(source.blocks);
  });
  it("renames references together while retaining the character ID and original shared-note association", () => {
    const doc = make(),
      id = characterId(doc, "MARA"),
      next = renameStudioCharacter(doc, "MARA", "Mary")!;
    expect(characterId(next, "MARY")).toBe(id);
    expect(next.workspace?.relationships?.[0]).toMatchObject({
      from: "MARY",
      to: "AL",
      id: "r1",
    });
    expect(next.blocks[2].text).toBe("MARY (V.O.)");
    expect(next.blocks[1].text).toContain("MARY watches");
    expect(next.workspace?.characters?.MARY.sharedNoteKey).toBe("MARA");
    expect(next.blocks.map((b) => b.id)).toEqual(doc.blocks.map((b) => b.id));
    expect(renameStudioCharacter(next, "MARY", "AL")).toBeNull();
  });
  it("deletes only profile metadata, keeps script content and restores the same identity", () => {
    const doc = make(),
      id = characterId(doc, "MARA"),
      removed = removeStudioCharacter(doc, "MARA");
    expect(removed.blocks).toBe(doc.blocks);
    expect(characterDirectory(removed).some((c) => c.name === "MARA")).toBe(
      false,
    );
    expect(removed.workspace?.relationships).toEqual([]);
    const restored = createCharacter(removed, "Mara")!;
    expect(characterId(restored, "MARA")).toBe(id);
    expect(restored.workspace?.characters?.MARA.description).toBe(
      "A lighthouse keeper",
    );
    expect(characterDirectory(restored).some((c) => c.name === "MARA")).toBe(
      true,
    );
  });
  it("separates off-screen speech, uncertain action mentions, and reviewed presence without false name matches", () => {
    const doc = make(),
      appearances = characterSceneAppearances(doc, "MARA");
    expect(appearances[0]).toMatchObject({
      dialogueCount: 1,
      voiceOnly: true,
      participation: "speaking",
      needsReview: false,
    });
    expect(appearances[1]).toMatchObject({
      dialogueCount: 0,
      participation: "mentioned",
      needsReview: true,
    });
    expect(characterSceneAppearances(doc, "AL")).toEqual([]);
    const reviewed = updateCharacter(doc, "MARA", {
      appearances: { s2: "present", s1: "absent" },
    });
    expect(characterSceneAppearances(reviewed, "MARA")[1]).toMatchObject({
      participation: "present",
      needsReview: false,
    });
    expect(characterSceneAppearances(reviewed, "MARA")[0].participation).toBe(
      "speaking",
    );
  });
  it("round-trips development fields, reviewed appearances, relationships and order through the API validator", () => {
    let doc = updateCharacter(make(), "MARA", {
      id: "mara",
      voice: "Soft",
      want: "A home",
      need: "To leave",
      turningPoint: "The storm",
      pronouns: "She/her",
      referenceId: "b94e350b-4ba2-43a1-a823-d0e8d9a1a011",
      appearances: { s2: "present" },
    });
    doc = {
      ...doc,
      workspace: {
        ...doc.workspace,
        characterOrder: ["mara"],
        relationships: [
          {
            id: "r1",
            from: "MARA",
            to: "AL",
            label: "Brother",
            type: "Family",
            dynamics: "Protective",
            conflict: "The inheritance",
            progression: "Reconciliation",
          },
        ],
      },
    };
    const result = validateScreenplay(doc);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.doc.workspace).toEqual(doc.workspace);
    expect(characterDirectory(doc)[0].name).toBe("MARA");
    const invalid = updateCharacter(doc, "AL", { id: "mara" });
    expect(validateScreenplay(invalid).ok).toBe(false);
  });
});
