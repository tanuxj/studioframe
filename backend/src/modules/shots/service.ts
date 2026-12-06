import { z } from "zod";
import { Op, type Transaction } from "sequelize";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { recordAudit } from "@/server/audit/audit";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { roleHas } from "@/server/permissions/defaults";
import { Schedule, ScheduleDay, ScheduleStrip } from "@/server/database/models/schedule";
import { Project } from "@/server/database/models/project";
import { Script } from "@/server/database/models/script";
import { FloorPlan } from "@/server/database/models/floor-plan";
import { Storyboard, StoryboardFrame, StoryboardSequence } from "@/server/database/models/storyboard";
import { Shot, ShotList } from "@/server/database/models/shot";
import type { DrawingDoc, AspectKey } from "../drawing/model";
import { validateScreenplay } from "../scripts/screenplay/model";
import { extractScenes } from "../scripts/screenplay/outline";
import { checkScene, createFrame, updateFrameMeta, type SceneLink } from "../storyboards/service";
import { ANGLE_KEYS, MAX_DURATION_SECONDS, MAX_SHOOTING_DAY, MAX_SHOTS, MOVE_KEYS, PRIORITY_KEYS, SHOT_SIZE_KEYS, STATUS_KEYS } from "./model";

export type SceneOption = { scriptId: string; sceneBlockId: string; label: string };
export type ShotFrameRef = { id: string; storyboardId: string; storyboardTitle: string; label: string; aspect: AspectKey; description: string | null; drawing: DrawingDoc };
export type ShotView = {
  id: string;
  position: number;
  /** The number printed for the shot: the writer's own (12A) or, when empty, its position. */
  number: string;
  description: string | null;
  shotSize: string | null;
  cameraAngle: string | null;
  cameraMovement: string | null;
  lens: string | null;
  cameraSetup: string | null;
  framing: string | null;
  durationSeconds: number | null;
  equipment: string | null;
  lightingNotes: string | null;
  audioNotes: string | null;
  departmentNotes: string | null;
  priority: string;
  status: string;
  shootingDay: number | null;
  /** When the shot's scene is on the schedule: that shooting day. It wins over the typed day in lists and exports. */
  scheduledDay?: { number: number; date: string | null } | null;
  scene: SceneLink;
  frameId: string | null;
  floorPlanId: string | null;
  updatedAt: Date;
};
export type ShotListSummary = { id: string; projectId: string; title: string; shotCount: number; shotDone: number; updatedAt: Date };
export type ShotListView = {
  id: string;
  projectId: string;
  title: string;
  shots: ShotView[];
  frames: Record<string, ShotFrameRef>;
  floorPlans: Record<string, { id: string; title: string }>;
  scenes: SceneOption[];
  updatedAt: Date;
};
export type LinkTargets = { storyboards: { id: string; title: string; frames: { id: string; label: string }[] }[]; floorPlans: { id: string; title: string }[] };

const titleSchema = z.string({ error: "Enter a title." }).trim().min(1, "Enter a title.").max(120, "Use at most 120 characters.");
const long = z.string().trim().max(2000, "Use at most 2000 characters.").nullable().optional();
const short = z.string().trim().max(200, "Use at most 200 characters.").nullable().optional();
const sceneSchema = z.object({ scriptId: z.string(), sceneBlockId: z.string().min(1).max(64) }).nullable();
const shotNumber = z.string().trim().max(12, "Use at most 12 characters.").regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, "Use letters, numbers, dots and dashes, like 12A.").nullable().optional().or(z.literal("").transform(() => null));
const shotFields = {
  shotNumber,
  description: long,
  shotSize: z.enum(SHOT_SIZE_KEYS).nullable().optional(),
  cameraAngle: z.enum(ANGLE_KEYS).nullable().optional(),
  cameraMovement: z.enum(MOVE_KEYS).nullable().optional(),
  lens: short,
  cameraSetup: short,
  framing: short,
  durationSeconds: z.number({ error: "Enter the length in seconds." }).int("Use whole seconds.").min(0).max(MAX_DURATION_SECONDS, "Use at most 1 hour.").nullable().optional(),
  equipment: long,
  lightingNotes: long,
  audioNotes: long,
  departmentNotes: long,
  priority: z.enum(PRIORITY_KEYS).optional(),
  status: z.enum(STATUS_KEYS).optional(),
  shootingDay: z.number({ error: "Enter a day number." }).int("Use a whole number.").min(1, "Days start at 1.").max(MAX_SHOOTING_DAY).nullable().optional(),
  scene: sceneSchema.optional(),
  frameId: z.string().nullable().optional(),
  floorPlanId: z.string().nullable().optional(),
};
const createListSchema = z.object({ title: titleSchema });
const updateListSchema = z.object({ title: titleSchema.optional() });
const patchSchema = z.object(shotFields);
const createShotSchema = z.object({ ...shotFields, afterShotId: z.string().nullable().optional() });
const bulkSchema = z.object({
  ids: z.array(z.string()).min(1, "Choose at least one shot.").max(MAX_SHOTS),
  patch: patchSchema.pick({ status: true, priority: true, shootingDay: true, shotSize: true, cameraAngle: true, cameraMovement: true }).refine((p) => Object.values(p).some((v) => v !== undefined), "Choose something to change."),
});
const bulkDeleteSchema = z.object({ ids: z.array(z.string()).min(1, "Choose at least one shot.").max(MAX_SHOTS) });
const orderSchema = z.object({ ids: z.array(z.string()).min(1).max(MAX_SHOTS) });
const makeFrameSchema = z.object({ storyboardId: z.string().nullable().optional() });

const notFound = (what = "Shot list") => new AppError("not_found", `${what} not found.`);
const link = (scriptId: string | null, sceneBlockId: string | null): SceneLink => (scriptId && sceneBlockId ? { scriptId, sceneBlockId } : null);
const blank = (v: string | null | undefined) => (v ? v : null);

async function projectFor(organizationId: string, projectId: string, t?: Transaction): Promise<Project> {
  if (!isUuid(projectId)) throw notFound("Project");
  const p = await Project.findOne({ where: { id: projectId, organizationId }, transaction: t });
  if (!p) throw notFound("Project");
  return p;
}

async function listFor(organizationId: string, projectId: string, listId: string, t?: Transaction, lock = false): Promise<ShotList> {
  if (!isUuid(listId)) throw notFound();
  const l = await ShotList.findOne({ where: { id: listId, organizationId, projectId }, transaction: t, lock: lock && t ? { level: t.LOCK.UPDATE, of: ShotList } : undefined });
  if (!l) throw notFound();
  return l;
}

/** Edits need a live project; the list row is locked so numbering and counts stay consistent. */
async function writableList(organizationId: string, projectId: string, listId: string, t: Transaction): Promise<ShotList> {
  const p = await projectFor(organizationId, projectId, t);
  if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to change its shot lists.");
  return listFor(organizationId, projectId, listId, t, true);
}

async function shotFor(organizationId: string, shotListId: string, shotId: string, t?: Transaction): Promise<Shot> {
  if (!isUuid(shotId)) throw notFound("Shot");
  const s = await Shot.findOne({ where: { id: shotId, organizationId, shotListId }, transaction: t });
  if (!s) throw notFound("Shot");
  return s;
}

/** A linked frame must belong to a storyboard of this same project. */
async function checkFrame(organizationId: string, projectId: string, frameId: string | null | undefined, t: Transaction) {
  if (!frameId) return;
  const f = isUuid(frameId) ? await StoryboardFrame.findOne({ where: { id: frameId, organizationId }, transaction: t }) : null;
  const b = f ? await Storyboard.findOne({ where: { id: f.storyboardId, organizationId, projectId }, transaction: t }) : null;
  if (!b) throw new AppError("validation", "That storyboard frame is not in this project.");
}

async function checkPlan(organizationId: string, projectId: string, planId: string | null | undefined, t: Transaction) {
  if (!planId) return;
  const p = isUuid(planId) ? await FloorPlan.findOne({ where: { id: planId, organizationId, projectId }, transaction: t }) : null;
  if (!p) throw new AppError("validation", "That floor plan is not in this project.");
}

type Patch = z.infer<typeof patchSchema>;

/** Validate every link in a patch, then copy the given fields onto the shot. */
async function applyPatch(organizationId: string, projectId: string, shot: Shot, d: Patch, t: Transaction) {
  if (d.scene !== undefined) await checkScene(organizationId, projectId, d.scene, t);
  if (d.frameId !== undefined) await checkFrame(organizationId, projectId, d.frameId, t);
  if (d.floorPlanId !== undefined) await checkPlan(organizationId, projectId, d.floorPlanId, t);
  if (d.shotNumber !== undefined) shot.shotNumber = d.shotNumber ? d.shotNumber : null;
  if (d.description !== undefined) shot.description = blank(d.description);
  if (d.shotSize !== undefined) shot.shotSize = d.shotSize;
  if (d.cameraAngle !== undefined) shot.cameraAngle = d.cameraAngle;
  if (d.cameraMovement !== undefined) shot.cameraMovement = d.cameraMovement;
  if (d.lens !== undefined) shot.lens = blank(d.lens);
  if (d.cameraSetup !== undefined) shot.cameraSetup = blank(d.cameraSetup);
  if (d.framing !== undefined) shot.framing = blank(d.framing);
  if (d.durationSeconds !== undefined) shot.durationSeconds = d.durationSeconds;
  if (d.equipment !== undefined) shot.equipment = blank(d.equipment);
  if (d.lightingNotes !== undefined) shot.lightingNotes = blank(d.lightingNotes);
  if (d.audioNotes !== undefined) shot.audioNotes = blank(d.audioNotes);
  if (d.departmentNotes !== undefined) shot.departmentNotes = blank(d.departmentNotes);
  if (d.priority !== undefined) shot.priority = d.priority;
  if (d.status !== undefined) shot.status = d.status;
  if (d.shootingDay !== undefined) shot.shootingDay = d.shootingDay;
  if (d.scene !== undefined) {
    shot.sceneScriptId = d.scene?.scriptId ?? null;
    shot.sceneBlockId = d.scene?.sceneBlockId ?? null;
  }
  if (d.frameId !== undefined) shot.frameId = d.frameId;
  if (d.floorPlanId !== undefined) shot.floorPlanId = d.floorPlanId;
}

const shotView = (s: Shot): ShotView => ({
  id: s.id,
  position: s.position,
  number: s.shotNumber ?? String(s.position),
  description: s.description,
  shotSize: s.shotSize,
  cameraAngle: s.cameraAngle,
  cameraMovement: s.cameraMovement,
  lens: s.lens,
  cameraSetup: s.cameraSetup,
  framing: s.framing,
  durationSeconds: s.durationSeconds,
  equipment: s.equipment,
  lightingNotes: s.lightingNotes,
  audioNotes: s.audioNotes,
  departmentNotes: s.departmentNotes,
  priority: s.priority,
  status: s.status,
  shootingDay: s.shootingDay,
  scene: link(s.sceneScriptId, s.sceneBlockId),
  frameId: s.frameId,
  floorPlanId: s.floorPlanId,
  updatedAt: s.updatedAt,
});

async function touch(l: ShotList, userId: string, t: Transaction) {
  l.updatedBy = userId;
  l.changed("updatedAt", true);
  await l.save({ transaction: t });
}

async function renumber(organizationId: string, shotListId: string, t: Transaction) {
  const rows = await Shot.findAll({ where: { organizationId, shotListId }, order: [["position", "ASC"], ["createdAt", "ASC"], ["id", "ASC"]], transaction: t });
  for (let i = 0; i < rows.length; i++) if (rows[i].position !== i + 1) await rows[i].update({ position: i + 1 }, { transaction: t });
}

async function budget(organizationId: string, shotListId: string, t: Transaction) {
  if ((await Shot.count({ where: { organizationId, shotListId }, transaction: t })) >= MAX_SHOTS) throw new AppError("validation", "This shot list has the maximum number of shots.");
}

/** Every scene heading in the project's screenplays, as the pickers show them. */
async function sceneOptions(organizationId: string, projectId: string): Promise<SceneOption[]> {
  const scripts = await Script.findAll({ where: { organizationId, projectId, kind: "screenplay" }, order: [["createdAt", "ASC"], ["id", "ASC"]], limit: 20 });
  const out: SceneOption[] = [];
  for (const s of scripts) {
    const doc = validateScreenplay(s.content);
    if (!doc.ok) continue;
    for (const sc of extractScenes(doc.doc)) out.push({ scriptId: s.id, sceneBlockId: sc.blockId, label: `${scripts.length > 1 ? s.title + " · " : ""}${sc.number ?? sc.index}. ${sc.heading}` });
  }
  return out;
}

// ------------------------------------------------------------------ lists

export async function listShotLists(userId: string, organizationId: string, projectId: string): Promise<ShotListSummary[]> {
  await authorize(userId, "shotlist:view", organizationId);
  await projectFor(organizationId, projectId);
  const lists = await ShotList.findAll({ where: { organizationId, projectId }, order: [["updatedAt", "DESC"], ["id", "DESC"]], limit: 100 });
  const ids = lists.map((l) => l.id);
  const shots = ids.length ? await Shot.findAll({ where: { organizationId, shotListId: { [Op.in]: ids } }, attributes: ["shotListId", "status"] }) : [];
  return lists.map((l) => {
    const mine = shots.filter((s) => s.shotListId === l.id);
    return { id: l.id, projectId: l.projectId, title: l.title, shotCount: mine.length, shotDone: mine.filter((s) => s.status === "shot").length, updatedAt: l.updatedAt };
  });
}

/** For each scene on the project's schedules, the first shooting day it is planned on (days are numbered in order, shooting days only). */
async function scheduledDays(organizationId: string, projectId: string): Promise<Map<string, { number: number; date: string | null }>> {
  const out = new Map<string, { number: number; date: string | null }>();
  const schedules = await Schedule.findAll({ where: { organizationId, projectId }, order: [["createdAt", "ASC"], ["id", "ASC"]], limit: 50 });
  for (const sch of schedules) {
    const days = await ScheduleDay.findAll({ where: { organizationId, scheduleId: sch.id }, order: [["position", "ASC"], ["id", "ASC"]] });
    const numbered = new Map<string, { number: number; date: string | null }>();
    let n = 0;
    for (const d of days) if (d.kind === "shoot") numbered.set(d.id, { number: ++n, date: d.dayDate ?? null });
    const strips = await ScheduleStrip.findAll({ where: { organizationId, scheduleId: sch.id, kind: "scene" }, order: [["position", "ASC"], ["id", "ASC"]] });
    for (const st of strips) {
      const day = numbered.get(st.dayId);
      if (st.sceneBlockId && day && !out.has(st.sceneBlockId)) out.set(st.sceneBlockId, day);
    }
  }
  return out;
}

export async function getShotList(userId: string, organizationId: string, projectId: string, listId: string): Promise<ShotListView> {
  const member = await authorize(userId, "shotlist:view", organizationId);
  await projectFor(organizationId, projectId);
  const l = await listFor(organizationId, projectId, listId);
  const shots = await Shot.findAll({ where: { organizationId, shotListId: l.id }, order: [["position", "ASC"], ["id", "ASC"]], limit: MAX_SHOTS });

  const frameIds = [...new Set(shots.map((s) => s.frameId).filter((x): x is string => !!x))];
  const planIds = [...new Set(shots.map((s) => s.floorPlanId).filter((x): x is string => !!x))];
  const frames: Record<string, ShotFrameRef> = {};
  if (frameIds.length) {
    const rows = await StoryboardFrame.findAll({ where: { organizationId, id: { [Op.in]: frameIds } } });
    const boards = await Storyboard.findAll({ where: { organizationId, projectId, id: { [Op.in]: [...new Set(rows.map((r) => r.storyboardId))] } } });
    const seqs = await StoryboardSequence.findAll({ where: { organizationId, id: { [Op.in]: [...new Set(rows.map((r) => r.sequenceId))] } } });
    for (const r of rows) {
      const b = boards.find((x) => x.id === r.storyboardId);
      if (!b) continue;
      const seq = seqs.find((x) => x.id === r.sequenceId);
      frames[r.id] = { id: r.id, storyboardId: b.id, storyboardTitle: b.title, label: `${seq?.title ?? "Sequence"} · frame ${r.position}`, aspect: b.aspect as AspectKey, description: r.description, drawing: r.drawing as DrawingDoc };
    }
  }
  const floorPlans: Record<string, { id: string; title: string }> = {};
  if (planIds.length) for (const p of await FloorPlan.findAll({ where: { organizationId, projectId, id: { [Op.in]: planIds } } })) floorPlans[p.id] = { id: p.id, title: p.title };

  const days = roleHas(member.role, "schedule:view") ? await scheduledDays(organizationId, projectId) : new Map<string, { number: number; date: string | null }>();
  const withDay = (s: Shot): ShotView => ({ ...shotView(s), scheduledDay: s.sceneBlockId ? (days.get(s.sceneBlockId) ?? null) : null });
  return { id: l.id, projectId: l.projectId, title: l.title, shots: shots.map(withDay), frames, floorPlans, scenes: await sceneOptions(organizationId, projectId), updatedAt: l.updatedAt };
}

export async function createShotList(userId: string, organizationId: string, projectId: string, input: unknown): Promise<ShotListView> {
  await authorize(userId, "shotlist:edit", organizationId);
  const data = parse(createListSchema, input);
  const id = await getSequelize().transaction(async (t) => {
    const p = await projectFor(organizationId, projectId, t);
    if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to add shot lists.");
    const l = await ShotList.create({ organizationId, projectId, title: data.title, createdBy: userId, updatedBy: userId }, { transaction: t });
    await Shot.create({ organizationId, shotListId: l.id, position: 1, updatedBy: userId }, { transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "shotlist.created", targetType: "project", targetId: projectId, metadata: { shotListId: l.id, title: l.title } }, t);
    return l.id;
  });
  return getShotList(userId, organizationId, projectId, id);
}

export async function updateShotList(userId: string, organizationId: string, projectId: string, listId: string, input: unknown): Promise<{ title: string }> {
  await authorize(userId, "shotlist:edit", organizationId);
  const data = parse(updateListSchema, input);
  return getSequelize().transaction(async (t) => {
    const l = await writableList(organizationId, projectId, listId, t);
    if (data.title !== undefined) l.title = data.title;
    await touch(l, userId, t);
    return { title: l.title };
  });
}

export async function deleteShotList(userId: string, organizationId: string, projectId: string, listId: string): Promise<void> {
  await authorize(userId, "shotlist:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    const l = await writableList(organizationId, projectId, listId, t);
    await l.destroy({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "shotlist.deleted", targetType: "project", targetId: projectId, metadata: { title: l.title } }, t);
  });
}

/** Everything a shot can be linked to in this project: storyboard frames and floor plans. */
export async function listLinkTargets(userId: string, organizationId: string, projectId: string): Promise<LinkTargets> {
  await authorize(userId, "shotlist:view", organizationId);
  await projectFor(organizationId, projectId);
  const boards = await Storyboard.findAll({ where: { organizationId, projectId }, order: [["updatedAt", "DESC"], ["id", "DESC"]], limit: 50 });
  const ids = boards.map((b) => b.id);
  const [seqs, frames, plans] = await Promise.all([
    ids.length ? StoryboardSequence.findAll({ where: { organizationId, storyboardId: { [Op.in]: ids } }, order: [["position", "ASC"]] }) : [],
    ids.length ? StoryboardFrame.findAll({ where: { organizationId, storyboardId: { [Op.in]: ids } }, order: [["position", "ASC"], ["id", "ASC"]], attributes: ["id", "storyboardId", "sequenceId", "position"], limit: 2000 }) : [],
    FloorPlan.findAll({ where: { organizationId, projectId }, order: [["updatedAt", "DESC"], ["id", "DESC"]], attributes: ["id", "title"], limit: 100 }),
  ]);
  return {
    storyboards: boards.map((b) => {
      const mySeqs = seqs.filter((s) => s.storyboardId === b.id);
      const mine = mySeqs.flatMap((s) => frames.filter((f) => f.sequenceId === s.id).map((f) => ({ id: f.id, label: `${s.title} · frame ${f.position}` })));
      return { id: b.id, title: b.title, frames: mine };
    }),
    floorPlans: plans.map((p) => ({ id: p.id, title: p.title })),
  };
}

// ------------------------------------------------------------------ shots

/** Add a shot: after `afterShotId` when given, otherwise at the end. */
export async function createShot(userId: string, organizationId: string, projectId: string, listId: string, input: unknown): Promise<ShotView> {
  await authorize(userId, "shotlist:edit", organizationId);
  const { afterShotId, ...fields } = parse(createShotSchema, input);
  return getSequelize().transaction(async (t) => {
    const l = await writableList(organizationId, projectId, listId, t);
    await budget(organizationId, l.id, t);
    let position = (await Shot.count({ where: { organizationId, shotListId: l.id }, transaction: t })) + 1;
    if (afterShotId) {
      const after = await shotFor(organizationId, l.id, afterShotId, t);
      await Shot.increment("position", { by: 1, where: { organizationId, shotListId: l.id, position: { [Op.gt]: after.position } }, transaction: t });
      position = after.position + 1;
    }
    const s = Shot.build({ organizationId, shotListId: l.id, position, updatedBy: userId });
    await applyPatch(organizationId, projectId, s, fields, t);
    await s.save({ transaction: t });
    await renumber(organizationId, l.id, t);
    await touch(l, userId, t);
    return shotView(await s.reload({ transaction: t }));
  });
}

export async function updateShot(userId: string, organizationId: string, projectId: string, listId: string, shotId: string, input: unknown): Promise<ShotView> {
  await authorize(userId, "shotlist:edit", organizationId);
  const data = parse(patchSchema, input);
  return getSequelize().transaction(async (t) => {
    const l = await writableList(organizationId, projectId, listId, t);
    const s = await shotFor(organizationId, l.id, shotId, t);
    await applyPatch(organizationId, projectId, s, data, t);
    s.updatedBy = userId;
    await s.save({ transaction: t });
    await touch(l, userId, t);
    return shotView(s);
  });
}

/** Change the same few fields on several shots at once (status, priority, shooting day, size, angle, movement). All or nothing. */
export async function bulkUpdateShots(userId: string, organizationId: string, projectId: string, listId: string, input: unknown): Promise<{ updated: number }> {
  await authorize(userId, "shotlist:edit", organizationId);
  const data = parse(bulkSchema, input);
  const ids = [...new Set(data.ids)];
  return getSequelize().transaction(async (t) => {
    const l = await writableList(organizationId, projectId, listId, t);
    const shots = ids.every(isUuid) ? await Shot.findAll({ where: { organizationId, shotListId: l.id, id: { [Op.in]: ids } }, transaction: t }) : [];
    if (shots.length !== ids.length) throw notFound("Shot");
    for (const s of shots) {
      await applyPatch(organizationId, projectId, s, data.patch, t);
      s.updatedBy = userId;
      await s.save({ transaction: t });
    }
    await touch(l, userId, t);
    return { updated: shots.length };
  });
}

/** Remove several shots; the rest are renumbered. A list always keeps at least one shot. */
export async function bulkDeleteShots(userId: string, organizationId: string, projectId: string, listId: string, input: unknown): Promise<{ deleted: number }> {
  await authorize(userId, "shotlist:edit", organizationId);
  const data = parse(bulkDeleteSchema, input);
  const ids = [...new Set(data.ids)];
  return getSequelize().transaction(async (t) => {
    const l = await writableList(organizationId, projectId, listId, t);
    const shots = ids.every(isUuid) ? await Shot.findAll({ where: { organizationId, shotListId: l.id, id: { [Op.in]: ids } }, transaction: t }) : [];
    if (shots.length !== ids.length) throw notFound("Shot");
    if ((await Shot.count({ where: { organizationId, shotListId: l.id }, transaction: t })) - shots.length < 1) throw new AppError("conflict", "A shot list needs at least one shot.");
    await Shot.destroy({ where: { organizationId, shotListId: l.id, id: { [Op.in]: ids } }, transaction: t });
    await renumber(organizationId, l.id, t);
    await touch(l, userId, t);
    return { deleted: shots.length };
  });
}

/** Copy a shot (everything but its status, which starts again at planned) right after the original. */
export async function duplicateShot(userId: string, organizationId: string, projectId: string, listId: string, shotId: string): Promise<ShotView> {
  await authorize(userId, "shotlist:edit", organizationId);
  return getSequelize().transaction(async (t) => {
    const l = await writableList(organizationId, projectId, listId, t);
    const src = await shotFor(organizationId, l.id, shotId, t);
    await budget(organizationId, l.id, t);
    await Shot.increment("position", { by: 1, where: { organizationId, shotListId: l.id, position: { [Op.gt]: src.position } }, transaction: t });
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = src.get({ plain: true });
    const copy = await Shot.create({ ...rest, position: src.position + 1, shotNumber: null, status: "planned", updatedBy: userId }, { transaction: t });
    await renumber(organizationId, l.id, t);
    await touch(l, userId, t);
    return shotView(await copy.reload({ transaction: t }));
  });
}

export async function deleteShot(userId: string, organizationId: string, projectId: string, listId: string, shotId: string): Promise<void> {
  await authorize(userId, "shotlist:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    const l = await writableList(organizationId, projectId, listId, t);
    const s = await shotFor(organizationId, l.id, shotId, t);
    if ((await Shot.count({ where: { organizationId, shotListId: l.id }, transaction: t })) <= 1) throw new AppError("conflict", "A shot list needs at least one shot.");
    await s.destroy({ transaction: t });
    await renumber(organizationId, l.id, t);
    await touch(l, userId, t);
  });
}

/** Set the order of every shot. The request must list each shot of the list exactly once. */
export async function reorderShots(userId: string, organizationId: string, projectId: string, listId: string, input: unknown): Promise<void> {
  await authorize(userId, "shotlist:edit", organizationId);
  const data = parse(orderSchema, input);
  await getSequelize().transaction(async (t) => {
    const l = await writableList(organizationId, projectId, listId, t);
    const rows = await Shot.findAll({ where: { organizationId, shotListId: l.id }, transaction: t });
    const same = data.ids.length === rows.length && new Set(data.ids).size === data.ids.length && rows.every((r) => data.ids.includes(r.id));
    if (!same) throw new AppError("validation", "The new order must list every shot once.");
    const by = new Map(rows.map((r) => [r.id, r]));
    for (let i = 0; i < data.ids.length; i++) {
      const r = by.get(data.ids[i]) as Shot;
      if (r.position !== i + 1) await r.update({ position: i + 1 }, { transaction: t });
    }
    await touch(l, userId, t);
  });
}

/**
 * Give a shot a storyboard frame of its own: a blank frame is added to the chosen storyboard (the most recent one when
 * none is named), placed in the sequence that matches the shot's scene when there is one, carrying the shot description.
 */
export async function createShotFrame(userId: string, organizationId: string, projectId: string, listId: string, shotId: string, input: unknown): Promise<{ frameId: string; storyboardId: string }> {
  await authorize(userId, "shotlist:edit", organizationId);
  await authorize(userId, "storyboard:edit", organizationId);
  const data = parse(makeFrameSchema, input ?? {});
  const shot = await (async () => {
    await projectFor(organizationId, projectId);
    const l = await listFor(organizationId, projectId, listId);
    return shotFor(organizationId, l.id, shotId);
  })();
  if (shot.frameId) throw new AppError("conflict", "This shot already has a storyboard frame.");
  let board: Storyboard | null;
  if (data.storyboardId) board = isUuid(data.storyboardId) ? await Storyboard.findOne({ where: { id: data.storyboardId, organizationId, projectId } }) : null;
  else board = await Storyboard.findOne({ where: { organizationId, projectId }, order: [["updatedAt", "DESC"], ["id", "DESC"]] });
  if (!board) throw new AppError(data.storyboardId ? "validation" : "conflict", data.storyboardId ? "That storyboard is not in this project." : "Create a storyboard first, then add frames for your shots.");
  const seqs = await StoryboardSequence.findAll({ where: { organizationId, storyboardId: board.id }, order: [["position", "ASC"]] });
  const seq = (shot.sceneScriptId && seqs.find((s) => s.sceneScriptId === shot.sceneScriptId && s.sceneBlockId === shot.sceneBlockId)) || seqs[seqs.length - 1];
  if (!seq) throw new AppError("conflict", "That storyboard has no sequence to add a frame to.");
  const frame = await createFrame(userId, organizationId, projectId, board.id, seq.id, null);
  await updateFrameMeta(userId, organizationId, projectId, board.id, frame.id, { description: shot.description, scene: link(shot.sceneScriptId, shot.sceneBlockId) });
  await updateShot(userId, organizationId, projectId, listId, shotId, { frameId: frame.id });
  return { frameId: frame.id, storyboardId: board.id };
}
