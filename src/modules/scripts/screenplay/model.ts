/** Screenplay document model. Pure data, no I/O: shared by the editor, the server and the exporters. */
export const ELEMENT_TYPES = ["scene_heading", "action", "character", "dialogue", "parenthetical", "transition", "shot", "lyric", "centered", "page_break"] as const;
export type ElementType = (typeof ELEMENT_TYPES)[number];

export const ELEMENT_LABELS: Record<ElementType, string> = {
  scene_heading: "Scene heading",
  action: "Action",
  character: "Character",
  dialogue: "Dialogue",
  parenthetical: "Parenthetical",
  transition: "Transition",
  shot: "Shot",
  lyric: "Lyric",
  centered: "Centered",
  page_break: "Page break",
};

export type Block = {
  id: string;
  type: ElementType;
  text: string;
  /** Dual dialogue: the character cue and its speech carry the side. Both sides print on one line. */
  dual?: "left" | "right";
  /** Shooting-script scene number (scene headings only), for example "12" or "12A". Present once numbering is on. */
  sceneNumber?: string;
};

export const TITLE_PAGE_KEYS = ["title", "credit", "author", "source", "draftDate", "contact"] as const;
export type TitlePage = Partial<Record<(typeof TITLE_PAGE_KEYS)[number], string>>;

export type ScreenplaySettings = { sceneNumbers?: boolean };
export type ScreenplayDoc = { titlePage: TitlePage; blocks: Block[]; settings?: ScreenplaySettings };

export const emptyScreenplay = (): ScreenplayDoc => ({ titlePage: {}, blocks: [{ id: newId(), type: "scene_heading", text: "" }] });

export function newId(): string {
  return globalThis.crypto.randomUUID();
}

export const isElementType = (v: unknown): v is ElementType => typeof v === "string" && (ELEMENT_TYPES as readonly string[]).includes(v);

/** Elements that are always ALL CAPS on the page. */
export const UPPERCASE_TYPES: ReadonlySet<ElementType> = new Set(["scene_heading", "character", "transition"]);

const MAX_BLOCKS = 20000;
const MAX_TEXT = 20000;

/**
 * Validate untrusted JSON into a ScreenplayDoc, or return a message. Strict on shape and size, forgiving on nothing:
 * unknown element types and oversized text are rejected rather than coerced.
 */
export function validateScreenplay(input: unknown): { ok: true; doc: ScreenplayDoc } | { ok: false; error: string } {
  if (typeof input !== "object" || input === null) return { ok: false, error: "The script is not valid." };
  const raw = input as { titlePage?: unknown; blocks?: unknown; settings?: unknown };
  if (!Array.isArray(raw.blocks)) return { ok: false, error: "The script has no blocks." };
  if (raw.blocks.length > MAX_BLOCKS) return { ok: false, error: "The script is too long." };
  const seen = new Set<string>();
  const blocks: Block[] = [];
  for (const b of raw.blocks as unknown[]) {
    if (typeof b !== "object" || b === null) return { ok: false, error: "A block is not valid." };
    const { id, type, text, dual, sceneNumber } = b as Record<string, unknown>;
    if (typeof id !== "string" || id.length < 1 || id.length > 64 || seen.has(id)) return { ok: false, error: "A block has a missing or duplicate id." };
    if (!isElementType(type)) return { ok: false, error: "A block has an unknown element type." };
    if (typeof text !== "string" || text.length > MAX_TEXT) return { ok: false, error: "A block's text is too long." };
    if (dual !== undefined && dual !== "left" && dual !== "right") return { ok: false, error: "A block has an invalid dual-dialogue side." };
    if (sceneNumber !== undefined && (typeof sceneNumber !== "string" || sceneNumber.length > 12)) return { ok: false, error: "A scene number is not valid." };
    seen.add(id);
    const block: Block = { id, type, text };
    if (dual) block.dual = dual;
    if (sceneNumber) block.sceneNumber = sceneNumber;
    blocks.push(block);
  }
  const titlePage: TitlePage = {};
  if (raw.titlePage !== undefined) {
    if (typeof raw.titlePage !== "object" || raw.titlePage === null) return { ok: false, error: "The title page is not valid." };
    for (const k of TITLE_PAGE_KEYS) {
      const v = (raw.titlePage as Record<string, unknown>)[k];
      if (v === undefined || v === "") continue;
      if (typeof v !== "string" || v.length > 500) return { ok: false, error: "A title page field is not valid." };
      titlePage[k] = v;
    }
  }
  const settings: ScreenplaySettings = {};
  if (raw.settings !== undefined) {
    if (typeof raw.settings !== "object" || raw.settings === null) return { ok: false, error: "The script settings are not valid." };
    const sn = (raw.settings as Record<string, unknown>).sceneNumbers;
    if (sn !== undefined && typeof sn !== "boolean") return { ok: false, error: "The script settings are not valid." };
    if (sn) settings.sceneNumbers = true;
  }
  return { ok: true, doc: Object.keys(settings).length ? { titlePage, blocks, settings } : { titlePage, blocks } };
}
