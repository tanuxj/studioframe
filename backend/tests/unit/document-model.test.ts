import { describe, expect, it } from "vitest";
import { DOC_TYPES, DOC_TYPE_KEYS, MAX_DOC_CHARS, docTypeLabel, documentWords, emptyDocument, isDocType, validateDocument } from "@/modules/scripts/document/model";

describe("development document model", () => {
  it("offers the eight types from the brief, each with a label, a description and a unique key", () => {
    expect(DOC_TYPE_KEYS).toEqual(["logline", "synopsis", "treatment", "pitch", "directors_notes", "research", "references", "notes"]);
    expect(new Set(DOC_TYPE_KEYS).size).toBe(DOC_TYPES.length);
    for (const t of DOC_TYPES) {
      expect(t.label.length).toBeGreaterThan(2);
      expect(t.description.length).toBeGreaterThan(10);
    }
  });

  it("starts each type from its outline; plain notes start empty", () => {
    expect(emptyDocument("treatment").body).toMatch(/^Opening image\n/);
    expect(emptyDocument("logline").body).toContain("[goal]");
    expect(emptyDocument("notes")).toEqual({ docType: "notes", body: "" });
    expect(emptyDocument()).toEqual({ docType: "notes", body: "" });
    for (const k of DOC_TYPE_KEYS) expect(validateDocument(emptyDocument(k)).ok).toBe(true);
  });

  it("validates type, body and size", () => {
    expect(validateDocument({ docType: "pitch", body: "x" })).toEqual({ ok: true, doc: { docType: "pitch", body: "x" } });
    expect(validateDocument({ docType: "poem", body: "x" }).ok).toBe(false);
    expect(validateDocument({ docType: "pitch" }).ok).toBe(false);
    expect(validateDocument({ docType: "pitch", body: 5 }).ok).toBe(false);
    expect(validateDocument(null).ok).toBe(false);
    expect(validateDocument("text").ok).toBe(false);
    expect(validateDocument({ docType: "pitch", body: "x".repeat(MAX_DOC_CHARS) }).ok).toBe(true);
    expect(validateDocument({ docType: "pitch", body: "x".repeat(MAX_DOC_CHARS + 1) }).ok).toBe(false);
  });

  it("drops anything beyond type and body rather than storing it", () => {
    const r = validateDocument({ docType: "notes", body: "hi", extra: "<script>", __proto__: { admin: true } });
    expect(r).toEqual({ ok: true, doc: { docType: "notes", body: "hi" } });
  });

  it("counts words and labels types", () => {
    expect(documentWords({ docType: "notes", body: "" })).toBe(0);
    expect(documentWords({ docType: "notes", body: "  one two\n\nthree\tfour  " })).toBe(4);
    expect(docTypeLabel("directors_notes")).toBe("Director's notes");
    expect(docTypeLabel("mystery")).toBe("mystery");
    expect(isDocType("research")).toBe(true);
    expect(isDocType("Research")).toBe(false);
    expect(isDocType(3)).toBe(false);
  });
});
