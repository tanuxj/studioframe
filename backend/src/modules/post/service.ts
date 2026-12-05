import { z } from "zod";
import { Op, type Transaction } from "sequelize";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { recordAudit } from "@/server/audit/audit";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { roleHas } from "@/server/permissions/defaults";
import type { Membership } from "@/server/database/models/organization";
import { Project } from "@/server/database/models/project";
import { User } from "@/server/database/models/user";
import { MediaAsset } from "@/server/database/models/media";
import { ProjectPerson } from "@/server/database/models/production";
import { PostComment, PostItem, PostVersion } from "@/server/database/models/budget-post";
import { notifyUsers } from "@/modules/notifications/service";
import { getStorage } from "@/server/storage";

export const POST_KINDS = ["editing", "vfx", "sound", "music", "color", "subtitles", "deliverable", "other"] as const;
export const POST_STATUSES = ["todo", "in_progress", "in_review", "changes_requested", "approved", "delivered"] as const;
/** What an editor may set by hand. The two review outcomes only come from a reviewer's decision. */
const MANUAL_STATUSES = ["todo", "in_progress", "in_review", "delivered"] as const;
export const MAX_ITEMS = 1000;
export const MAX_VERSIONS = 100;

export type CommentView = { id: string; versionId: string; body: string; timecodeMs: number | null; resolved: boolean; authorName: string | null; createdAt: Date; mine: boolean };
export type VersionView = {
  id: string;
  version: number;
  label: string | null;
  notes: string | null;
  durationMs: number | null;
  decision: "pending" | "approved" | "changes_requested";
  decidedByName: string | null;
  decidedAt: Date | null;
  decisionNote: string | null;
  createdByName: string | null;
  createdAt: Date;
  file: { fileName: string; contentType: string; size: number } | null;
  comments: CommentView[];
};
export type ItemSummary = {
  id: string;
  kind: string;
  title: string;
  description: string | null;
  spec: string | null;
  status: string;
  department: string | null;
  assigneePersonId: string | null;
  assigneeName: string | null;
  dueDate: string | null;
  overdue: boolean;
  latestVersion: number | null;
  latestDecision: string | null;
  openComments: number;
};
export type ItemDetail = ItemSummary & { versions: VersionView[]; canEdit: boolean; canReview: boolean };

const notFound = (what = "Post-production item") => new AppError("not_found", `${what} not found.`);
const text = (label: string, max: number) => z.string({ error: `Enter ${label}.` }).trim().min(1, `Enter ${label}.`).max(max, `Use at most ${max} characters.`);
const optional = (max: number) => z.union([z.string().trim().max(max, `Use at most ${max} characters.`), z.null()]).optional().transform((v) => (v === undefined ? undefined : v === null || v === "" ? null : v));
const date = z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date.").refine((v) => new Date(`${v}T00:00:00Z`).toISOString().startsWith(v), "Enter a valid date."), z.null()]).optional();

const itemSchema = z.object({
  kind: z.enum(POST_KINDS, { error: "Choose a type from the list." }),
  title: text("a title", 160),
  description: optional(4000),
  spec: optional(2000),
  department: optional(60),
  assigneePersonId: z.union([z.string(), z.null()]).optional(),
  dueDate: date,
});
const itemPatch = itemSchema.partial().extend({ status: z.enum(MANUAL_STATUSES, { error: "Choose a status from the list." }).optional() });
const versionSchema = z.object({
  label: optional(80),
  notes: optional(2000),
  assetId: z.union([z.string(), z.null()]).optional(),
  durationMs: z.union([z.number().int("Use whole milliseconds.").min(1, "Enter a length.").max(86_400_000, "That is longer than a day."), z.null()]).optional(),
});
const decisionSchema = z.object({ decision: z.enum(["approved", "changes_requested"], { error: "Choose approve or request changes." }), note: optional(2000) });
const commentSchema = z.object({ body: text("a comment", 2000), timecodeMs: z.union([z.number().int("Use whole milliseconds.").min(0, "The timecode cannot be negative.").max(86_400_000, "That is longer than a day."), z.null()]).optional() });

async function projectFor(organizationId: string, projectId: string, t?: Transaction): Promise<Project> {
  if (!isUuid(projectId)) throw notFound("Project");
  const p = await Project.findOne({ where: { id: projectId, organizationId }, transaction: t });
  if (!p) throw notFound("Project");
  return p;
}
const writable = (p: Project) => {
  if (p.archivedAt) throw new AppError("conflict", "This project is archived, so post-production is read-only.");
};
async function itemFor(organizationId: string, projectId: string, id: string, t?: Transaction, lock = false): Promise<PostItem> {
  const i = isUuid(id) && isUuid(projectId) ? await PostItem.findOne({ where: { id, organizationId, projectId }, transaction: t, lock: lock && t ? t.LOCK.UPDATE : undefined }) : null;
  if (!i) throw notFound();
  return i;
}
async function versionFor(organizationId: string, itemId: string, id: string, t?: Transaction): Promise<PostVersion> {
  const v = isUuid(id) ? await PostVersion.findOne({ where: { id, itemId, organizationId }, transaction: t }) : null;
  if (!v) throw notFound("Version");
  return v;
}
async function checkAssignee(organizationId: string, projectId: string, personId: string | null | undefined, t: Transaction) {
  if (!personId) return;
  if (!isUuid(personId) || !(await ProjectPerson.findOne({ where: { id: personId, organizationId, projectId }, transaction: t }))) throw new AppError("validation", "Choose someone from the cast and crew list.", { assigneePersonId: "Choose someone from the list." });
}
const today = () => new Date().toISOString().slice(0, 10);

async function summaries(organizationId: string, rows: PostItem[]): Promise<ItemSummary[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [people, versions] = await Promise.all([
    ProjectPerson.findAll({ where: { organizationId, id: { [Op.in]: rows.map((r) => r.assigneePersonId).filter((x): x is string => !!x) } } }),
    PostVersion.findAll({ where: { organizationId, itemId: { [Op.in]: ids } }, order: [["version", "DESC"]] }),
  ]);
  const comments = versions.length ? await PostComment.findAll({ where: { organizationId, resolved: false, versionId: { [Op.in]: versions.map((v) => v.id) } }, attributes: ["versionId"] }) : [];
  const pn = new Map(people.map((p) => [p.id, p.name]));
  const latest = new Map<string, PostVersion>();
  for (const v of versions) if (!latest.has(v.itemId)) latest.set(v.itemId, v);
  const vItem = new Map(versions.map((v) => [v.id, v.itemId]));
  const open = new Map<string, number>();
  for (const c of comments) open.set(vItem.get(c.versionId)!, (open.get(vItem.get(c.versionId)!) ?? 0) + 1);
  const t = today();
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    title: r.title,
    description: r.description,
    spec: r.spec,
    status: r.status,
    department: r.department,
    assigneePersonId: r.assigneePersonId,
    assigneeName: r.assigneePersonId ? (pn.get(r.assigneePersonId) ?? null) : null,
    dueDate: r.dueDate,
    overdue: !!r.dueDate && r.dueDate < t && !["approved", "delivered"].includes(r.status),
    latestVersion: latest.get(r.id)?.version ?? null,
    latestDecision: latest.get(r.id)?.decision ?? null,
    openComments: open.get(r.id) ?? 0,
  }));
}

export async function listItems(userId: string, organizationId: string, projectId: string): Promise<{ items: ItemSummary[]; canEdit: boolean; canReview: boolean }> {
  const m = await authorize(userId, "post:view", organizationId);
  await projectFor(organizationId, projectId);
  const rows = await PostItem.findAll({ where: { organizationId, projectId }, order: [["createdAt", "ASC"], ["id", "ASC"]], limit: MAX_ITEMS });
  return { items: await summaries(organizationId, rows), canEdit: roleHas(m.role, "post:edit"), canReview: roleHas(m.role, "post:review") };
}

export async function getItem(userId: string, organizationId: string, projectId: string, itemId: string): Promise<ItemDetail> {
  const m = await authorize(userId, "post:view", organizationId);
  await projectFor(organizationId, projectId);
  const item = await itemFor(organizationId, projectId, itemId);
  const [summary] = await summaries(organizationId, [item]);
  const versions = await PostVersion.findAll({ where: { organizationId, itemId }, order: [["version", "DESC"]] });
  const [comments, assets] = await Promise.all([
    versions.length ? PostComment.findAll({ where: { organizationId, versionId: { [Op.in]: versions.map((v) => v.id) } }, order: [["timecodeMs", "ASC NULLS LAST"], ["createdAt", "ASC"]] }) : [],
    MediaAsset.findAll({ where: { organizationId, id: { [Op.in]: versions.map((v) => v.mediaAssetId).filter((x): x is string => !!x) } } }),
  ]);
  const userIds = [...new Set([...versions.flatMap((v) => [v.createdBy, v.decidedBy]), ...comments.map((c) => c.createdBy)].filter((x): x is string => !!x))];
  const users = await User.findAll({ where: { id: { [Op.in]: userIds } } });
  const who = new Map(users.map((u) => [u.id, u.name]));
  const name = (id: string | null) => (id ? (who.get(id) ?? "Former member") : null);
  const asset = new Map(assets.map((a) => [a.id, a]));
  return {
    ...summary,
    canEdit: roleHas(m.role, "post:edit"),
    canReview: roleHas(m.role, "post:review"),
    versions: versions.map((v) => {
      const a = v.mediaAssetId ? asset.get(v.mediaAssetId) : undefined;
      return {
        id: v.id,
        version: v.version,
        label: v.label,
        notes: v.notes,
        durationMs: v.durationMs,
        decision: v.decision as VersionView["decision"],
        decidedByName: name(v.decidedBy),
        decidedAt: v.decidedAt,
        decisionNote: v.decisionNote,
        createdByName: name(v.createdBy),
        createdAt: v.createdAt,
        file: a ? { fileName: a.fileName, contentType: a.contentType, size: Number(a.sizeBytes) } : null,
        comments: comments.filter((c) => c.versionId === v.id).map((c) => ({ id: c.id, versionId: c.versionId, body: c.body, timecodeMs: c.timecodeMs, resolved: c.resolved, authorName: name(c.createdBy), createdAt: c.createdAt, mine: c.createdBy === userId })),
      };
    }),
  };
}

export async function createItem(userId: string, organizationId: string, projectId: string, input: unknown): Promise<{ id: string }> {
  await authorize(userId, "post:edit", organizationId);
  const d = parse(itemSchema, input);
  return getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    if ((await PostItem.count({ where: { organizationId, projectId }, transaction: t })) >= MAX_ITEMS) throw new AppError("validation", "This project has the maximum number of post-production items.");
    await checkAssignee(organizationId, projectId, d.assigneePersonId, t);
    const i = await PostItem.create(
      { organizationId, projectId, kind: d.kind, title: d.title, description: d.description ?? null, spec: d.spec ?? null, department: d.department ?? null, assigneePersonId: d.assigneePersonId || null, dueDate: d.dueDate ?? null, createdBy: userId },
      { transaction: t },
    );
    await recordAudit({ organizationId, actorUserId: userId, action: "post.item_created", targetType: "project", targetId: projectId, metadata: { itemId: i.id, title: i.title, kind: i.kind } }, t);
    return { id: i.id };
  });
}

export async function updateItem(userId: string, organizationId: string, projectId: string, itemId: string, input: unknown): Promise<void> {
  await authorize(userId, "post:edit", organizationId);
  const d = parse(itemPatch, input);
  await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const i = await itemFor(organizationId, projectId, itemId, t, true);
    if (d.assigneePersonId !== undefined) await checkAssignee(organizationId, projectId, d.assigneePersonId, t);
    if (d.status !== undefined && d.status !== i.status) {
      if (d.status === "delivered" && i.status !== "approved" && i.status !== "delivered") throw new AppError("conflict", "Only an approved item can be marked as delivered.");
      // Putting it back in review is only meaningful when a cut exists to review.
      if (d.status === "in_review" && (await PostVersion.count({ where: { itemId: i.id }, transaction: t })) === 0) throw new AppError("conflict", "Add a version before sending this for review.");
      i.status = d.status;
    }
    if (d.kind !== undefined) i.kind = d.kind;
    if (d.title !== undefined) i.title = d.title;
    if (d.description !== undefined) i.description = d.description;
    if (d.spec !== undefined) i.spec = d.spec;
    if (d.department !== undefined) i.department = d.department;
    if (d.assigneePersonId !== undefined) i.assigneePersonId = d.assigneePersonId || null;
    if (d.dueDate !== undefined) i.dueDate = d.dueDate;
    await i.save({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "post.item_updated", targetType: "project", targetId: projectId, metadata: { itemId: i.id, status: i.status } }, t);
  });
}

export async function deleteItem(userId: string, organizationId: string, projectId: string, itemId: string): Promise<void> {
  await authorize(userId, "post:edit", organizationId);
  let assetIds: string[] = [];
  await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const i = await itemFor(organizationId, projectId, itemId, t);
    const versions = await PostVersion.findAll({ where: { itemId: i.id }, transaction: t });
    assetIds = versions.map((v) => v.mediaAssetId).filter((x): x is string => !!x);
    await MediaAsset.update({ deletedAt: new Date() }, { where: { organizationId, id: { [Op.in]: assetIds } }, transaction: t });
    await i.destroy({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "post.item_deleted", targetType: "project", targetId: projectId, metadata: { title: i.title } }, t);
  });
  for (const a of await MediaAsset.findAll({ where: { organizationId, id: { [Op.in]: assetIds } } })) await getStorage().deleteObject(a.objectKey).catch((e) => console.error("object delete failed (will be swept)", a.objectKey, e));
}

/** Who should hear about a review event on an item: whoever made it, and whoever uploaded the cut. */
async function interested(item: PostItem, v: PostVersion | null): Promise<string[]> {
  return [item.createdBy, v?.createdBy].filter((x): x is string => !!x);
}

export async function addVersion(userId: string, organizationId: string, projectId: string, itemId: string, input: unknown): Promise<{ id: string; version: number }> {
  await authorize(userId, "post:edit", organizationId);
  const d = parse(versionSchema, input);
  return getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const item = await itemFor(organizationId, projectId, itemId, t, true);
    const last = (await PostVersion.max<number, PostVersion>("version", { where: { itemId: item.id }, transaction: t })) ?? 0;
    if (last >= MAX_VERSIONS) throw new AppError("validation", "This item has the maximum number of versions.");
    if (d.assetId) {
      if (!isUuid(d.assetId)) throw new AppError("validation", "That upload was not found.", { assetId: "Upload the file again." });
      const asset = await MediaAsset.findOne({ where: { id: d.assetId, organizationId, uploadedBy: userId, deletedAt: null }, transaction: t });
      if (!asset || !["document", "media"].includes(asset.purpose)) throw new AppError("validation", "That upload was not found.", { assetId: "Upload the file again." });
      if (await PostVersion.findOne({ where: { mediaAssetId: asset.id }, transaction: t })) throw new AppError("conflict", "That file is already attached to a version.");
    }
    const v = await PostVersion.create({ organizationId, itemId: item.id, version: last + 1, label: d.label ?? null, notes: d.notes ?? null, mediaAssetId: d.assetId || null, durationMs: d.durationMs ?? null, createdBy: userId }, { transaction: t });
    // A new cut goes to review; whatever was decided about the last one no longer applies.
    item.status = "in_review";
    await item.save({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "post.version_added", targetType: "project", targetId: projectId, metadata: { itemId: item.id, version: v.version } }, t);
    return { id: v.id, version: v.version };
  });
}

export async function decide(userId: string, organizationId: string, projectId: string, itemId: string, versionId: string, input: unknown): Promise<void> {
  await authorize(userId, "post:review", organizationId);
  const d = parse(decisionSchema, input);
  await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const item = await itemFor(organizationId, projectId, itemId, t, true);
    const v = await versionFor(organizationId, item.id, versionId, t);
    const last = await PostVersion.max<number, PostVersion>("version", { where: { itemId: item.id }, transaction: t });
    if (v.version !== last) throw new AppError("conflict", "A newer version has been added. Review that one instead.");
    if (d.decision === "changes_requested" && !d.note && (await PostComment.count({ where: { versionId: v.id, resolved: false }, transaction: t })) === 0) throw new AppError("validation", "Say what needs to change.", { note: "Add a note or a comment about what to change." });
    v.decision = d.decision;
    v.decidedBy = userId;
    v.decidedAt = new Date();
    v.decisionNote = d.note ?? null;
    await v.save({ transaction: t });
    item.status = d.decision;
    await item.save({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: `post.version_${d.decision}`, targetType: "project", targetId: projectId, metadata: { itemId: item.id, version: v.version } }, t);
    await notifyUsers(t, {
      organizationId,
      recipientIds: await interested(item, v),
      actorId: userId,
      kind: "post_review",
      title: `${item.title} v${v.version}: ${d.decision === "approved" ? "approved" : "changes requested"}`,
      body: d.note ?? null,
      link: `/projects/${projectId}/post/${item.id}`,
    });
  });
}

export async function addComment(userId: string, organizationId: string, projectId: string, itemId: string, versionId: string, input: unknown): Promise<CommentView> {
  const m = await authorize(userId, "post:view", organizationId);
  if (!roleHas(m.role, "post:edit") && !roleHas(m.role, "post:review")) throw new AppError("forbidden", "You do not have permission to comment here.");
  const d = parse(commentSchema, input);
  const author = await User.findByPk(userId);
  return getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const item = await itemFor(organizationId, projectId, itemId, t);
    const v = await versionFor(organizationId, item.id, versionId, t);
    if (d.timecodeMs != null && v.durationMs != null && d.timecodeMs > v.durationMs) throw new AppError("validation", "That timecode is past the end of this version.", { timecodeMs: "Use a time within the length of the cut." });
    const c = await PostComment.create({ organizationId, versionId: v.id, body: d.body, timecodeMs: d.timecodeMs ?? null, createdBy: userId }, { transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "post.comment_added", targetType: "project", targetId: projectId, metadata: { itemId: item.id, version: v.version } }, t);
    await notifyUsers(t, { organizationId, recipientIds: await interested(item, v), actorId: userId, kind: "post_comment", title: `New note on ${item.title} v${v.version}`, body: d.body, link: `/projects/${projectId}/post/${item.id}` });
    return { id: c.id, versionId: v.id, body: c.body, timecodeMs: c.timecodeMs, resolved: false, authorName: author?.name ?? null, createdAt: c.createdAt, mine: true };
  });
}

async function commentFor(m: Membership, organizationId: string, projectId: string, itemId: string, commentId: string, t: Transaction) {
  const item = await itemFor(organizationId, projectId, itemId, t);
  const c = isUuid(commentId) ? await PostComment.findOne({ where: { id: commentId, organizationId }, transaction: t }) : null;
  const v = c ? await PostVersion.findOne({ where: { id: c.versionId, itemId: item.id, organizationId }, transaction: t }) : null;
  if (!c || !v) throw notFound("Comment");
  return c;
}

export async function setCommentResolved(userId: string, organizationId: string, projectId: string, itemId: string, commentId: string, resolved: boolean): Promise<void> {
  const m = await authorize(userId, "post:view", organizationId);
  if (!roleHas(m.role, "post:edit") && !roleHas(m.role, "post:review")) throw new AppError("forbidden", "You do not have permission to change this.");
  await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const c = await commentFor(m, organizationId, projectId, itemId, commentId, t);
    c.resolved = !!resolved;
    await c.save({ transaction: t });
  });
}

export async function deleteComment(userId: string, organizationId: string, projectId: string, itemId: string, commentId: string): Promise<void> {
  const m = await authorize(userId, "post:view", organizationId);
  await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const c = await commentFor(m, organizationId, projectId, itemId, commentId, t);
    if (c.createdBy !== userId && !roleHas(m.role, "post:edit")) throw new AppError("forbidden", "You can only delete your own comments.");
    await c.destroy({ transaction: t });
  });
}

/** Short-lived signed URL for a version's file (for the in-page player and download). */
export async function versionFileUrl(userId: string, organizationId: string, projectId: string, itemId: string, versionId: string): Promise<{ url: string; contentType: string }> {
  await authorize(userId, "post:view", organizationId);
  const item = await itemFor(organizationId, projectId, itemId);
  const v = await versionFor(organizationId, item.id, versionId);
  const asset = v.mediaAssetId ? await MediaAsset.findOne({ where: { id: v.mediaAssetId, organizationId, deletedAt: null } }) : null;
  if (!asset) throw notFound("File");
  return { url: await getStorage().createDownloadUrl(asset.objectKey, { fileName: asset.fileName, contentType: asset.contentType }), contentType: asset.contentType };
}
