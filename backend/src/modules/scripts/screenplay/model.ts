import { validateWorkspace, type WorkspaceData } from "./workspace-model";

/** Screenplay document model. Pure data, no I/O: shared by the editor, the server and the exporters. */
export const ELEMENT_TYPES = [
  "scene_heading",
  "action",
  "character",
  "dialogue",
  "parenthetical",
  "transition",
  "shot",
  "general",
  "lyric",
  "centered",
  "page_break",
] as const;
export type ElementType = (typeof ELEMENT_TYPES)[number];

export const ELEMENT_LABELS: Record<ElementType, string> = {
  scene_heading: "Scene heading",
  action: "Action",
  character: "Character",
  dialogue: "Dialogue",
  parenthetical: "Parenthetical",
  transition: "Transition",
  shot: "Shot",
  general: "General",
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

export const TITLE_PAGE_KEYS = [
  "title",
  "credit",
  "author",
  "source",
  "draftDate",
  "contact",
] as const;
export type TitlePage = Partial<
  Record<(typeof TITLE_PAGE_KEYS)[number], string>
>;

export const DRAFT_STATUSES = [
  "writing",
  "revision",
  "production",
  "shooting",
] as const;
export const DRAFT_COLORS = [
  "white",
  "blue",
  "pink",
  "yellow",
  "green",
] as const;
export type DraftStatus = (typeof DRAFT_STATUSES)[number];
export type ScreenplaySettings = {
  sceneNumbers?: boolean;
  paperSize?: "letter" | "a4";
  draft?: {
    status: DraftStatus;
    label: string;
    color: (typeof DRAFT_COLORS)[number];
  };
};
export type ScreenplayDoc = {
  titlePage: TitlePage;
  blocks: Block[];
  settings?: ScreenplaySettings;
  workspace?: WorkspaceData;
};

export const emptyScreenplay = (): ScreenplayDoc => ({
  titlePage: {},
  blocks: [{ id: newId(), type: "scene_heading", text: "" }],
});

export function newId(): string {
  return globalThis.crypto.randomUUID();
}

export const isElementType = (v: unknown): v is ElementType =>
  typeof v === "string" && (ELEMENT_TYPES as readonly string[]).includes(v);

/** Elements that are always ALL CAPS on the page. */
export const UPPERCASE_TYPES: ReadonlySet<ElementType> = new Set([
  "scene_heading",
  "character",
  "transition",
]);

const MAX_BLOCKS = 20000;
const MAX_TEXT = 20000;

/**
 * Validate untrusted JSON into a ScreenplayDoc, or return a message. Strict on shape and size, forgiving on nothing:
 * unknown element types and oversized text are rejected rather than coerced.
 */
export function validateScreenplay(
  input: unknown,
): { ok: true; doc: ScreenplayDoc } | { ok: false; error: string } {
  if (typeof input !== "object" || input === null)
    return { ok: false, error: "The script is not valid." };
  const raw = input as {
    titlePage?: unknown;
    blocks?: unknown;
    settings?: unknown;
  };
  if (!Array.isArray(raw.blocks))
    return { ok: false, error: "The script has no blocks." };
  if (raw.blocks.length > MAX_BLOCKS)
    return { ok: false, error: "The script is too long." };
  const seen = new Set<string>();
  const blocks: Block[] = [];
  for (const b of raw.blocks as unknown[]) {
    if (typeof b !== "object" || b === null)
      return { ok: false, error: "A block is not valid." };
    const { id, type, text, dual, sceneNumber } = b as Record<string, unknown>;
    if (
      typeof id !== "string" ||
      id.length < 1 ||
      id.length > 64 ||
      seen.has(id)
    )
      return { ok: false, error: "A block has a missing or duplicate id." };
    if (!isElementType(type))
      return { ok: false, error: "A block has an unknown element type." };
    if (typeof text !== "string" || text.length > MAX_TEXT)
      return { ok: false, error: "A block's text is too long." };
    if (dual !== undefined && dual !== "left" && dual !== "right")
      return { ok: false, error: "A block has an invalid dual-dialogue side." };
    if (
      sceneNumber !== undefined &&
      (typeof sceneNumber !== "string" || sceneNumber.length > 12)
    )
      return { ok: false, error: "A scene number is not valid." };
    seen.add(id);
    const block: Block = { id, type, text };
    if (dual) block.dual = dual;
    if (sceneNumber) block.sceneNumber = sceneNumber;
    blocks.push(block);
  }
  const titlePage: TitlePage = {};
  if (raw.titlePage !== undefined) {
    if (typeof raw.titlePage !== "object" || raw.titlePage === null)
      return { ok: false, error: "The title page is not valid." };
    for (const k of TITLE_PAGE_KEYS) {
      const v = (raw.titlePage as Record<string, unknown>)[k];
      if (v === undefined || v === "") continue;
      if (typeof v !== "string" || v.length > 500)
        return { ok: false, error: "A title page field is not valid." };
      titlePage[k] = v;
    }
  }
  const settings: ScreenplaySettings = {};
  if (raw.settings !== undefined) {
    if (typeof raw.settings !== "object" || raw.settings === null)
      return { ok: false, error: "The script settings are not valid." };
    const sn = (raw.settings as Record<string, unknown>).sceneNumbers;
    if (sn !== undefined && typeof sn !== "boolean")
      return { ok: false, error: "The script settings are not valid." };
    if (sn) settings.sceneNumbers = true;
    const extra = raw.settings as Record<string, unknown>;
    if (extra.paperSize !== undefined) {
      if (extra.paperSize !== "letter" && extra.paperSize !== "a4")
        return { ok: false, error: "Choose US Letter or A4." };
      settings.paperSize = extra.paperSize;
    }
    if (extra.draft !== undefined) {
      const draft = extra.draft as Record<string, unknown> | null;
      if (
        !draft ||
        typeof draft !== "object" ||
        !DRAFT_STATUSES.includes(draft.status as DraftStatus) ||
        typeof draft.label !== "string" ||
        draft.label.length > 80 ||
        !DRAFT_COLORS.includes(draft.color as (typeof DRAFT_COLORS)[number])
      )
        return { ok: false, error: "The draft settings are not valid." };
      settings.draft = {
        status: draft.status as DraftStatus,
        label: draft.label,
        color: draft.color as (typeof DRAFT_COLORS)[number],
      };
    }
  }
  const doc: ScreenplayDoc = {
    titlePage,
    blocks,
    ...(Object.keys(settings).length ? { settings } : {}),
  };
  if (Object.hasOwn(input, "workspace")) {
    const workspace = validateWorkspace(
      (input as { workspace: unknown }).workspace,
    );
    if (!workspace.ok) return workspace;
    doc.workspace = workspace.value;
  }
  return { ok: true, doc };
}
