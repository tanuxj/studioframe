import { z } from "zod";
import { Op, type Transaction } from "sequelize";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { recordAudit } from "@/server/audit/audit";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { roleHas } from "@/server/permissions/defaults";
import { Project } from "@/server/database/models/project";
import { MediaAsset } from "@/server/database/models/media";
import { Membership } from "@/server/database/models/organization";
import { Moodboard, MoodboardMember } from "@/server/database/models/moodboard";
import { emptyBoard, imageAssetIds, validateBoard, type BoardDoc } from "./model";
import type { Membership as M } from "@/server/database/models/organization";

export const MAX_BOARD_BYTES = 1_000_000;
export const MAX_SELECTED = 100;

export type Visibility = "project" | "selected";
export type MoodboardSummary = { id: string; projectId: string; title: string; visibility: Visibility; itemCount: number; updatedAt: Date };
export type MoodboardView = {
  id: string;
  projectId: string;
  title: string;
  visibility: Visibility;
  /** Only filled in for people who can manage sharing. */
  sharedWith: string[];
  canShare: boolean;
  doc: BoardDoc;
  version: number;
  updatedAt: Date;
};

const titleSchema = z.string({ error: "Enter a title." }).trim().min(1, "Enter a title.").max(120, "Use at most 120 characters.");
const createSchema = z.object({ title: titleSchema });
const updateSchema = z.object({ title: titleSchema.optional() });
const saveSchema = z.object({ baseVersion: z.number({ error: "Missing version." }).int().positive(), doc: z.unknown() });
const shareSchema = z.object({ visibility: z.enum(["project", "selected"], { error: "Choose who can see this moodboard." }), userIds: z.array(z.string()).max(MAX_SELECTED).default([]) });

/** JSONB does not keep key order, so compare documents with sorted keys. */
const canon = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

const notFound = (what = "Moodboard") => new AppError("not_found", `${what} not found.`);
const vis = (v: string): Visibility => (v === "selected" ? "selected" : "project");

async function projectFor(organizationId: string, projectId: string, t?: Transaction): Promise<Project> {
  if (!isUuid(projectId)) throw notFound("Project");
  const p = await Project.findOne({ where: { id: projectId, organizationId }, transaction: t });
  if (!p) throw notFound("Project");
  return p;
}

const isAdmin = (m: M) => m.role === "owner" || m.role === "administrator";

/** Who may open a board: everyone with moodboard:view for project-wide boards; otherwise creator, owners/admins and listed members. */
async function canSee(userId: string, m: M, b: Moodboard, t?: Transaction): Promise<boolean> {
  if (b.visibility === "project" || b.createdBy === userId || isAdmin(m)) return true;
  return (await MoodboardMember.count({ where: { organizationId: b.organizationId, moodboardId: b.id, userId }, transaction: t })) > 0;
}

async function boardFor(organizationId: string, projectId: string, moodboardId: string, userId: string, m: M, t?: Transaction, lock = false): Promise<Moodboard> {
  if (!isUuid(moodboardId)) throw notFound();
  const b = await Moodboard.findOne({ where: { id: moodboardId, organizationId, projectId }, transaction: t, lock: lock && t ? { level: t.LOCK.UPDATE, of: Moodboard } : undefined });
  // A board you may not see is indistinguishable from one that does not exist.
  if (!b || !(await canSee(userId, m, b, t))) throw notFound();
  return b;
}

async function writable(organizationId: string, projectId: string, moodboardId: string, userId: string, m: M, t: Transaction): Promise<Moodboard> {
  const p = await projectFor(organizationId, projectId, t);
  if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to change its moodboards.");
  return boardFor(organizationId, projectId, moodboardId, userId, m, t, true);
}

const canManageSharing = (m: M) => roleHas(m.role, "moodboard:share");

async function checkImages(organizationId: string, doc: BoardDoc, t: Transaction): Promise<void> {
  const ids = imageAssetIds(doc);
  if (ids.length === 0) return;
  if (ids.some((i) => !isUuid(i))) throw new AppError("validation", "An image on this moodboard is not available.");
  const found = await MediaAsset.findAll({ where: { organizationId, id: { [Op.in]: ids }, deletedAt: null, contentType: { [Op.like]: "image/%" } }, transaction: t });
  if (found.length !== ids.length) throw new AppError("validation", "An image on this moodboard is not available.");
}

async function view(userId: string, m: M, b: Moodboard): Promise<MoodboardView> {
  const canShare = canManageSharing(m);
  const shared = canShare ? await MoodboardMember.findAll({ where: { organizationId: b.organizationId, moodboardId: b.id }, order: [["createdAt", "ASC"]] }) : [];
  return { id: b.id, projectId: b.projectId, title: b.title, visibility: vis(b.visibility), sharedWith: shared.map((s) => s.userId), canShare, doc: b.doc as BoardDoc, version: b.version, updatedAt: b.updatedAt };
}

// ------------------------------------------------------------------ boards

export async function listMoodboards(userId: string, organizationId: string, projectId: string): Promise<MoodboardSummary[]> {
  const m = await authorize(userId, "moodboard:view", organizationId);
  await projectFor(organizationId, projectId);
  const boards = await Moodboard.findAll({ where: { organizationId, projectId }, order: [["updatedAt", "DESC"], ["id", "DESC"]], limit: 100 });
  const mine = new Set((await MoodboardMember.findAll({ where: { organizationId, userId, moodboardId: { [Op.in]: boards.map((b) => b.id) } } })).map((x) => x.moodboardId));
  return boards
    .filter((b) => b.visibility === "project" || b.createdBy === userId || isAdmin(m) || mine.has(b.id))
    .map((b) => ({ id: b.id, projectId: b.projectId, title: b.title, visibility: vis(b.visibility), itemCount: ((b.doc as BoardDoc).items ?? []).length, updatedAt: b.updatedAt }));
}

export async function getMoodboard(userId: string, organizationId: string, projectId: string, moodboardId: string): Promise<MoodboardView> {
  const m = await authorize(userId, "moodboard:view", organizationId);
  await projectFor(organizationId, projectId);
  return view(userId, m, await boardFor(organizationId, projectId, moodboardId, userId, m));
}

export async function createMoodboard(userId: string, organizationId: string, projectId: string, input: unknown): Promise<MoodboardView> {
  const m = await authorize(userId, "moodboard:edit", organizationId);
  const data = parse(createSchema, input);
  return getSequelize().transaction(async (t) => {
    const p = await projectFor(organizationId, projectId, t);
    if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to add moodboards.");
    const b = await Moodboard.create({ organizationId, projectId, title: data.title, doc: emptyBoard(), createdBy: userId, updatedBy: userId }, { transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "moodboard.created", targetType: "project", targetId: projectId, metadata: { moodboardId: b.id, title: b.title } }, t);
    return view(userId, m, b);
  });
}

export async function updateMoodboard(userId: string, organizationId: string, projectId: string, moodboardId: string, input: unknown): Promise<{ title: string }> {
  const m = await authorize(userId, "moodboard:edit", organizationId);
  const data = parse(updateSchema, input);
  return getSequelize().transaction(async (t) => {
    const b = await writable(organizationId, projectId, moodboardId, userId, m, t);
    if (data.title !== undefined) b.title = data.title;
    b.updatedBy = userId;
    b.changed("updatedAt", true);
    await b.save({ transaction: t });
    return { title: b.title };
  });
}

export async function deleteMoodboard(userId: string, organizationId: string, projectId: string, moodboardId: string): Promise<void> {
  const m = await authorize(userId, "moodboard:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    const b = await writable(organizationId, projectId, moodboardId, userId, m, t);
    await b.destroy({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "moodboard.deleted", targetType: "project", targetId: projectId, metadata: { title: b.title } }, t);
  });
}

/** Save the whole board. A save carrying an older version than the stored one is refused instead of overwriting newer work. */
export async function saveMoodboard(userId: string, organizationId: string, projectId: string, moodboardId: string, input: unknown): Promise<{ version: number; updatedAt: Date }> {
  const m = await authorize(userId, "moodboard:edit", organizationId);
  const data = parse(saveSchema, input);
  return getSequelize().transaction(async (t) => {
    const b = await writable(organizationId, projectId, moodboardId, userId, m, t);
    const r = validateBoard(data.doc);
    if (!r.ok) throw new AppError("validation", r.error);
    if (JSON.stringify(r.doc).length > MAX_BOARD_BYTES) throw new AppError("validation", "This moodboard is too large to save. Remove some items.");
    await checkImages(organizationId, r.doc, t);
    if (data.baseVersion !== b.version) throw new AppError("conflict", "Someone else changed this moodboard. Reload it to continue.");
    if (canon(b.doc) === canon(r.doc)) return { version: b.version, updatedAt: b.updatedAt };
    b.doc = r.doc;
    b.version += 1;
    b.updatedBy = userId;
    await b.save({ transaction: t });
    return { version: b.version, updatedAt: b.updatedAt };
  });
}

/** Choose who sees a board: every project member, or only the creator, owners/admins and the people listed here. */
export async function setMoodboardSharing(userId: string, organizationId: string, projectId: string, moodboardId: string, input: unknown): Promise<{ visibility: Visibility; sharedWith: string[] }> {
  const m = await authorize(userId, "moodboard:share", organizationId);
  const data = parse(shareSchema, input);
  const ids = [...new Set(data.userIds)];
  if (ids.some((i) => !isUuid(i))) throw new AppError("validation", "Choose people from this organization.");
  return getSequelize().transaction(async (t) => {
    const b = await writable(organizationId, projectId, moodboardId, userId, m, t);
    const members = ids.length ? await Membership.findAll({ where: { organizationId, userId: { [Op.in]: ids } }, transaction: t }) : [];
    if (members.length !== ids.length) throw new AppError("validation", "Choose people from this organization.");
    await MoodboardMember.destroy({ where: { organizationId, moodboardId: b.id }, transaction: t });
    const keep = data.visibility === "selected" ? ids : [];
    for (const id of keep) await MoodboardMember.create({ organizationId, moodboardId: b.id, userId: id }, { transaction: t });
    b.visibility = data.visibility;
    b.updatedBy = userId;
    b.changed("updatedAt", true);
    await b.save({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "moodboard.sharing_changed", targetType: "project", targetId: projectId, metadata: { moodboardId: b.id, visibility: data.visibility, people: keep.length } }, t);
    return { visibility: data.visibility, sharedWith: keep };
  });
}
