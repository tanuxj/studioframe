import { createHash, randomBytes } from "node:crypto";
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
import { FileShareLink, ProjectFile } from "@/server/database/models/production";
import { getStorage } from "@/server/storage";

export const FILE_KINDS = ["document", "media"] as const;
export const FILE_CATEGORIES = ["contract", "release", "permit", "insurance", "script", "budget", "reference", "location", "cast", "wardrobe", "set", "other"] as const;
export const MAX_FILES = 2000;
export const MAX_TAGS = 10;
export const SHARE_MAX_DAYS = 30;

export type FileView = {
  id: string;
  projectId: string;
  projectTitle: string | null;
  kind: "document" | "media";
  title: string;
  category: string;
  tags: string[];
  visibility: string;
  fileName: string;
  contentType: string;
  size: number;
  uploadedByName: string | null;
  createdAt: Date;
  /** The caller may rename, re-categorise, share or remove it. */
  canManage: boolean;
};
export type ShareView = { id: string; expiresAt: Date; createdAt: Date; createdByName: string | null };

const notFound = (what = "File") => new AppError("not_found", `${what} not found.`);
const tag = z.string().trim().min(1).max(30, "Tags can have at most 30 characters.");
const fields = {
  title: z.string({ error: "Enter a title." }).trim().min(1, "Enter a title.").max(160, "Use at most 160 characters."),
  category: z.enum(FILE_CATEGORIES, { error: "Choose a category from the list." }),
  tags: z.array(tag).max(MAX_TAGS, `Use at most ${MAX_TAGS} tags.`),
  visibility: z.enum(["team", "managers"], { error: "Choose who can see this file." }),
};
const addSchema = z.object({ assetId: z.string({ error: "Upload a file first." }), kind: z.enum(FILE_KINDS, { error: "Choose document or media." }), title: fields.title.optional(), category: fields.category.optional(), tags: fields.tags.optional(), visibility: fields.visibility.optional() });
const updateSchema = z.object({ title: fields.title.optional(), category: fields.category.optional(), tags: fields.tags.optional(), visibility: fields.visibility.optional() });
const shareSchema = z.object({ days: z.number({ error: "Choose how long the link works." }).int().min(1, "Use at least 1 day.").max(SHARE_MAX_DAYS, `Use at most ${SHARE_MAX_DAYS} days.`) });

const sees = (m: Membership, f: ProjectFile) => f.visibility === "team" || roleHas(m.role, "contacts:view_sensitive");
const manages = (m: Membership, userId: string, f: ProjectFile) => roleHas(m.role, "files:delete") || f.createdBy === userId;

async function projectFor(organizationId: string, projectId: string, t?: Transaction): Promise<Project> {
  if (!isUuid(projectId)) throw notFound("Project");
  const p = await Project.findOne({ where: { id: projectId, organizationId }, transaction: t });
  if (!p) throw notFound("Project");
  return p;
}
const writable = (p: Project) => {
  if (p.archivedAt) throw new AppError("conflict", "This project is archived, so its files are read-only.");
};

async function fileFor(m: Membership, userId: string, projectId: string, fileId: string, t?: Transaction): Promise<ProjectFile> {
  const f = isUuid(fileId) && isUuid(projectId) ? await ProjectFile.findOne({ where: { id: fileId, organizationId: m.organizationId, projectId }, transaction: t }) : null;
  if (!f || !sees(m, f)) throw notFound();
  return f;
}

async function views(m: Membership, userId: string, rows: ProjectFile[], withProject: boolean): Promise<FileView[]> {
  if (rows.length === 0) return [];
  const [assets, users, projects] = await Promise.all([
    MediaAsset.findAll({ where: { id: { [Op.in]: rows.map((r) => r.mediaAssetId) }, organizationId: m.organizationId } }),
    User.findAll({ where: { id: { [Op.in]: [...new Set(rows.map((r) => r.createdBy).filter((x): x is string => !!x))] } } }),
    withProject ? Project.findAll({ where: { organizationId: m.organizationId, id: { [Op.in]: [...new Set(rows.map((r) => r.projectId))] } } }) : [],
  ]);
  const asset = new Map(assets.map((a) => [a.id, a]));
  const who = new Map(users.map((u) => [u.id, u.name]));
  const pt = new Map(projects.map((p) => [p.id, p.title]));
  return rows
    .filter((r) => asset.has(r.mediaAssetId))
    .map((r) => {
      const a = asset.get(r.mediaAssetId)!;
      return {
        id: r.id,
        projectId: r.projectId,
        projectTitle: pt.get(r.projectId) ?? null,
        kind: r.kind,
        title: r.title,
        category: r.category,
        tags: r.tags,
        visibility: r.visibility,
        fileName: a.fileName,
        contentType: a.contentType,
        size: Number(a.sizeBytes),
        uploadedByName: r.createdBy ? (who.get(r.createdBy) ?? "Former member") : null,
        createdAt: r.createdAt,
        canManage: manages(m, userId, r),
      };
    });
}

export async function listFiles(userId: string, organizationId: string, projectId: string, kind?: string): Promise<{ files: FileView[]; canUpload: boolean }> {
  const m = await authorize(userId, "documents:view", organizationId);
  await projectFor(organizationId, projectId);
  const where: Record<string, unknown> = { organizationId, projectId };
  if (kind === "document" || kind === "media") where.kind = kind;
  if (!roleHas(m.role, "contacts:view_sensitive")) where.visibility = "team";
  const rows = await ProjectFile.findAll({ where, order: [["createdAt", "DESC"], ["id", "DESC"]], limit: MAX_FILES });
  return { files: await views(m, userId, rows, false), canUpload: roleHas(m.role, "files:upload") };
}

/** The organization-wide library: every project's files in one place (archived projects included, read-only). */
export async function listLibrary(userId: string, organizationId: string, kind?: string): Promise<FileView[]> {
  const m = await authorize(userId, "documents:view", organizationId);
  const where: Record<string, unknown> = { organizationId };
  if (kind === "document" || kind === "media") where.kind = kind;
  if (!roleHas(m.role, "contacts:view_sensitive")) where.visibility = "team";
  const rows = await ProjectFile.findAll({ where, order: [["createdAt", "DESC"], ["id", "DESC"]], limit: MAX_FILES });
  return views(m, userId, rows, true);
}

/** Attach an uploaded (and confirmed) file to a project. The file must be the caller's own, and used once. */
export async function addFile(userId: string, organizationId: string, projectId: string, input: unknown): Promise<FileView> {
  const m = await authorize(userId, "files:upload", organizationId);
  const d = parse(addSchema, input);
  if (d.visibility === "managers" && !roleHas(m.role, "contacts:view_sensitive")) throw new AppError("forbidden", "You cannot restrict a file to managers.");
  const id = await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    if (!isUuid(d.assetId)) throw new AppError("validation", "Upload a file first.", { assetId: "Upload a file first." });
    const asset = await MediaAsset.findOne({ where: { id: d.assetId, organizationId, uploadedBy: userId, deletedAt: null }, transaction: t });
    if (!asset) throw new AppError("validation", "That upload was not found.", { assetId: "Upload the file again." });
    if (asset.purpose !== d.kind) throw new AppError("validation", `That file was not uploaded as a ${d.kind}.`, { assetId: "Upload the file again." });
    if (await ProjectFile.findOne({ where: { mediaAssetId: asset.id }, transaction: t })) throw new AppError("conflict", "That file is already in the library.");
    if ((await ProjectFile.count({ where: { organizationId, projectId }, transaction: t })) >= MAX_FILES) throw new AppError("validation", "This project has the maximum number of files.");
    const row = await ProjectFile.create(
      { organizationId, projectId, mediaAssetId: asset.id, kind: d.kind, title: d.title ?? asset.fileName.replace(/\.[^.]+$/, "").slice(0, 160), category: d.category ?? "other", tags: [...new Set(d.tags ?? [])], visibility: d.visibility ?? "team", createdBy: userId },
      { transaction: t },
    );
    await recordAudit({ organizationId, actorUserId: userId, action: "file.added", targetType: "project", targetId: projectId, metadata: { fileId: row.id, title: row.title, kind: row.kind } }, t);
    return row.id;
  });
  const row = await ProjectFile.findOne({ where: { id, organizationId } });
  return (await views(m, userId, [row!], false))[0];
}

export async function updateFile(userId: string, organizationId: string, projectId: string, fileId: string, input: unknown): Promise<void> {
  const m = await authorize(userId, "documents:view", organizationId);
  const d = parse(updateSchema, input);
  await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const f = await fileFor(m, userId, projectId, fileId, t);
    if (!manages(m, userId, f)) throw new AppError("forbidden", "You can only change files you uploaded.");
    if (d.visibility === "managers" && !roleHas(m.role, "contacts:view_sensitive")) throw new AppError("forbidden", "You cannot restrict a file to managers.");
    if (d.title !== undefined) f.title = d.title;
    if (d.category !== undefined) f.category = d.category;
    if (d.tags !== undefined) f.tags = [...new Set(d.tags)];
    if (d.visibility !== undefined) {
      f.visibility = d.visibility;
      // A file that managers alone may see must not keep a link that anyone can open.
      if (d.visibility === "managers") await FileShareLink.update({ revokedAt: new Date() }, { where: { organizationId, fileId: f.id, revokedAt: null }, transaction: t });
    }
    await f.save({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "file.updated", targetType: "project", targetId: projectId, metadata: { fileId: f.id, title: f.title } }, t);
  });
}

export async function deleteFile(userId: string, organizationId: string, projectId: string, fileId: string): Promise<void> {
  const m = await authorize(userId, "documents:view", organizationId);
  let objectKey = "";
  await getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const f = await fileFor(m, userId, projectId, fileId, t);
    if (!manages(m, userId, f)) throw new AppError("forbidden", "You can only remove files you uploaded.");
    const asset = await MediaAsset.findOne({ where: { id: f.mediaAssetId, organizationId }, transaction: t });
    if (asset) {
      objectKey = asset.objectKey;
      await asset.update({ deletedAt: new Date() }, { transaction: t });
    }
    await f.destroy({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "file.deleted", targetType: "project", targetId: projectId, metadata: { title: f.title } }, t);
  });
  if (objectKey) await getStorage().deleteObject(objectKey).catch((e) => console.error("object delete failed (will be swept)", objectKey, e));
}

/** Short-lived signed URL, after the same visibility check the list uses. */
export async function fileDownloadUrl(userId: string, organizationId: string, projectId: string, fileId: string): Promise<string> {
  const m = await authorize(userId, "documents:view", organizationId);
  const f = await fileFor(m, userId, projectId, fileId);
  const asset = await MediaAsset.findOne({ where: { id: f.mediaAssetId, organizationId, deletedAt: null } });
  if (!asset) throw notFound();
  return getStorage().createDownloadUrl(asset.objectKey, { fileName: asset.fileName, contentType: asset.contentType });
}

// ------------------------------------------------------------------ share links

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Sharing a file outside the team needs the right to see sensitive contacts, and only team-visible files can be shared. */
async function shareable(userId: string, organizationId: string, projectId: string, fileId: string, t?: Transaction) {
  const m = await authorize(userId, "contacts:view_sensitive", organizationId);
  const f = await fileFor(m, userId, projectId, fileId, t);
  if (f.visibility !== "team") throw new AppError("conflict", "Files restricted to managers cannot be shared by link.");
  return f;
}

export async function createShareLink(userId: string, organizationId: string, projectId: string, fileId: string, input: unknown): Promise<{ token: string; expiresAt: Date }> {
  const d = parse(shareSchema, input);
  return getSequelize().transaction(async (t) => {
    writable(await projectFor(organizationId, projectId, t));
    const f = await shareable(userId, organizationId, projectId, fileId, t);
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + d.days * 86_400_000);
    await FileShareLink.create({ organizationId, fileId: f.id, tokenHash: hashToken(token), expiresAt, createdBy: userId }, { transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "file.shared", targetType: "project", targetId: projectId, metadata: { fileId: f.id, title: f.title, days: d.days } }, t);
    return { token, expiresAt };
  });
}

export async function listShareLinks(userId: string, organizationId: string, projectId: string, fileId: string): Promise<ShareView[]> {
  const f = await shareable(userId, organizationId, projectId, fileId);
  const rows = await FileShareLink.findAll({ where: { organizationId, fileId: f.id, revokedAt: null, expiresAt: { [Op.gt]: new Date() } }, order: [["createdAt", "DESC"]], limit: 50 });
  const users = new Map((await User.findAll({ where: { id: { [Op.in]: rows.map((r) => r.createdBy).filter((x): x is string => !!x) } } })).map((u) => [u.id, u.name]));
  return rows.map((r) => ({ id: r.id, expiresAt: r.expiresAt, createdAt: r.createdAt, createdByName: r.createdBy ? (users.get(r.createdBy) ?? null) : null }));
}

export async function revokeShareLink(userId: string, organizationId: string, projectId: string, fileId: string, linkId: string): Promise<void> {
  const f = await shareable(userId, organizationId, projectId, fileId);
  const link = isUuid(linkId) ? await FileShareLink.findOne({ where: { id: linkId, organizationId, fileId: f.id } }) : null;
  if (!link) throw notFound("Link");
  await link.update({ revokedAt: new Date() });
  await recordAudit({ organizationId, actorUserId: userId, action: "file.unshared", targetType: "project", targetId: projectId, metadata: { fileId: f.id } });
}

/** Public: turn a share token into a short-lived download URL. Unknown, expired, revoked and withdrawn all look the same. */
export async function resolveShareLink(token: string): Promise<string> {
  const none = () => new AppError("not_found", "This link is not valid any more.");
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) throw none();
  const link = await FileShareLink.findOne({ where: { tokenHash: hashToken(token) } });
  if (!link || link.revokedAt || link.expiresAt.getTime() <= Date.now()) throw none();
  const f = await ProjectFile.findOne({ where: { id: link.fileId, organizationId: link.organizationId } });
  if (!f || f.visibility !== "team") throw none();
  const asset = await MediaAsset.findOne({ where: { id: f.mediaAssetId, organizationId: link.organizationId, deletedAt: null } });
  if (!asset) throw none();
  return getStorage().createDownloadUrl(asset.objectKey, { fileName: asset.fileName, contentType: asset.contentType });
}
