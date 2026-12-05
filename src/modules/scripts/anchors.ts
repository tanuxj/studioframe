/**
 * Where in a script a comment or task is attached: a screenplay block, an AV row or a short-form beat. The server finds
 * the anchor in the script's stored content, so the group (which scene), excerpt and label never come from the browser.
 */
import type { ScriptKind } from "@/server/database/models/script";
import { validateAv } from "./av/model";
import { validateScreenplay } from "./screenplay/model";
import { sectionLabel, validateShortForm } from "./short-form/model";

export type ResolvedAnchor = {
  anchorId: string;
  /** Screenplay only: the scene heading block that this block belongs to. Everything in a scene shares its group. */
  groupId: string | null;
  /** A short quote of the text, kept even if the script is later rewritten. */
  excerpt: string;
  label: string;
};

const EXCERPT = 200;
const clip = (t: string) => {
  const s = t.replace(/\s+/g, " ").trim();
  return s.length > EXCERPT ? s.slice(0, EXCERPT - 1) + "…" : s;
};

export function resolveAnchor(kind: ScriptKind, content: unknown, anchorId: string): ResolvedAnchor | null {
  if (kind === "screenplay") {
    const parsed = validateScreenplay(content);
    if (!parsed.ok) return null;
    const blocks = parsed.doc.blocks;
    const at = blocks.findIndex((b) => b.id === anchorId);
    if (at < 0) return null;
    let scene = -1;
    for (let i = at; i >= 0; i--) {
      if (blocks[i].type === "scene_heading") {
        scene = i;
        break;
      }
    }
    const b = blocks[at];
    const heading = scene >= 0 ? clip(blocks[scene].text) : null;
    return {
      anchorId,
      groupId: scene >= 0 ? blocks[scene].id : null,
      excerpt: clip(b.text) || "(empty line)",
      label: b.type === "scene_heading" ? clip(b.text) || "Scene heading" : heading ? `${b.type.replace(/_/g, " ")} in ${heading}` : b.type.replace(/_/g, " "),
    };
  }
  if (kind === "av") {
    const parsed = validateAv(content);
    if (!parsed.ok) return null;
    const i = parsed.doc.rows.findIndex((r) => r.id === anchorId);
    if (i < 0) return null;
    const r = parsed.doc.rows[i];
    return { anchorId, groupId: null, excerpt: clip(r.audio || r.video) || "(empty row)", label: `Row ${i + 1}` };
  }
  // A development document is commented on as a whole; it has no stable parts to pin to.
  if (kind === "document") return null;
  const parsed = validateShortForm(content);
  if (!parsed.ok) return null;
  const i = parsed.doc.beats.findIndex((b) => b.id === anchorId);
  if (i < 0) return null;
  const b = parsed.doc.beats[i];
  return { anchorId, groupId: null, excerpt: clip(b.spoken || b.visual || b.onScreen) || "(empty beat)", label: `Beat ${i + 1} (${sectionLabel(b.section)})` };
}

/** The page a notification or task jumps back to. */
export function scriptPath(projectId: string, kind: ScriptKind, scriptId: string): string {
  const base = kind === "screenplay" ? "screenplay" : kind === "av" ? "av-scripts" : kind === "document" ? "development" : "short-form";
  return `/projects/${projectId}/${base}/${scriptId}`;
}
