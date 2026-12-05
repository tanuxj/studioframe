import { z } from "zod";
import { Op, type Transaction } from "sequelize";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { recordAudit } from "@/server/audit/audit";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { Project } from "@/server/database/models/project";
import { Script } from "@/server/database/models/script";
import { BreakdownElement, BreakdownItem, BreakdownScene } from "@/server/database/models/breakdown";
import { validateScreenplay } from "../scripts/screenplay/model";
import { extractScenes, type SceneEntry } from "../scripts/screenplay/outline";
import { CATEGORY_KEYS, DEPARTMENTS, ELEMENT_STATUSES, SCENE_STATUSES, defaultDepartment, elementKey, type CategoryKey } from "./categories";
import { suggestBreakdown, type Suggestion } from "./suggest";

export type BreakdownScene_ = SceneEntry & { status: string; notes: string | null; itemCount: number };
export type ElementView = { id: string; category: string; name: string; department: string; status: string; notes: string | null; sceneCount: number };
export type ItemView = { id: string; sceneBlockId: string; elementId: string; quantity: number; notes: string | null };
/** What a script revision did to the breakdown. Nothing here is changed automatically. */
export type Impact = {
  /** Scenes that were deleted from the script but still have breakdown items. */
  orphaned: { sceneBlockId: string; sceneHeading: string; itemCount: number }[];
  /** Scenes whose heading was edited since the breakdown was last confirmed. */
  changed: { sceneBlockId: string; was: string; now: string; itemCount: number }[];
};
export type BreakdownView = { scriptId: string; scriptTitle: string; scenes: BreakdownScene_[]; elements: ElementView[]; items: ItemView[]; impact: Impact };

const MAX_ELEMENTS = 5000;
const MAX_ACCEPT = 500;

const nameSchema = z.string({ error: "Enter a name." }).trim().min(1, "Enter a name.").max(120, "Use at most 120 characters.");
const notesSchema = z.string().trim().max(2000, "Use at most 2000 characters.");
const categorySchema = z.enum(CATEGORY_KEYS as unknown as [string, ...string[]], { error: "Choose a category." });
const departmentSchema = z.enum(DEPARTMENTS as unknown as [string, ...string[]], { error: "Choose a department." });
const createElementSchema = z.object({
  category: categorySchema,
  name: nameSchema,
  department: departmentSchema.optional(),
  status: z.enum(ELEMENT_STATUSES).optional(),
  notes: notesSchema.optional(),
});
const updateElementSchema = z.object({
  name: nameSchema.optional(),
  category: categorySchema.optional(),
  department: departmentSchema.optional(),
  status: z.enum(ELEMENT_STATUSES).optional(),
  notes: notesSchema.nullable().optional(),
});
const addItemSchema = z.object({
  sceneBlockId: z.string().min(1).max(64),
  elementId: z.string(),
  quantity: z.number().int().min(1, "Quantity must be at least 1.").max(999, "Quantity must be at most 999.").optional(),
  notes: notesSchema.optional(),
});
const updateItemSchema = z.object({ quantity: z.number().int().min(1).max(999).optional(), notes: notesSchema.nullable().optional() });
const sceneStateSchema = z.object({ status: z.enum(SCENE_STATUSES).optional(), notes: notesSchema.nullable().optional() });
const acceptSchema = z.object({
  items: z.array(z.object({ sceneBlockId: z.string().min(1).max(64), category: categorySchema, name: nameSchema })).min(1, "Choose at least one suggestion.").max(MAX_ACCEPT, `Accept at most ${MAX_ACCEPT} at a time.`),
});

const notFound = (what = "Breakdown") => new AppError("not_found", `${what} not found.`);

async function projectFor(organizationId: string, projectId: string, t?: Transaction): Promise<Project> {
  if (!isUuid(projectId)) throw notFound("Project");
  const p = await Project.findOne({ where: { id: projectId, organizationId }, transaction: t });
  if (!p) throw notFound("Project");
  return p;
}

async function writableProject(organizationId: string, projectId: string, t: Transaction): Promise<Project> {
  const p = await projectFor(organizationId, projectId, t);
  if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to change its breakdown.");
  return p;
}

async function screenplayFor(organizationId: string, projectId: string, scriptId: string, t?: Transaction): Promise<{ script: Script; scenes: SceneEntry[] }> {
  if (!isUuid(scriptId)) throw notFound("Script");
  const script = await Script.findOne({ where: { id: scriptId, organizationId, projectId, kind: "screenplay" }, transaction: t });
  if (!script) throw notFound("Script");
  const parsed = validateScreenplay(script.content);
  if (!parsed.ok) throw new AppError("validation", "This screenplay cannot be read.");
  return { script, scenes: extractScenes(parsed.doc) };
}

async function elementFor(organizationId: string, projectId: string, elementId: string, t?: Transaction): Promise<BreakdownElement> {
  if (!isUuid(elementId)) throw notFound("Element");
  const e = await BreakdownElement.findOne({ where: { id: elementId, organizationId, projectId }, transaction: t });
  if (!e) throw notFound("Element");
  return e;
}

function isUnique(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { name?: string }).name === "SequelizeUniqueConstraintError";
}

// ------------------------------------------------------------------ read

export async function getBreakdown(userId: string, organizationId: string, projectId: string, scriptId: string): Promise<BreakdownView> {
  await authorize(userId, "breakdown:view", organizationId);
  await projectFor(organizationId, projectId);
  const { script, scenes } = await screenplayFor(organizationId, projectId, scriptId);
  const [elements, items, states] = await Promise.all([
    BreakdownElement.findAll({ where: { organizationId, projectId }, order: [["name", "ASC"], ["id", "ASC"]], limit: MAX_ELEMENTS }),
    BreakdownItem.findAll({ where: { organizationId, projectId, scriptId }, order: [["createdAt", "ASC"], ["id", "ASC"]] }),
    BreakdownScene.findAll({ where: { organizationId, scriptId } }),
  ]);
  const stateOf = new Map(states.map((s) => [s.sceneBlockId, s]));
  const perScene = new Map<string, number>();
  const perElement = new Map<string, number>();
  for (const i of items) {
    perScene.set(i.sceneBlockId, (perScene.get(i.sceneBlockId) ?? 0) + 1);
    perElement.set(i.elementId, (perElement.get(i.elementId) ?? 0) + 1);
  }
  const live = new Map(scenes.map((s) => [s.blockId, s]));
  const impact: Impact = { orphaned: [], changed: [] };
  const seen = new Set<string>();
  for (const i of items) {
    if (seen.has(i.sceneBlockId)) continue;
    seen.add(i.sceneBlockId);
    const s = live.get(i.sceneBlockId);
    const count = perScene.get(i.sceneBlockId) ?? 0;
    if (!s) impact.orphaned.push({ sceneBlockId: i.sceneBlockId, sceneHeading: i.sceneHeading, itemCount: count });
    else if (s.heading !== i.sceneHeading) impact.changed.push({ sceneBlockId: i.sceneBlockId, was: i.sceneHeading, now: s.heading, itemCount: count });
  }
  return {
    scriptId: script.id,
    scriptTitle: script.title,
    scenes: scenes.map((s) => ({ ...s, status: stateOf.get(s.blockId)?.status ?? "not_started", notes: stateOf.get(s.blockId)?.notes ?? null, itemCount: perScene.get(s.blockId) ?? 0 })),
    elements: elements.map((e) => ({ id: e.id, category: e.category, name: e.name, department: e.department, status: e.status, notes: e.notes, sceneCount: perElement.get(e.id) ?? 0 })),
    items: items.map((i) => ({ id: i.id, sceneBlockId: i.sceneBlockId, elementId: i.elementId, quantity: i.quantity, notes: i.notes })),
    impact,
  };
}

/** Proposed items for a screenplay, minus anything already in the breakdown. Read-only. */
export async function listSuggestions(userId: string, organizationId: string, projectId: string, scriptId: string): Promise<Suggestion[]> {
  await authorize(userId, "breakdown:view", organizationId);
  await projectFor(organizationId, projectId);
  const { script } = await screenplayFor(organizationId, projectId, scriptId);
  const doc = validateScreenplay(script.content);
  if (!doc.ok) return [];
  const items = await BreakdownItem.findAll({ where: { organizationId, projectId, scriptId }, include: [{ model: BreakdownElement, as: "element", required: true }] });
  const existing = new Set(items.map((i) => `${i.sceneBlockId}|${(i.get("element") as BreakdownElement).category}|${(i.get("element") as BreakdownElement).nameKey}`));
  return suggestBreakdown(doc.doc, existing);
}

// ------------------------------------------------------------------ elements

export async function createElement(userId: string, organizationId: string, projectId: string, input: unknown): Promise<ElementView> {
  await authorize(userId, "breakdown:edit", organizationId);
  const data = parse(createElementSchema, input);
  try {
    return await getSequelize().transaction(async (t) => {
      await writableProject(organizationId, projectId, t);
      if ((await BreakdownElement.count({ where: { organizationId, projectId }, transaction: t })) >= MAX_ELEMENTS) throw new AppError("validation", "This project has the maximum number of breakdown elements.");
      const category = data.category as CategoryKey;
      const e = await BreakdownElement.create(
        { organizationId, projectId, category, name: data.name, nameKey: elementKey(data.name), department: data.department ?? defaultDepartment(category), status: data.status ?? "needed", notes: data.notes || null, createdBy: userId, updatedBy: userId },
        { transaction: t },
      );
      await recordAudit({ organizationId, actorUserId: userId, action: "breakdown.element_created", targetType: "project", targetId: projectId, metadata: { elementId: e.id, name: e.name, category } }, t);
      return elementView(e, 0);
    });
  } catch (e) {
    if (isUnique(e)) throw new AppError("conflict", "That element already exists in this category.", { name: "That element already exists in this category." });
    throw e;
  }
}

export async function updateElement(userId: string, organizationId: string, projectId: string, elementId: string, input: unknown): Promise<ElementView> {
  await authorize(userId, "breakdown:edit", organizationId);
  const data = parse(updateElementSchema, input);
  try {
    return await getSequelize().transaction(async (t) => {
      await writableProject(organizationId, projectId, t);
      const e = await elementFor(organizationId, projectId, elementId, t);
      if (data.name !== undefined) {
        e.name = data.name;
        e.nameKey = elementKey(data.name);
      }
      if (data.category !== undefined) e.category = data.category;
      if (data.department !== undefined) e.department = data.department;
      if (data.status !== undefined) e.status = data.status;
      if (data.notes !== undefined) e.notes = data.notes || null;
      e.updatedBy = userId;
      await e.save({ transaction: t });
      await recordAudit({ organizationId, actorUserId: userId, action: "breakdown.element_updated", targetType: "project", targetId: projectId, metadata: { elementId: e.id, name: e.name } }, t);
      return elementView(e, await BreakdownItem.count({ where: { elementId: e.id, organizationId }, transaction: t }));
    });
  } catch (e) {
    if (isUnique(e)) throw new AppError("conflict", "That element already exists in this category.", { name: "That element already exists in this category." });
    throw e;
  }
}

export async function deleteElement(userId: string, organizationId: string, projectId: string, elementId: string): Promise<void> {
  await authorize(userId, "breakdown:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    await writableProject(organizationId, projectId, t);
    const e = await elementFor(organizationId, projectId, elementId, t);
    await e.destroy({ transaction: t }); // its scene items go with it (cascade)
    await recordAudit({ organizationId, actorUserId: userId, action: "breakdown.element_deleted", targetType: "project", targetId: projectId, metadata: { name: e.name, category: e.category } }, t);
  });
}

const mergeSchema = z.object({ fromId: z.string(), intoId: z.string() });
const bulkSchema = z
  .object({
    ids: z.array(z.string()).min(1, "Choose at least one element.").max(200, "Change at most 200 elements at a time."),
    department: departmentSchema.optional(),
    status: z.enum(ELEMENT_STATUSES).optional(),
  })
  .refine((v) => v.department !== undefined || v.status !== undefined, { message: "Choose a department or a status." });

/** Fold a duplicate element into another of the same category. Its scene items move across; where both were already in a scene the quantities add up. */
export async function mergeElements(userId: string, organizationId: string, projectId: string, input: unknown): Promise<{ moved: number; merged: ElementView }> {
  await authorize(userId, "breakdown:edit", organizationId);
  const data = parse(mergeSchema, input);
  if (data.fromId === data.intoId) throw new AppError("validation", "Choose two different elements.");
  return getSequelize().transaction(async (t) => {
    await writableProject(organizationId, projectId, t);
    const from = await elementFor(organizationId, projectId, data.fromId, t);
    const into = await elementFor(organizationId, projectId, data.intoId, t);
    if (from.category !== into.category) throw new AppError("validation", "Only elements in the same category can be merged.");
    const mine = await BreakdownItem.findAll({ where: { organizationId, projectId, elementId: from.id }, transaction: t });
    const theirs = await BreakdownItem.findAll({ where: { organizationId, projectId, elementId: into.id }, transaction: t });
    const at = new Map(theirs.map((i) => [`${i.scriptId}|${i.sceneBlockId}`, i]));
    let moved = 0;
    for (const i of mine) {
      const same = at.get(`${i.scriptId}|${i.sceneBlockId}`);
      if (same) {
        same.quantity = Math.min(999, same.quantity + i.quantity);
        if (i.notes) same.notes = [same.notes, i.notes].filter(Boolean).join(" / ").slice(0, 2000);
        await same.save({ transaction: t });
        await i.destroy({ transaction: t });
      } else {
        i.elementId = into.id;
        await i.save({ transaction: t });
      }
      moved++;
    }
    if (from.notes) into.notes = [into.notes, from.notes].filter(Boolean).join(" / ").slice(0, 2000);
    into.updatedBy = userId;
    await into.save({ transaction: t });
    await from.destroy({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "breakdown.elements_merged", targetType: "project", targetId: projectId, metadata: { from: from.name, into: into.name, category: into.category, moved } }, t);
    return { moved, merged: elementView(into, await BreakdownItem.count({ where: { elementId: into.id, organizationId }, transaction: t })) };
  });
}

/** Set the owning department and/or status of several elements at once. */
export async function bulkUpdateElements(userId: string, organizationId: string, projectId: string, input: unknown): Promise<{ updated: number }> {
  await authorize(userId, "breakdown:edit", organizationId);
  const data = parse(bulkSchema, input);
  const ids = [...new Set(data.ids)];
  if (!ids.every(isUuid)) throw notFound("Element");
  return getSequelize().transaction(async (t) => {
    await writableProject(organizationId, projectId, t);
    const found = await BreakdownElement.findAll({ where: { organizationId, projectId, id: { [Op.in]: ids } }, transaction: t });
    if (found.length !== ids.length) throw notFound("Element");
    const patch: { department?: string; status?: string; updatedBy: string } = { updatedBy: userId };
    if (data.department !== undefined) patch.department = data.department;
    if (data.status !== undefined) patch.status = data.status;
    await BreakdownElement.update(patch, { where: { organizationId, projectId, id: { [Op.in]: ids } }, transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "breakdown.elements_bulk_updated", targetType: "project", targetId: projectId, metadata: { count: ids.length, department: data.department, status: data.status } }, t);
    return { updated: ids.length };
  });
}

const elementView = (e: BreakdownElement, sceneCount: number): ElementView => ({ id: e.id, category: e.category, name: e.name, department: e.department, status: e.status, notes: e.notes, sceneCount });

// ------------------------------------------------------------------ scene items

export async function addItem(userId: string, organizationId: string, projectId: string, scriptId: string, input: unknown): Promise<ItemView> {
  await authorize(userId, "breakdown:edit", organizationId);
  const data = parse(addItemSchema, input);
  try {
    return await getSequelize().transaction(async (t) => {
      await writableProject(organizationId, projectId, t);
      const { scenes } = await screenplayFor(organizationId, projectId, scriptId, t);
      const scene = scenes.find((s) => s.blockId === data.sceneBlockId);
      if (!scene) throw new AppError("validation", "That scene is not in the script.");
      await elementFor(organizationId, projectId, data.elementId, t);
      const i = await BreakdownItem.create(
        { organizationId, projectId, scriptId, sceneBlockId: scene.blockId, sceneHeading: scene.heading, elementId: data.elementId, quantity: data.quantity ?? 1, notes: data.notes || null, createdBy: userId },
        { transaction: t },
      );
      return itemView(i);
    });
  } catch (e) {
    if (isUnique(e)) throw new AppError("conflict", "That element is already in this scene.");
    throw e;
  }
}

export async function updateItem(userId: string, organizationId: string, projectId: string, itemId: string, input: unknown): Promise<ItemView> {
  await authorize(userId, "breakdown:edit", organizationId);
  const data = parse(updateItemSchema, input);
  return getSequelize().transaction(async (t) => {
    await writableProject(organizationId, projectId, t);
    const i = await itemFor(organizationId, projectId, itemId, t);
    if (data.quantity !== undefined) i.quantity = data.quantity;
    if (data.notes !== undefined) i.notes = data.notes || null;
    await i.save({ transaction: t });
    return itemView(i);
  });
}

export async function removeItem(userId: string, organizationId: string, projectId: string, itemId: string): Promise<void> {
  await authorize(userId, "breakdown:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    await writableProject(organizationId, projectId, t);
    await (await itemFor(organizationId, projectId, itemId, t)).destroy({ transaction: t });
  });
}

async function itemFor(organizationId: string, projectId: string, itemId: string, t: Transaction): Promise<BreakdownItem> {
  if (!isUuid(itemId)) throw notFound("Item");
  const i = await BreakdownItem.findOne({ where: { id: itemId, organizationId, projectId }, transaction: t });
  if (!i) throw notFound("Item");
  return i;
}
const itemView = (i: BreakdownItem): ItemView => ({ id: i.id, sceneBlockId: i.sceneBlockId, elementId: i.elementId, quantity: i.quantity, notes: i.notes });

/** Scene-level status and production notes. */
export async function setSceneState(userId: string, organizationId: string, projectId: string, scriptId: string, sceneBlockId: string, input: unknown): Promise<{ status: string; notes: string | null }> {
  await authorize(userId, "breakdown:edit", organizationId);
  const data = parse(sceneStateSchema, input);
  return getSequelize().transaction(async (t) => {
    await writableProject(organizationId, projectId, t);
    const { scenes } = await screenplayFor(organizationId, projectId, scriptId, t);
    if (!scenes.some((s) => s.blockId === sceneBlockId)) throw new AppError("validation", "That scene is not in the script.");
    const [row] = await BreakdownScene.findOrCreate({ where: { organizationId, scriptId, sceneBlockId }, defaults: { organizationId, projectId, scriptId, sceneBlockId, updatedBy: userId }, transaction: t });
    if (data.status !== undefined) row.status = data.status;
    if (data.notes !== undefined) row.notes = data.notes || null;
    row.updatedBy = userId;
    await row.save({ transaction: t });
    return { status: row.status, notes: row.notes };
  });
}

// ------------------------------------------------------------------ suggestions

/**
 * Accept reviewed suggestions: find or create each element, then attach it to its scene. Idempotent; the scene must
 * exist in the script right now. Returns how many scene items were added.
 */
export async function acceptSuggestions(userId: string, organizationId: string, projectId: string, scriptId: string, input: unknown): Promise<{ added: number; elementsCreated: number }> {
  await authorize(userId, "breakdown:edit", organizationId);
  const data = parse(acceptSchema, input);
  return getSequelize().transaction(async (t) => {
    await writableProject(organizationId, projectId, t);
    const { scenes } = await screenplayFor(organizationId, projectId, scriptId, t);
    const byId = new Map(scenes.map((s) => [s.blockId, s]));
    let added = 0;
    let elementsCreated = 0;
    for (const it of data.items) {
      const scene = byId.get(it.sceneBlockId);
      if (!scene) throw new AppError("validation", "A suggested scene is no longer in the script.");
      const category = it.category as CategoryKey;
      const [element, created] = await BreakdownElement.findOrCreate({
        where: { organizationId, projectId, category, nameKey: elementKey(it.name) },
        defaults: { organizationId, projectId, category, name: it.name, nameKey: elementKey(it.name), department: defaultDepartment(category), createdBy: userId, updatedBy: userId },
        transaction: t,
      });
      if (created) elementsCreated++;
      const [, madeItem] = await BreakdownItem.findOrCreate({
        where: { organizationId, scriptId, sceneBlockId: scene.blockId, elementId: element.id },
        defaults: { organizationId, projectId, scriptId, sceneBlockId: scene.blockId, sceneHeading: scene.heading, elementId: element.id, createdBy: userId },
        transaction: t,
      });
      if (madeItem) added++;
    }
    await recordAudit({ organizationId, actorUserId: userId, action: "breakdown.suggestions_accepted", targetType: "project", targetId: projectId, metadata: { scriptId, added, elementsCreated } }, t);
    return { added, elementsCreated };
  });
}

// ------------------------------------------------------------------ script revision impact

const resolveSchema = z.object({
  action: z.enum(["confirm", "move", "discard"]),
  sceneBlockId: z.string().min(1).max(64),
  toSceneBlockId: z.string().min(1).max(64).optional(),
});

/**
 * Settle what a script revision did, one scene at a time, only when the user asks:
 * - confirm: the edited heading is fine, remember it as the new baseline.
 * - move: a deleted scene's items go to another scene (items already there are kept, duplicates dropped).
 * - discard: a deleted scene's items are removed.
 */
export async function resolveImpact(userId: string, organizationId: string, projectId: string, scriptId: string, input: unknown): Promise<{ affected: number }> {
  await authorize(userId, "breakdown:edit", organizationId);
  const data = parse(resolveSchema, input);
  return getSequelize().transaction(async (t) => {
    await writableProject(organizationId, projectId, t);
    const { scenes } = await screenplayFor(organizationId, projectId, scriptId, t);
    const live = new Map(scenes.map((s) => [s.blockId, s]));
    const items = await BreakdownItem.findAll({ where: { organizationId, projectId, scriptId, sceneBlockId: data.sceneBlockId }, transaction: t });
    if (items.length === 0) return { affected: 0 };
    if (data.action === "confirm") {
      const s = live.get(data.sceneBlockId);
      if (!s) throw new AppError("validation", "That scene is no longer in the script.");
      for (const i of items) await i.update({ sceneHeading: s.heading }, { transaction: t });
      return { affected: items.length };
    }
    if (live.has(data.sceneBlockId)) throw new AppError("validation", "That scene still exists in the script.");
    if (data.action === "discard") {
      await BreakdownItem.destroy({ where: { id: { [Op.in]: items.map((i) => i.id) } }, transaction: t });
      await BreakdownScene.destroy({ where: { scriptId, sceneBlockId: data.sceneBlockId }, transaction: t });
      return { affected: items.length };
    }
    const target = data.toSceneBlockId ? live.get(data.toSceneBlockId) : undefined;
    if (!target) throw new AppError("validation", "Choose a scene that exists in the script.");
    const there = new Set((await BreakdownItem.findAll({ where: { organizationId, scriptId, sceneBlockId: target.blockId }, transaction: t })).map((i) => i.elementId));
    for (const i of items) {
      if (there.has(i.elementId)) await i.destroy({ transaction: t });
      else await i.update({ sceneBlockId: target.blockId, sceneHeading: target.heading }, { transaction: t });
    }
    await BreakdownScene.destroy({ where: { scriptId, sceneBlockId: data.sceneBlockId }, transaction: t });
    return { affected: items.length };
  });
}
