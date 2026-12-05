import { z } from "zod";
import { Op, type Transaction } from "sequelize";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { recordAudit } from "@/server/audit/audit";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { roleHas } from "@/server/permissions/defaults";
import { Project } from "@/server/database/models/project";
import { Script } from "@/server/database/models/script";
import { Membership } from "@/server/database/models/organization";
import { Comment } from "@/server/database/models/collab";
import { User } from "@/server/database/models/user";
import { resolveAnchor, scriptPath } from "../scripts/anchors";
import { notifyUsers } from "../notifications/service";

export type CommentView = {
  id: string;
  parentId: string | null;
  anchorId: string | null;
  groupId: string | null;
  excerpt: string | null;
  body: string;
  authorId: string | null;
  authorName: string | null;
  mentions: { userId: string; name: string }[];
  resolved: boolean;
  resolvedByName: string | null;
  edited: boolean;
  createdAt: Date;
};

const MAX_PER_SCRIPT = 2000;
const MAX_MENTIONS = 10;
const bodySchema = z.string({ error: "Write a comment." }).trim().min(1, "Write a comment.").max(4000, "Use at most 4000 characters.");
const idsSchema = z.array(z.string()).max(MAX_MENTIONS, `Mention at most ${MAX_MENTIONS} people.`);
const createSchema = z.object({ body: bodySchema, anchorId: z.string().min(1).max(64).nullish(), parentId: z.string().nullish(), mentions: idsSchema.optional() });
const updateSchema = z.object({ body: bodySchema.optional(), resolved: z.boolean().optional(), mentions: idsSchema.optional() }).refine((v) => v.body !== undefined || v.resolved !== undefined, { message: "Nothing to change." });

const notFound = (what = "Comment") => new AppError("not_found", `${what} not found.`);

async function scriptFor(organizationId: string, scriptId: string, t?: Transaction): Promise<Script> {
  if (!isUuid(scriptId)) throw notFound("Script");
  const s = await Script.findOne({ where: { id: scriptId, organizationId }, transaction: t });
  if (!s) throw notFound("Script");
  return s;
}
async function writableProject(organizationId: string, projectId: string, t: Transaction): Promise<Project> {
  const p = await Project.findOne({ where: { id: projectId, organizationId }, transaction: t });
  if (!p) throw notFound("Project");
  if (p.archivedAt) throw new AppError("conflict", "This project is archived, so its comments are read-only.");
  return p;
}
async function commentFor(organizationId: string, commentId: string, t: Transaction): Promise<Comment> {
  if (!isUuid(commentId)) throw notFound();
  const c = await Comment.findOne({ where: { id: commentId, organizationId }, transaction: t });
  if (!c) throw notFound();
  return c;
}

/** Mentioned people must belong to this organization and be able to read comments; anyone else is refused, not skipped. */
async function checkMentions(organizationId: string, ids: string[] | undefined, t: Transaction): Promise<string[]> {
  const unique = [...new Set(ids ?? [])];
  if (unique.length === 0) return [];
  if (!unique.every(isUuid)) throw new AppError("validation", "You can only mention people in this organization.");
  const members = await Membership.findAll({ where: { organizationId, userId: { [Op.in]: unique } }, transaction: t });
  if (members.length !== unique.length || members.some((m) => !roleHas(m.role, "comment:view"))) throw new AppError("validation", "You can only mention people who can read these comments.");
  return unique;
}

async function names(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const users = await User.findAll({ where: { id: { [Op.in]: [...new Set(ids)] } } });
  return new Map(users.map((u) => [u.id, u.name]));
}

// ------------------------------------------------------------------ read

export async function listComments(userId: string, organizationId: string, scriptId: string): Promise<CommentView[]> {
  await authorize(userId, "comment:view", organizationId);
  await scriptFor(organizationId, scriptId);
  const rows = await Comment.findAll({ where: { organizationId, scriptId }, order: [["createdAt", "ASC"], ["id", "ASC"]], limit: MAX_PER_SCRIPT });
  const who = await names([...rows.flatMap((r) => [r.createdBy, r.resolvedBy, ...r.mentions]).filter((x): x is string => !!x)]);
  return rows.map((c) => ({
    id: c.id,
    parentId: c.parentId,
    anchorId: c.anchorId,
    groupId: c.groupId,
    excerpt: c.excerpt,
    body: c.body,
    authorId: c.createdBy,
    authorName: c.createdBy ? (who.get(c.createdBy) ?? null) : null,
    mentions: c.mentions.filter((m) => who.has(m)).map((m) => ({ userId: m, name: who.get(m)! })),
    resolved: c.resolvedAt !== null,
    resolvedByName: c.resolvedBy ? (who.get(c.resolvedBy) ?? null) : null,
    edited: c.editedAt !== null,
    createdAt: c.createdAt,
  }));
}

// ------------------------------------------------------------------ write

export async function createComment(userId: string, organizationId: string, scriptId: string, input: unknown): Promise<CommentView> {
  await authorize(userId, "comment:create", organizationId);
  const data = parse(createSchema, input);
  const id = await getSequelize().transaction(async (t) => {
    const script = await scriptFor(organizationId, scriptId, t);
    await writableProject(organizationId, script.projectId, t);
    if ((await Comment.count({ where: { organizationId, scriptId }, transaction: t })) >= MAX_PER_SCRIPT) throw new AppError("validation", "This script has the maximum number of comments.");
    let anchor: { anchorId: string | null; groupId: string | null; excerpt: string | null } = { anchorId: null, groupId: null, excerpt: null };
    let parent: Comment | null = null;
    if (data.parentId) {
      parent = await commentFor(organizationId, data.parentId, t);
      if (parent.scriptId !== script.id || parent.parentId) throw new AppError("validation", "You can only reply to a comment thread.");
      anchor = { anchorId: parent.anchorId, groupId: parent.groupId, excerpt: parent.excerpt }; // a reply stays where its thread is
    } else if (data.anchorId) {
      const found = resolveAnchor(script.kind, script.content, data.anchorId);
      if (!found) throw new AppError("validation", "That part of the script is no longer there.");
      anchor = { anchorId: found.anchorId, groupId: found.groupId, excerpt: found.excerpt };
    }
    const mentions = await checkMentions(organizationId, data.mentions, t);
    const c = await Comment.create({ organizationId, projectId: script.projectId, scriptId: script.id, ...anchor, parentId: parent?.id ?? null, body: data.body, mentions, createdBy: userId }, { transaction: t });
    const link = scriptPath(script.projectId, script.kind, script.id);
    const where = anchor.excerpt ? ` on “${anchor.excerpt.slice(0, 60)}”` : "";
    await notifyUsers(t, { organizationId, recipientIds: mentions, actorId: userId, kind: "comment_mention", title: `You were mentioned in ${script.title}`, body: data.body, link });
    if (parent?.createdBy && !mentions.includes(parent.createdBy)) await notifyUsers(t, { organizationId, recipientIds: [parent.createdBy], actorId: userId, kind: "comment_reply", title: `New reply${where} in ${script.title}`, body: data.body, link });
    return c.id;
  });
  const all = await listComments(userId, organizationId, scriptId);
  return all.find((c) => c.id === id)!;
}

export async function updateComment(userId: string, organizationId: string, commentId: string, input: unknown): Promise<CommentView> {
  await authorize(userId, "comment:create", organizationId);
  const data = parse(updateSchema, input);
  const scriptId = await getSequelize().transaction(async (t) => {
    const c = await commentFor(organizationId, commentId, t);
    await writableProject(organizationId, c.projectId, t);
    if (data.body !== undefined) {
      if (c.createdBy !== userId) throw new AppError("forbidden", "You can only edit your own comments.");
      const mentions = await checkMentions(organizationId, data.mentions ?? c.mentions, t);
      const fresh = mentions.filter((m) => !c.mentions.includes(m));
      if (data.body !== c.body) c.editedAt = new Date();
      c.body = data.body;
      c.mentions = mentions;
      if (fresh.length) {
        const script = await scriptFor(organizationId, c.scriptId, t);
        await notifyUsers(t, { organizationId, recipientIds: fresh, actorId: userId, kind: "comment_mention", title: `You were mentioned in ${script.title}`, body: data.body, link: scriptPath(script.projectId, script.kind, script.id) });
      }
    }
    if (data.resolved !== undefined) {
      if (c.parentId) throw new AppError("validation", "Resolve the thread, not a single reply.");
      c.resolvedAt = data.resolved ? new Date() : null;
      c.resolvedBy = data.resolved ? userId : null;
    }
    await c.save({ transaction: t });
    return c.scriptId;
  });
  const all = await listComments(userId, organizationId, scriptId);
  return all.find((c) => c.id === commentId)!;
}

/** The author, or someone who manages comments, can delete. Deleting a thread's first comment removes its replies too. */
export async function deleteComment(userId: string, organizationId: string, commentId: string): Promise<void> {
  const m = await authorize(userId, "comment:create", organizationId);
  await getSequelize().transaction(async (t) => {
    const c = await commentFor(organizationId, commentId, t);
    await writableProject(organizationId, c.projectId, t);
    if (c.createdBy !== userId && !roleHas(m.role, "comment:manage")) throw new AppError("forbidden", "You can only delete your own comments.");
    const replies = c.parentId ? 0 : await Comment.count({ where: { organizationId, parentId: c.id }, transaction: t });
    await c.destroy({ transaction: t });
    if (c.createdBy !== userId || replies > 0) await recordAudit({ organizationId, actorUserId: userId, action: "comment.deleted", targetType: "project", targetId: c.projectId, metadata: { scriptId: c.scriptId, replies } }, t);
  });
}
