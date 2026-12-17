import { describe, expect, it } from "vitest";
import { validateWorkspace } from "@/modules/scripts/screenplay/workspace-model";
import {
  characterId,
  renameStudioCharacter,
} from "@/modules/scripts/screenplay/characters";
import type { ScreenplayDoc } from "@/modules/scripts/screenplay/model";

describe("relationship canvas metadata", () => {
  it("round trips positions without changing relationship details", () => {
    const value = {
      relationshipLayout: { mara: { x: -120.5, y: 10000 } },
      relationships: [
        {
          id: "r1",
          from: "MARA",
          to: "ELI",
          label: "A hidden rivalry",
          conflict: "The letter",
        },
      ],
    };
    expect(validateWorkspace(value)).toEqual({ ok: true, value });
  });
  it.each([NaN, Infinity, -Infinity, 10001, -10001, "120", null])(
    "rejects invalid canvas coordinates: %s",
    (x) => {
      expect(
        validateWorkspace({ relationshipLayout: { mara: { x, y: 0 } } }).ok,
      ).toBe(false);
    },
  );
  it("bounds the map and rejects unsafe character keys", () => {
    expect(
      validateWorkspace({
        relationshipLayout: Object.fromEntries(
          Array.from({ length: 501 }, (_, i) => [`c${i}`, { x: 0, y: 0 }]),
        ),
      }).ok,
    ).toBe(false);
    expect(
      validateWorkspace(
        JSON.parse('{"relationshipLayout":{"__proto__":{"x":0,"y":0}}}'),
      ).ok,
    ).toBe(false);
  });
  it("keeps a character's saved position when renamed", () => {
    const doc: ScreenplayDoc = {
      titlePage: {},
      blocks: [],
      workspace: { characters: { MARA: {} } },
    };
    const id = characterId(doc, "MARA");
    doc.workspace!.relationshipLayout = { [id]: { x: 220, y: -80 } };
    const renamed = renameStudioCharacter(doc, "MARA", "MARIAN")!;
    expect(characterId(renamed, "MARIAN")).toBe(id);
    expect(renamed.workspace?.relationshipLayout?.[id]).toEqual({
      x: 220,
      y: -80,
    });
  });
});
