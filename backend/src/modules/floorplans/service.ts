import { z } from "zod";
import type { Transaction } from "sequelize";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { recordAudit } from "@/server/audit/audit";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { Project } from "@/server/database/models/project";
import { FloorPlan } from "@/server/database/models/floor-plan";
import { checkScene, type SceneLink } from "../storyboards/service";
import { emptyPlan, validatePlan, type PlanDoc } from "./model";

export const MAX_PLAN_BYTES = 600_000;

export type FloorPlanSummary = { id: string; projectId: string; title: string; scene: SceneLink; elementCount: number; updatedAt: Date };
export type FloorPlanView = { id: string; projectId: string; title: string; scene: SceneLink; doc: PlanDoc; version: number; updatedAt: Date };

const titleSchema = z.string({ error: "Enter a title." }).trim().min(1, "Enter a title.").max(120, "Use at most 120 characters.");
const sceneSchema = z.object({ scriptId: z.string(), sceneBlockId: z.string().min(1).max(64) }).nullable();
const createSchema = z.object({ title: titleSchema, scene: sceneSchema.optional() });
const updateSchema = z.object({ title: titleSchema.optional(), scene: sceneSchema.optional() });
const saveSchema = z.object({ baseVersion: z.number({ error: "Missing version." }).int().positive(), doc: z.unknown() });

const notFound = (what = "Floor plan") => new AppError("not_found", `${what} not found.`);
const link = (scriptId: string | null, sceneBlockId: string | null): SceneLink => (scriptId && sceneBlockId ? { scriptId, sceneBlockId } : null);
/** JSONB does not keep key order, so compare documents with sorted keys. */
const canon = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

async function projectFor(organizationId: string, projectId: string, t?: Transaction): Promise<Project> {
  if (!isUuid(projectId)) throw notFound("Project");
  const p = await Project.findOne({ where: { id: projectId, organizationId }, transaction: t });
  if (!p) throw notFound("Project");
  return p;
}

async function planFor(organizationId: string, projectId: string, planId: string, t?: Transaction, lock = false): Promise<FloorPlan> {
  if (!isUuid(planId)) throw notFound();
  const f = await FloorPlan.findOne({ where: { id: planId, organizationId, projectId }, transaction: t, lock: lock && t ? { level: t.LOCK.UPDATE, of: FloorPlan } : undefined });
  if (!f) throw notFound();
  return f;
}

async function writable(organizationId: string, projectId: string, planId: string, t: Transaction): Promise<FloorPlan> {
  const p = await projectFor(organizationId, projectId, t);
  if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to change its floor plans.");
  return planFor(organizationId, projectId, planId, t, true);
}

const view = (f: FloorPlan): FloorPlanView => ({ id: f.id, projectId: f.projectId, title: f.title, scene: link(f.sceneScriptId, f.sceneBlockId), doc: f.doc as PlanDoc, version: f.version, updatedAt: f.updatedAt });

export async function listFloorPlans(userId: string, organizationId: string, projectId: string): Promise<FloorPlanSummary[]> {
  await authorize(userId, "floorplan:view", organizationId);
  await projectFor(organizationId, projectId);
  const rows = await FloorPlan.findAll({ where: { organizationId, projectId }, order: [["updatedAt", "DESC"], ["id", "DESC"]], limit: 100 });
  return rows.map((f) => ({ id: f.id, projectId: f.projectId, title: f.title, scene: link(f.sceneScriptId, f.sceneBlockId), elementCount: ((f.doc as PlanDoc).elements ?? []).length, updatedAt: f.updatedAt }));
}

export async function getFloorPlan(userId: string, organizationId: string, projectId: string, planId: string): Promise<FloorPlanView> {
  await authorize(userId, "floorplan:view", organizationId);
  await projectFor(organizationId, projectId);
  return view(await planFor(organizationId, projectId, planId));
}

export async function createFloorPlan(userId: string, organizationId: string, projectId: string, input: unknown): Promise<FloorPlanView> {
  await authorize(userId, "floorplan:edit", organizationId);
  const data = parse(createSchema, input);
  return getSequelize().transaction(async (t) => {
    const p = await projectFor(organizationId, projectId, t);
    if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to add floor plans.");
    await checkScene(organizationId, projectId, data.scene, t);
    const f = await FloorPlan.create({ organizationId, projectId, title: data.title, sceneScriptId: data.scene?.scriptId ?? null, sceneBlockId: data.scene?.sceneBlockId ?? null, doc: emptyPlan(), createdBy: userId, updatedBy: userId }, { transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "floorplan.created", targetType: "project", targetId: projectId, metadata: { floorPlanId: f.id, title: f.title } }, t);
    return view(f);
  });
}

export async function updateFloorPlan(userId: string, organizationId: string, projectId: string, planId: string, input: unknown): Promise<{ title: string; scene: SceneLink }> {
  await authorize(userId, "floorplan:edit", organizationId);
  const data = parse(updateSchema, input);
  return getSequelize().transaction(async (t) => {
    const f = await writable(organizationId, projectId, planId, t);
    if (data.title !== undefined) f.title = data.title;
    if (data.scene !== undefined) {
      await checkScene(organizationId, projectId, data.scene, t);
      f.sceneScriptId = data.scene?.scriptId ?? null;
      f.sceneBlockId = data.scene?.sceneBlockId ?? null;
    }
    f.updatedBy = userId;
    f.changed("updatedAt", true);
    await f.save({ transaction: t });
    return { title: f.title, scene: link(f.sceneScriptId, f.sceneBlockId) };
  });
}

export async function deleteFloorPlan(userId: string, organizationId: string, projectId: string, planId: string): Promise<void> {
  await authorize(userId, "floorplan:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    const f = await writable(organizationId, projectId, planId, t);
    await f.destroy({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "floorplan.deleted", targetType: "project", targetId: projectId, metadata: { title: f.title } }, t);
  });
}

/** Save the whole plan. A save carrying an older version than the stored one is refused instead of overwriting newer work. */
export async function saveFloorPlan(userId: string, organizationId: string, projectId: string, planId: string, input: unknown): Promise<{ version: number; updatedAt: Date }> {
  await authorize(userId, "floorplan:edit", organizationId);
  const data = parse(saveSchema, input);
  return getSequelize().transaction(async (t) => {
    const f = await writable(organizationId, projectId, planId, t);
    const r = validatePlan(data.doc);
    if (!r.ok) throw new AppError("validation", r.error);
    if (JSON.stringify(r.doc).length > MAX_PLAN_BYTES) throw new AppError("validation", "This floor plan is too large to save. Remove some elements.");
    if (data.baseVersion !== f.version) throw new AppError("conflict", "Someone else changed this floor plan. Reload it to continue.");
    if (canon(f.doc) === canon(r.doc)) return { version: f.version, updatedAt: f.updatedAt };
    f.doc = r.doc;
    f.version += 1;
    f.updatedBy = userId;
    await f.save({ transaction: t });
    return { version: f.version, updatedAt: f.updatedAt };
  });
}
