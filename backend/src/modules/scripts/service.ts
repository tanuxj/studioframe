import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { recordAudit } from "@/server/audit/audit";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { Project } from "@/server/database/models/project";
import { Script, ScriptRevision, type RevisionKind, type ScriptKind } from "@/server/database/models/script";
import { User } from "@/server/database/models/user";
import { emptyAv, validateAv } from "./av/model";
import { DOC_TYPE_KEYS, emptyDocument, validateDocument, type DocType } from "./document/model";
import { parseFdx } from "./screenplay/fdx";
import { parseFountain } from "./screenplay/fountain";
import { emptyScreenplay, validateScreenplay } from "./screenplay/model";
import { ASPECTS, PLATFORM_KEYS, fromTemplate, retarget, templateByKey, validateShortForm, type Platform } from "./short-form/model";
import type { Transaction } from "sequelize";

export const MAX_CONTENT_BYTES = 2_000_000;
/** Autosave snapshots are taken at most this often; manual saves and restores always snapshot. */
export const SNAPSHOT_INTERVAL_MS = 10 * 60 * 1000;
export const MAX_REVISIONS = 200;

export type ScriptSummary = { id: string; projectId: string; kind: ScriptKind; title: string; version: number; locked: boolean; updatedAt: Date; updatedByName: string | null; /** Development documents only: logline, treatment... */ docType?: string };
export type ScriptView = ScriptSummary & { content: unknown };
export type RevisionSummary = { id: string; version: number; kind: RevisionKind; label: string | null; title: string; authorName: string | null; createdAt: Date };

const notFound = () => new AppError("not_found", "Script not found.");

/** Per-kind content validators. AV and short-form arrive in later steps; until then they cannot be created. */
const VALIDATORS: Partial<Record<ScriptKind, (c: unknown) => { ok: true; doc: unknown } | { ok: false; error: string }>> = {
  screenplay: (c) => validateScreenplay(c),
  av: (c) => validateAv(c),
  short_form: (c) => validateShortForm(c),
  document: (c) => validateDocument(c),
};

function validateContent(kind: ScriptKind, content: unknown): unknown {
  const validator = VALIDATORS[kind];
  if (!validator) throw new AppError("validation", "This script type is not available yet.");
  const r = validator(content);
  if (!r.ok) throw new AppError("validation", r.error);
  if (JSON.stringify(r.doc).length > MAX_CONTENT_BYTES) throw new AppError("validation", "The script is too large to save.");
  return r.doc;
}

const titleSchema = z.string({ error: "Enter a title." }).trim().min(1, "Enter a title.").max(120, "Use at most 120 characters.");
const createSchema = z.object({
  kind: z.enum(["screenplay", "av", "short_form", "document"], { error: "Choose a script type." }),
  /** Documents only: which kind of development document. */
  docType: z.enum(DOC_TYPE_KEYS as unknown as [string, ...string[]], { error: "Choose a document type." }).optional(),
  title: titleSchema,
  /** Short-form only: a starting template and platform. */
  template: z.string().max(40).optional(),
  platform: z.enum(PLATFORM_KEYS as unknown as [string, ...string[]], { error: "Choose a platform." }).optional(),
});
const duplicateSchema = z.object({
  title: titleSchema.optional(),
  /** Short-form only: carry the spoken lines over to another platform. */
  platform: z.enum(PLATFORM_KEYS as unknown as [string, ...string[]], { error: "Choose a platform." }).optional(),
  aspect: z.enum(ASPECTS, { error: "Choose an aspect ratio." }).optional(),
  targetSeconds: z.number().int().min(1).max(3600).optional(),
});
const saveSchema = z.object({
  baseVersion: z.number({ error: "Missing version." }).int().positive(),
  title: titleSchema.optional(),
  content: z.unknown(),
  manual: z.boolean().optional(),
  label: z.string().trim().max(80, "Use at most 80 characters.").optional(),
});

const summary = (s: Script): ScriptSummary => ({
  id: s.id, projectId: s.projectId, kind: s.kind, title: s.title, version: s.version, locked: s.lockedAt !== null, updatedAt: s.updatedAt,
  updatedByName: (s.get("updater") as User | null | undefined)?.name ?? null,
  ...(s.kind === "document" ? { docType: (s.content as { docType?: string } | null)?.docType ?? "notes" } : {}),
});

async function projectFor(organizationId: string, projectId: string, t?: Transaction): Promise<Project> {
  if (!isUuid(projectId)) throw new AppError("not_found", "Project not found.");
  const p = await Project.findOne({ where: { id: projectId, organizationId }, transaction: t });
  if (!p) throw new AppError("not_found", "Project not found.");
  return p;
}

async function findScript(organizationId: string, scriptId: string, t?: Transaction, lock = false): Promise<Script> {
  if (!isUuid(scriptId)) throw notFound();
  const s = await Script.findOne({
    where: { id: scriptId, organizationId },
    include: [{ model: User, as: "updater", required: false }],
    transaction: t,
    lock: lock && t ? { level: t.LOCK.UPDATE, of: Script } : undefined,
  });
  if (!s) throw notFound();
  return s;
}

async function assertEditable(s: Script, organizationId: string, t: Transaction) {
  const p = await projectFor(organizationId, s.projectId, t);
  if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to edit its scripts.");
  if (s.lockedAt) throw new AppError("conflict", "This script is locked. Unlock it to make changes.");
}

async function snapshot(s: Script, kind: RevisionKind, userId: string, t: Transaction, label?: string | null) {
  await ScriptRevision.create({ organizationId: s.organizationId, scriptId: s.id, version: s.version, kind, label: label || null, title: s.title, content: s.content, savedBy: userId }, { transaction: t });
  // Keep history bounded: drop the oldest automatic snapshots first.
  const total = await ScriptRevision.count({ where: { organizationId: s.organizationId, scriptId: s.id }, transaction: t });
  if (total > MAX_REVISIONS) {
    const old = await ScriptRevision.findAll({ where: { organizationId: s.organizationId, scriptId: s.id, kind: "autosave" }, order: [["createdAt", "ASC"]], limit: total - MAX_REVISIONS, transaction: t });
    for (const r of old) await r.destroy({ transaction: t });
  }
}

// ------------------------------------------------------------------ create / read

export async function createScript(userId: string, organizationId: string, projectId: string, input: unknown): Promise<ScriptView> {
  await authorize(userId, "script:edit", organizationId);
  const data = parse(createSchema, input);
  if (data.template !== undefined && (data.kind !== "short_form" || !templateByKey(data.template))) throw new AppError("validation", "Choose one of the listed templates.");
  if (data.docType !== undefined && data.kind !== "document") throw new AppError("validation", "Only documents have a document type.");
  const content: unknown =
    data.kind === "screenplay" ? emptyScreenplay() : data.kind === "av" ? emptyAv() : data.kind === "document" ? emptyDocument((data.docType as DocType | undefined) ?? "notes") : fromTemplate(data.template, (data.platform as Platform | undefined) ?? "tiktok");
  return getSequelize().transaction(async (t) => {
    const p = await projectFor(organizationId, projectId, t);
    if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to add scripts.");
    const s = await Script.create({ organizationId, projectId, kind: data.kind, title: data.title, content, createdBy: userId, updatedBy: userId }, { transaction: t });
    await snapshot(s, "initial", userId, t);
    await recordAudit({ organizationId, actorUserId: userId, action: "script.created", targetType: "project", targetId: projectId, metadata: { scriptId: s.id, title: s.title, kind: s.kind } }, t);
    return { ...summary(s), content: s.content };
  });
}

const MAX_IMPORT_CHARS = 2_000_000;
const importSchema = z.object({
  format: z.enum(["fountain", "fdx"], { error: "Choose Fountain or Final Draft." }),
  text: z.string({ error: "Choose a file to import." }).min(1, "The file is empty.").max(MAX_IMPORT_CHARS, "The file is too large to import."),
  title: titleSchema.optional(),
});

/** Creates a new screenplay from Fountain or Final Draft text. The result goes through the same validator as a save. */
export async function importScreenplay(userId: string, organizationId: string, projectId: string, input: unknown): Promise<ScriptView & { blocks: number }> {
  await authorize(userId, "script:edit", organizationId);
  const data = parse(importSchema, input);
  let parsed;
  try {
    parsed = data.format === "fdx" ? parseFdx(data.text) : parseFountain(data.text);
  } catch (e) {
    throw new AppError("validation", e instanceof Error ? e.message : "This file could not be read.");
  }
  if (!parsed.blocks.some((b) => b.text.trim() !== "")) throw new AppError("validation", "No script text was found in that file.");
  const content = validateContent("screenplay", parsed);
  const title = data.title ?? (parsed.titlePage.title?.trim().slice(0, 120) || "Imported screenplay");
  return getSequelize().transaction(async (t) => {
    const p = await projectFor(organizationId, projectId, t);
    if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to add scripts.");
    const s = await Script.create({ organizationId, projectId, kind: "screenplay", title, content, createdBy: userId, updatedBy: userId }, { transaction: t });
    await snapshot(s, "initial", userId, t, `Imported from ${data.format === "fdx" ? "Final Draft" : "Fountain"}`);
    await recordAudit({ organizationId, actorUserId: userId, action: "script.imported", targetType: "project", targetId: projectId, metadata: { scriptId: s.id, title: s.title, format: data.format, blocks: parsed.blocks.length } }, t);
    return { ...summary(s), content: s.content, blocks: parsed.blocks.length };
  });
}

const importIntoSchema = importSchema.omit({ title: true }).extend({ mode: z.enum(["append", "replace"], { error: "Choose whether to add to the end or replace the script." }) });

/** Brings Fountain or Final Draft text into an existing screenplay: added after the last scene, or replacing everything (the old version is kept in the history). */
export async function importIntoScreenplay(userId: string, organizationId: string, scriptId: string, input: unknown): Promise<ScriptView & { blocks: number }> {
  await authorize(userId, "script:edit", organizationId);
  const data = parse(importIntoSchema, input);
  let parsed;
  try {
    parsed = data.format === "fdx" ? parseFdx(data.text) : parseFountain(data.text);
  } catch (e) {
    throw new AppError("validation", e instanceof Error ? e.message : "This file could not be read.");
  }
  if (!parsed.blocks.some((b) => b.text.trim() !== "")) throw new AppError("validation", "No script text was found in that file.");
  const from = data.format === "fdx" ? "Final Draft" : "Fountain";
  return getSequelize().transaction(async (t) => {
    const s = await findScript(organizationId, scriptId, t, true);
    if (s.kind !== "screenplay") throw new AppError("validation", "Only a screenplay can take an import.");
    await assertEditable(s, organizationId, t);
    const old = validateContent("screenplay", s.content) as typeof parsed;
    // A brand-new script holds one empty heading: the import takes its place instead of following it.
    const keep = old.blocks.filter((b, i) => b.text.trim() !== "" || old.blocks.length > 1 || i > 0);
    const base = old.blocks.length === 1 && old.blocks[0].text.trim() === "" ? [] : keep;
    const merged = data.mode === "replace" ? { ...parsed, settings: old.settings } : { ...old, blocks: [...base, ...parsed.blocks] };
    const content = validateContent("screenplay", merged);
    await snapshot(s, "restore", userId, t, `Before importing ${from}`);
    await s.update({ content, version: s.version + 1, updatedBy: userId }, { transaction: t });
    await snapshot(s, "manual", userId, t, `Imported from ${from} (${data.mode === "replace" ? "replaced the script" : "added at the end"})`);
    await recordAudit({ organizationId, actorUserId: userId, action: "script.imported", targetType: "project", targetId: s.projectId, metadata: { scriptId: s.id, title: s.title, format: data.format, mode: data.mode, blocks: parsed.blocks.length } }, t);
    return { ...summary(s), content: s.content, blocks: parsed.blocks.length };
  });
}

export async function listScripts(userId: string, organizationId: string, projectId: string): Promise<ScriptSummary[]> {
  await authorize(userId, "script:view", organizationId);
  await projectFor(organizationId, projectId);
  const rows = await Script.findAll({ where: { organizationId, projectId }, include: [{ model: User, as: "updater", required: false }], order: [["updatedAt", "DESC"], ["id", "DESC"]], limit: 200 });
  return rows.map(summary);
}

export async function getScript(userId: string, organizationId: string, scriptId: string): Promise<ScriptView> {
  await authorize(userId, "script:view", organizationId);
  const s = await findScript(organizationId, scriptId);
  return { ...summary(s), content: s.content };
}

// ------------------------------------------------------------------ save (autosave and manual)

export type SaveResult = { version: number; changed: boolean; updatedAt: Date };

/**
 * Optimistic-concurrency save. `baseVersion` is the version the client last loaded. If someone else saved in
 * the meantime the write is refused with a conflict, and the rejected text is kept as a "conflict" revision so no
 * one's work is ever lost or silently overwritten.
 */
export async function saveScript(userId: string, organizationId: string, scriptId: string, input: unknown): Promise<SaveResult> {
  await authorize(userId, "script:edit", organizationId);
  const data = parse(saveSchema, input);

  let conflict = false;
  const result = await getSequelize().transaction(async (t): Promise<SaveResult | null> => {
    const s = await findScript(organizationId, scriptId, t, true);
    await assertEditable(s, organizationId, t);
    const content = validateContent(s.kind, data.content);

    if (data.baseVersion !== s.version) {
      conflict = true;
      return null;
    }
    const title = data.title ?? s.title;
    const same = isDeepStrictEqual(content, s.content) && title === s.title;
    if (same && !data.manual) return { version: s.version, changed: false, updatedAt: s.updatedAt };

    if (!same) await s.update({ content, title, version: s.version + 1, updatedBy: userId }, { transaction: t });
    const last = await ScriptRevision.findOne({ where: { organizationId, scriptId: s.id }, order: [["createdAt", "DESC"]], transaction: t });
    const due = !last || Date.now() - last.createdAt.getTime() > SNAPSHOT_INTERVAL_MS || last.savedBy !== userId;
    if (data.manual) await snapshot(s, "manual", userId, t, data.label);
    else if (due) await snapshot(s, "autosave", userId, t);
    return { version: s.version, changed: !same, updatedAt: s.updatedAt };
  });

  if (conflict) {
    // Preserve the rejected edit outside the (rolled-back) transaction.
    await getSequelize().transaction(async (t) => {
      const s = await findScript(organizationId, scriptId, t);
      const content = validateContent(s.kind, data.content);
      await ScriptRevision.create(
        { organizationId, scriptId, version: s.version, kind: "conflict", label: "Your unsaved changes (someone else saved first)", title: data.title ?? s.title, content, savedBy: userId },
        { transaction: t },
      );
    });
    throw new AppError("conflict", "Someone else saved this script first. Your changes were kept in the version history.");
  }
  return result as SaveResult;
}

// ------------------------------------------------------------------ revisions

export async function listRevisions(userId: string, organizationId: string, scriptId: string): Promise<RevisionSummary[]> {
  await authorize(userId, "script:view", organizationId);
  await findScript(organizationId, scriptId);
  const rows = await ScriptRevision.findAll({ where: { scriptId, organizationId }, include: [{ model: User, as: "author", required: false }], order: [["createdAt", "DESC"], ["id", "DESC"]], limit: MAX_REVISIONS + 50 });
  return rows.map((r) => ({ id: r.id, version: r.version, kind: r.kind, label: r.label, title: r.title, authorName: (r.get("author") as User | null)?.name ?? null, createdAt: r.createdAt }));
}

export async function getRevision(userId: string, organizationId: string, scriptId: string, revisionId: string): Promise<RevisionSummary & { content: unknown }> {
  await authorize(userId, "script:view", organizationId);
  await findScript(organizationId, scriptId);
  if (!isUuid(revisionId)) throw notFound();
  const r = await ScriptRevision.findOne({ where: { id: revisionId, scriptId, organizationId }, include: [{ model: User, as: "author", required: false }] });
  if (!r) throw notFound();
  return { id: r.id, version: r.version, kind: r.kind, label: r.label, title: r.title, authorName: (r.get("author") as User | null)?.name ?? null, createdAt: r.createdAt, content: r.content };
}

/** Restoring never rewrites history: it saves the old content as a new version and snapshots it. */
export async function restoreRevision(userId: string, organizationId: string, scriptId: string, revisionId: string): Promise<ScriptView> {
  await authorize(userId, "script:edit", organizationId);
  if (!isUuid(revisionId)) throw notFound();
  return getSequelize().transaction(async (t) => {
    const s = await findScript(organizationId, scriptId, t, true);
    await assertEditable(s, organizationId, t);
    const r = await ScriptRevision.findOne({ where: { id: revisionId, scriptId, organizationId }, transaction: t });
    if (!r) throw notFound();
    const content = validateContent(s.kind, r.content);
    await snapshot(s, "restore", userId, t, "Before restore"); // capture the state being replaced
    await s.update({ content, title: r.title, version: s.version + 1, updatedBy: userId }, { transaction: t });
    await snapshot(s, "restore", userId, t, `Restored from ${r.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC`);
    await recordAudit({ organizationId, actorUserId: userId, action: "script.restored", targetType: "project", targetId: s.projectId, metadata: { scriptId: s.id, title: s.title, fromVersion: r.version } }, t);
    return { ...summary(s), content: s.content };
  });
}

/** A copy of a script in the same project, as a new script with its own history. For short-form, `platform` re-targets the copy: spoken lines stay, visuals and timing start over. */
export async function duplicateScript(userId: string, organizationId: string, scriptId: string, input: unknown): Promise<ScriptView> {
  await authorize(userId, "script:edit", organizationId);
  const data = parse(duplicateSchema, input);
  return getSequelize().transaction(async (t) => {
    const src = await findScript(organizationId, scriptId, t, false);
    const p = await projectFor(organizationId, src.projectId, t);
    if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to add scripts.");
    let content: unknown = validateContent(src.kind, src.content);
    if (src.kind === "short_form" && data.platform) {
      const doc = validateShortForm(content);
      if (!doc.ok) throw new AppError("validation", doc.error);
      content = retarget(doc.doc, { platform: data.platform as Platform, aspect: data.aspect, targetSeconds: data.targetSeconds });
    } else if (data.platform || data.aspect || data.targetSeconds) throw new AppError("validation", "Only short-form scripts can be re-targeted.");
    const title = data.title ?? `${src.title} (copy)`.slice(0, 120);
    const s = await Script.create({ organizationId, projectId: src.projectId, kind: src.kind, title, content, createdBy: userId, updatedBy: userId }, { transaction: t });
    await snapshot(s, "initial", userId, t, "Copied from " + src.title.slice(0, 60));
    await recordAudit({ organizationId, actorUserId: userId, action: "script.duplicated", targetType: "project", targetId: src.projectId, metadata: { scriptId: s.id, from: src.id, title, kind: s.kind, platform: data.platform } }, t);
    return { ...summary(s), content: s.content };
  });
}

// ------------------------------------------------------------------ lock / delete

export async function setScriptLocked(userId: string, organizationId: string, scriptId: string, locked: boolean): Promise<ScriptSummary> {
  await authorize(userId, "script:lock", organizationId);
  return getSequelize().transaction(async (t) => {
    const s = await findScript(organizationId, scriptId, t, true);
    const p = await projectFor(organizationId, s.projectId, t);
    if (p.archivedAt) throw new AppError("conflict", "This project is archived.");
    if ((s.lockedAt !== null) === locked) return summary(s);
    await s.update({ lockedAt: locked ? new Date() : null, lockedBy: locked ? userId : null }, { transaction: t });
    await snapshot(s, "lock", userId, t, locked ? "Locked" : "Unlocked");
    await recordAudit({ organizationId, actorUserId: userId, action: locked ? "script.locked" : "script.unlocked", targetType: "project", targetId: s.projectId, metadata: { scriptId: s.id, title: s.title } }, t);
    return summary(s);
  });
}

export async function deleteScript(userId: string, organizationId: string, scriptId: string): Promise<void> {
  await authorize(userId, "project:update", organizationId);
  await getSequelize().transaction(async (t) => {
    const s = await findScript(organizationId, scriptId, t, true);
    await assertEditable(s, organizationId, t);
    await recordAudit({ organizationId, actorUserId: userId, action: "script.deleted", targetType: "project", targetId: s.projectId, metadata: { title: s.title, kind: s.kind } }, t);
    await s.destroy({ transaction: t });
  });
}

export async function renameScript(userId: string, organizationId: string, scriptId: string, title: unknown): Promise<ScriptSummary> {
  await authorize(userId, "script:edit", organizationId);
  const name = parse(z.object({ title: titleSchema }), { title }).title;
  return getSequelize().transaction(async (t) => {
    const s = await findScript(organizationId, scriptId, t, true);
    await assertEditable(s, organizationId, t);
    if (s.title !== name) await s.update({ title: name, version: s.version + 1, updatedBy: userId }, { transaction: t });
    return summary(s);
  });
}
