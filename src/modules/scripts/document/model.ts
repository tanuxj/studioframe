/** Development documents: logline, synopsis, treatment, pitch, director's notes, research, references. Pure data, no I/O. */

export const DOC_TYPES = [
  {
    key: "logline",
    label: "Logline",
    description: "One or two sentences that sell the story.",
    template: "When [the event that starts the story], a [flawed hero] must [goal], or else [what is at stake].\n",
  },
  {
    key: "synopsis",
    label: "Synopsis",
    description: "The whole story in a page, beginning, middle and end.",
    template: "Beginning\n\n\nMiddle\n\n\nEnd\n",
  },
  {
    key: "treatment",
    label: "Treatment",
    description: "The story told scene by scene in prose.",
    template: "Opening image\n\n\nAct one\n\n\nAct two\n\n\nAct three\n\n\nClosing image\n",
  },
  {
    key: "pitch",
    label: "Pitch document",
    description: "What you show a financier, studio or client.",
    template: "The idea\n\n\nWhy now\n\n\nWho it is for\n\n\nTone and look\n\n\nThe team\n\n\nBudget and schedule at a glance\n",
  },
  {
    key: "directors_notes",
    label: "Director's notes",
    description: "Vision, tone and how it will be shot.",
    template: "Vision\n\n\nTone and references\n\n\nVisual approach\n\n\nSound and music\n\n\nPerformance\n",
  },
  {
    key: "research",
    label: "Research",
    description: "Facts, interviews and notes gathered for the project.",
    template: "Questions\n\n\nFindings\n\n\nSources\n",
  },
  {
    key: "references",
    label: "References",
    description: "Films, images and links that set the look and feel.",
    template: "Films and videos\n\n\nImages and links\n\n\nWhat to take from each\n",
  },
  {
    key: "notes",
    label: "Notes",
    description: "Anything else worth keeping with the project.",
    template: "",
  },
] as const;

export type DocType = (typeof DOC_TYPES)[number]["key"];
export const DOC_TYPE_KEYS = DOC_TYPES.map((d) => d.key) as readonly DocType[];
export const docTypeLabel = (k: string) => DOC_TYPES.find((d) => d.key === k)?.label ?? k;
export const isDocType = (v: unknown): v is DocType => typeof v === "string" && (DOC_TYPE_KEYS as readonly string[]).includes(v);

export type DocumentDoc = { docType: DocType; body: string };

export const MAX_DOC_CHARS = 200_000;

export function emptyDocument(docType: DocType = "notes"): DocumentDoc {
  return { docType, body: DOC_TYPES.find((d) => d.key === docType)?.template ?? "" };
}

export function validateDocument(input: unknown): { ok: true; doc: DocumentDoc } | { ok: false; error: string } {
  if (typeof input !== "object" || input === null) return { ok: false, error: "The document is not valid." };
  const { docType, body } = input as Record<string, unknown>;
  if (!isDocType(docType)) return { ok: false, error: "The document type is not valid." };
  if (typeof body !== "string") return { ok: false, error: "The document has no text." };
  if (body.length > MAX_DOC_CHARS) return { ok: false, error: "The document is too long." };
  return { ok: true, doc: { docType, body } };
}

export const documentWords = (doc: DocumentDoc): number => (doc.body.trim() ? doc.body.trim().split(/\s+/).length : 0);
