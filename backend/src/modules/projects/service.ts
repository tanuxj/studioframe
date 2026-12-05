import { Op, type Transaction } from "sequelize";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { recordAudit } from "@/server/audit/audit";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { AuditEvent } from "@/server/database/models/audit-event";
import { MediaAsset } from "@/server/database/models/media";
import { Project } from "@/server/database/models/project";
import { User } from "@/server/database/models/user";
import { getStorage } from "@/server/storage";
import { projectSchema, type ProjectInput } from "./validation";
import type { ProjectStatus, ProjectType } from "./types";

export const ACTIVITY_LIMIT = 20;

export type ProjectView = {
  id: string;
  title: string;
  type: ProjectType;
  status: ProjectStatus;
  logline: string | null;
  synopsis: string | null;
  genre: string | null;
  format: string | null;
  productionCompany: string | null;
  clientBrand: string | null;
  platform: string | null;
  startDate: string | null;
  endDate: string | null;
  coverAssetId: string | null;
  archived: boolean;
  createdAt: Date;
  updatedAt: Date;
};
export type ProjectActivity = { id: string; action: string; actorName: string | null; metadata: Record<string, unknown>; createdAt: Date };

const notFound = () => new AppError("not_found", "Project not found.");

const view = (p: Project): ProjectView => ({
  id: p.id, title: p.title, type: p.type, status: p.status, logline: p.logline, synopsis: p.synopsis, genre: p.genre, format: p.format,
  productionCompany: p.productionCompany, clientBrand: p.clientBrand, platform: p.platform, startDate: p.startDate, endDate: p.endDate,
  coverAssetId: p.coverAssetId, archived: p.archivedAt !== null, createdAt: p.createdAt, updatedAt: p.updatedAt,
});

const FIELDS = ["title", "type", "status", "logline", "synopsis", "genre", "format", "productionCompany", "clientBrand", "platform", "startDate", "endDate"] as const;

/** Tenant-scoped lookup: the organization comes from the caller's authorized context, never from the id alone. */
async function find(organizationId: string, projectId: string, t?: Transaction, lock = false): Promise<Project> {
  if (!isUuid(projectId)) throw notFound();
  const p = await Project.findOne({ where: { id: projectId, organizationId }, transaction: t, lock: lock && t ? t.LOCK.UPDATE : undefined });
  if (!p) throw notFound();
  return p;
}

export async function createProject(userId: string, organizationId: string, input: unknown): Promise<ProjectView> {
  await authorize(userId, "project:create", organizationId);
  const data = parse(projectSchema, input);
  return getSequelize().transaction(async (t) => {
    const p = await Project.create({ ...data, organizationId, createdBy: userId }, { transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "project.created", targetType: "project", targetId: p.id, metadata: { title: p.title, type: p.type } }, t);
    return view(p);
  });
}

export async function listProjects(userId: string, organizationId: string, scope: "active" | "archived" = "active"): Promise<ProjectView[]> {
  await authorize(userId, "project:view", organizationId);
  const rows = await Project.findAll({
    where: { organizationId, archivedAt: scope === "active" ? null : { [Op.ne]: null } },
    order: [["updatedAt", "DESC"], ["id", "DESC"]],
    limit: 200,
  });
  return rows.map(view);
}

export async function getProject(userId: string, organizationId: string, projectId: string): Promise<ProjectView> {
  await authorize(userId, "project:view", organizationId);
  return view(await find(organizationId, projectId));
}

export async function updateProject(userId: string, organizationId: string, projectId: string, input: unknown): Promise<ProjectView> {
  await authorize(userId, "project:update", organizationId);
  const data = parse(projectSchema, input);
  return getSequelize().transaction(async (t) => {
    const p = await find(organizationId, projectId, t, true);
    if (p.archivedAt) throw new AppError("conflict", "Restore this project before editing it.");
    const changed: Record<string, { from: unknown; to: unknown }> = {};
    for (const f of FIELDS) if (p[f] !== (data as ProjectInput)[f]) changed[f] = { from: p[f], to: (data as ProjectInput)[f] };
    if (Object.keys(changed).length === 0) return view(p);
    await p.update(data, { transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "project.updated", targetType: "project", targetId: p.id, metadata: { fields: Object.keys(changed), ...(changed.title ? { title: { from: changed.title.from, to: changed.title.to } } : {}), ...(changed.status ? { status: { from: changed.status.from, to: changed.status.to } } : {}) } }, t);
    return view(p);
  });
}

/** Attach (or clear with null) the cover image. The asset must be this organization's, a cover, and not deleted. */
export async function setProjectCover(userId: string, organizationId: string, projectId: string, assetId: string | null): Promise<ProjectView> {
  await authorize(userId, "project:update", organizationId);
  let oldKey: string | null = null;
  const result = await getSequelize().transaction(async (t) => {
    const p = await find(organizationId, projectId, t, true);
    if (p.archivedAt) throw new AppError("conflict", "Restore this project before editing it.");
    if (assetId !== null) {
      if (!isUuid(assetId)) throw new AppError("validation", "That image is not available.");
      const asset = await MediaAsset.findOne({ where: { id: assetId, organizationId, purpose: "project_cover", deletedAt: null }, transaction: t });
      if (!asset) throw new AppError("validation", "That image is not available.");
    }
    if (p.coverAssetId === assetId) return view(p);
    if (p.coverAssetId) {
      const old = await MediaAsset.findOne({ where: { id: p.coverAssetId, organizationId }, transaction: t });
      if (old && !old.deletedAt) {
        await old.update({ deletedAt: new Date() }, { transaction: t });
        oldKey = old.objectKey;
      }
    }
    await p.update({ coverAssetId: assetId }, { transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: assetId ? "project.cover_set" : "project.cover_removed", targetType: "project", targetId: p.id, metadata: { title: p.title } }, t);
    return view(p);
  });
  if (oldKey) await getStorage().deleteObject(oldKey).catch((e) => console.error("cover cleanup failed", e));
  return result;
}

async function setArchived(userId: string, organizationId: string, projectId: string, archive: boolean): Promise<ProjectView> {
  await authorize(userId, "project:archive", organizationId);
  return getSequelize().transaction(async (t) => {
    const p = await find(organizationId, projectId, t, true);
    if ((p.archivedAt !== null) === archive) return view(p);
    await p.update({ archivedAt: archive ? new Date() : null }, { transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: archive ? "project.archived" : "project.restored", targetType: "project", targetId: p.id, metadata: { title: p.title } }, t);
    return view(p);
  });
}
export const archiveProject = (u: string, o: string, p: string) => setArchived(u, o, p, true);
export const restoreProject = (u: string, o: string, p: string) => setArchived(u, o, p, false);

/** Permanent. The caller must retype the title; the cover file is removed too. */
export async function deleteProject(userId: string, organizationId: string, projectId: string, confirmTitle: string): Promise<void> {
  await authorize(userId, "project:delete", organizationId);
  let key: string | null = null;
  await getSequelize().transaction(async (t) => {
    const p = await find(organizationId, projectId, t, true);
    if (confirmTitle.trim() !== p.title) throw new AppError("validation", "Type the project title exactly to confirm.", { confirm: "Type the project title exactly to confirm." });
    if (p.coverAssetId) {
      const a = await MediaAsset.findOne({ where: { id: p.coverAssetId, organizationId }, transaction: t });
      if (a && !a.deletedAt) {
        await a.update({ deletedAt: new Date() }, { transaction: t });
        key = a.objectKey;
      }
    }
    await recordAudit({ organizationId, actorUserId: userId, action: "project.deleted", targetType: "project", targetId: p.id, metadata: { title: p.title } }, t);
    await p.destroy({ transaction: t });
  });
  if (key) await getStorage().deleteObject(key).catch((e) => console.error("cover cleanup failed", e));
}

export async function listProjectActivity(userId: string, organizationId: string, projectId: string): Promise<ProjectActivity[]> {
  await authorize(userId, "project:view", organizationId);
  await find(organizationId, projectId);
  const rows = await AuditEvent.findAll({
    where: { organizationId, targetType: "project", targetId: projectId },
    include: [{ model: User, as: "actor", required: false }],
    order: [["createdAt", "DESC"], ["id", "DESC"]],
    limit: ACTIVITY_LIMIT,
  });
  return rows.map((e) => ({ id: e.id, action: e.action, actorName: (e.get("actor") as User | null)?.name ?? null, metadata: e.metadata, createdAt: e.createdAt }));
}
