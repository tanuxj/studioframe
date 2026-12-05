import { z } from "zod";
import { Op, type Transaction } from "sequelize";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { recordAudit } from "@/server/audit/audit";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { Project } from "@/server/database/models/project";
import { Script } from "@/server/database/models/script";
import { MediaAsset } from "@/server/database/models/media";
import { Storyboard, StoryboardFrame, StoryboardSequence } from "@/server/database/models/storyboard";
import { ASPECT_RATIOS, emptyDrawing, imageAssetIds, validateDrawing, type AspectKey, type DrawingDoc } from "../drawing/model";
import { validateScreenplay } from "../scripts/screenplay/model";
import { extractScenes } from "../scripts/screenplay/outline";

export const MAX_FRAMES = 300;
export const MAX_SEQUENCES = 60;
export const MAX_DRAWING_BYTES = 1_500_000;

export type StoryboardSummary = { id: string; projectId: string; title: string; aspect: AspectKey; frameCount: number; updatedAt: Date };
export type SceneLink = { scriptId: string; sceneBlockId: string } | null;
export type SequenceView = { id: string; title: string; position: number; scene: SceneLink };
export type FrameView = { id: string; sequenceId: string; position: number; description: string | null; shotNote: string | null; scene: SceneLink; drawing: DrawingDoc; version: number; updatedAt: Date };
export type StoryboardView = { id: string; projectId: string; title: string; aspect: AspectKey; sequences: SequenceView[]; frames: FrameView[]; updatedAt: Date };

const ASPECTS = ASPECT_RATIOS.map((a) => a.key) as unknown as [AspectKey, ...AspectKey[]];
const titleSchema = z.string({ error: "Enter a title." }).trim().min(1, "Enter a title.").max(120, "Use at most 120 characters.");
const textSchema = z.string().trim().max(2000, "Use at most 2000 characters.");
const sceneSchema = z.object({ scriptId: z.string(), sceneBlockId: z.string().min(1).max(64) }).nullable();
const createSchema = z.object({ title: titleSchema, aspect: z.enum(ASPECTS, { error: "Choose an aspect ratio." }) });
const updateSchema = z.object({ title: titleSchema.optional(), aspect: z.enum(ASPECTS).optional() });
const sequenceSchema = z.object({ title: titleSchema.optional(), scene: sceneSchema.optional() });
const frameMetaSchema = z.object({ description: textSchema.nullable().optional(), shotNote: textSchema.nullable().optional(), scene: sceneSchema.optional() });
const saveSchema = z.object({ baseVersion: z.number({ error: "Missing version." }).int().positive(), drawing: z.unknown() });
const reorderSchema = z.object({ sequences: z.array(z.object({ id: z.string(), frameIds: z.array(z.string()) })).min(1).max(MAX_SEQUENCES) });

const notFound = (what = "Storyboard") => new AppError("not_found", `${what} not found.`);
const asAspect = (s: string) => s as AspectKey;
const link = (scriptId: string | null, sceneBlockId: string | null): SceneLink => (scriptId && sceneBlockId ? { scriptId, sceneBlockId } : null);

async function projectFor(organizationId: string, projectId: string, t?: Transaction): Promise<Project> {
  if (!isUuid(projectId)) throw notFound("Project");
  const p = await Project.findOne({ where: { id: projectId, organizationId }, transaction: t });
  if (!p) throw notFound("Project");
  return p;
}

async function boardFor(organizationId: string, projectId: string, storyboardId: string, t?: Transaction, lock = false): Promise<Storyboard> {
  if (!isUuid(storyboardId)) throw notFound();
  const b = await Storyboard.findOne({ where: { id: storyboardId, organizationId, projectId }, transaction: t, lock: lock && t ? { level: t.LOCK.UPDATE, of: Storyboard } : undefined });
  if (!b) throw notFound();
  return b;
}

/** Edits need a live project; the storyboard row is locked so position renumbering and counts stay consistent. */
async function writableBoard(organizationId: string, projectId: string, storyboardId: string, t: Transaction): Promise<Storyboard> {
  const p = await projectFor(organizationId, projectId, t);
  if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to change its storyboards.");
  return boardFor(organizationId, projectId, storyboardId, t, true);
}

async function sequenceFor(organizationId: string, storyboardId: string, sequenceId: string, t?: Transaction): Promise<StoryboardSequence> {
  if (!isUuid(sequenceId)) throw notFound("Sequence");
  const s = await StoryboardSequence.findOne({ where: { id: sequenceId, organizationId, storyboardId }, transaction: t });
  if (!s) throw notFound("Sequence");
  return s;
}

async function frameFor(organizationId: string, storyboardId: string, frameId: string, t?: Transaction): Promise<StoryboardFrame> {
  if (!isUuid(frameId)) throw notFound("Frame");
  const f = await StoryboardFrame.findOne({ where: { id: frameId, organizationId, storyboardId }, transaction: t });
  if (!f) throw notFound("Frame");
  return f;
}

/** A scene link must point at a scene that exists in a screenplay of this project right now. */
export async function checkScene(organizationId: string, projectId: string, scene: SceneLink | undefined, t: Transaction): Promise<void> {
  if (!scene) return;
  if (!isUuid(scene.scriptId)) throw new AppError("validation", "That scene is not in this project.");
  const script = await Script.findOne({ where: { id: scene.scriptId, organizationId, projectId, kind: "screenplay" }, transaction: t });
  const parsed = script ? validateScreenplay(script.content) : null;
  if (!parsed || !parsed.ok || !extractScenes(parsed.doc).some((s) => s.blockId === scene.sceneBlockId)) throw new AppError("validation", "That scene is not in this project.");
}

/** Every image on the canvas must be a live image upload belonging to this organization. */
async function checkImages(organizationId: string, doc: DrawingDoc, t: Transaction): Promise<void> {
  const ids = imageAssetIds(doc);
  if (ids.length === 0) return;
  if (ids.some((i) => !isUuid(i))) throw new AppError("validation", "A reference image is not available.");
  const found = await MediaAsset.findAll({ where: { organizationId, id: { [Op.in]: ids }, deletedAt: null, contentType: { [Op.like]: "image/%" } }, transaction: t });
  if (found.length !== ids.length) throw new AppError("validation", "A reference image is not available.");
}

function checkDrawing(input: unknown, aspect: AspectKey): DrawingDoc {
  const r = validateDrawing(input, { aspect });
  if (!r.ok) throw new AppError("validation", r.error);
  if (JSON.stringify(r.doc).length > MAX_DRAWING_BYTES) throw new AppError("validation", "This frame is too complex to save. Remove some strokes.");
  return r.doc;
}

const seqView = (s: StoryboardSequence): SequenceView => ({ id: s.id, title: s.title, position: s.position, scene: link(s.sceneScriptId, s.sceneBlockId) });
const frameView = (f: StoryboardFrame): FrameView => ({ id: f.id, sequenceId: f.sequenceId, position: f.position, description: f.description, shotNote: f.shotNote, scene: link(f.sceneScriptId, f.sceneBlockId), drawing: f.drawing as DrawingDoc, version: f.version, updatedAt: f.updatedAt });

async function touch(b: Storyboard, userId: string, t: Transaction) {
  b.updatedBy = userId;
  b.changed("updatedAt", true);
  await b.save({ transaction: t });
}

// ------------------------------------------------------------------ boards

export async function listStoryboards(userId: string, organizationId: string, projectId: string): Promise<StoryboardSummary[]> {
  await authorize(userId, "storyboard:view", organizationId);
  await projectFor(organizationId, projectId);
  const boards = await Storyboard.findAll({ where: { organizationId, projectId }, order: [["updatedAt", "DESC"], ["id", "DESC"]], limit: 100 });
  const counts = await StoryboardFrame.count({ where: { organizationId, storyboardId: { [Op.in]: boards.map((b) => b.id) } }, group: ["storyboardId"] });
  const by = new Map((counts as unknown as { storyboardId: string; count: string | number }[]).map((c) => [c.storyboardId, Number(c.count)]));
  return boards.map((b) => ({ id: b.id, projectId: b.projectId, title: b.title, aspect: asAspect(b.aspect), frameCount: by.get(b.id) ?? 0, updatedAt: b.updatedAt }));
}

export async function getStoryboard(userId: string, organizationId: string, projectId: string, storyboardId: string): Promise<StoryboardView> {
  await authorize(userId, "storyboard:view", organizationId);
  await projectFor(organizationId, projectId);
  const b = await boardFor(organizationId, projectId, storyboardId);
  const [seqs, frames] = await Promise.all([
    StoryboardSequence.findAll({ where: { organizationId, storyboardId }, order: [["position", "ASC"], ["id", "ASC"]] }),
    StoryboardFrame.findAll({ where: { organizationId, storyboardId }, order: [["position", "ASC"], ["id", "ASC"]], limit: MAX_FRAMES }),
  ]);
  return { id: b.id, projectId: b.projectId, title: b.title, aspect: asAspect(b.aspect), sequences: seqs.map(seqView), frames: frames.map(frameView), updatedAt: b.updatedAt };
}

/** A new storyboard starts with one sequence holding one blank frame, so there is something to draw on at once. */
export async function createStoryboard(userId: string, organizationId: string, projectId: string, input: unknown): Promise<StoryboardView> {
  await authorize(userId, "storyboard:edit", organizationId);
  const data = parse(createSchema, input);
  const id = await getSequelize().transaction(async (t) => {
    const p = await projectFor(organizationId, projectId, t);
    if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to add storyboards.");
    const b = await Storyboard.create({ organizationId, projectId, title: data.title, aspect: data.aspect, createdBy: userId, updatedBy: userId }, { transaction: t });
    const seq = await StoryboardSequence.create({ organizationId, storyboardId: b.id, title: "Sequence 1", position: 1 }, { transaction: t });
    await StoryboardFrame.create({ organizationId, storyboardId: b.id, sequenceId: seq.id, position: 1, drawing: emptyDrawing(data.aspect), updatedBy: userId }, { transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "storyboard.created", targetType: "project", targetId: projectId, metadata: { storyboardId: b.id, title: b.title } }, t);
    return b.id;
  });
  return getStoryboard(userId, organizationId, projectId, id);
}

export async function updateStoryboard(userId: string, organizationId: string, projectId: string, storyboardId: string, input: unknown): Promise<{ title: string; aspect: AspectKey }> {
  await authorize(userId, "storyboard:edit", organizationId);
  const data = parse(updateSchema, input);
  return getSequelize().transaction(async (t) => {
    const b = await writableBoard(organizationId, projectId, storyboardId, t);
    if (data.aspect && data.aspect !== b.aspect) {
      // Drawings are in the canvas's coordinates: only an untouched board can change shape.
      const frames = await StoryboardFrame.findAll({ where: { organizationId, storyboardId }, transaction: t });
      if (frames.some((f) => (f.drawing as DrawingDoc).shapes.length > 0)) throw new AppError("conflict", "The aspect ratio cannot change once frames have drawings.");
      for (const f of frames) await f.update({ drawing: emptyDrawing(data.aspect), version: f.version + 1 }, { transaction: t });
      b.aspect = data.aspect;
    }
    if (data.title !== undefined) b.title = data.title;
    await touch(b, userId, t);
    return { title: b.title, aspect: asAspect(b.aspect) };
  });
}

export async function deleteStoryboard(userId: string, organizationId: string, projectId: string, storyboardId: string): Promise<void> {
  await authorize(userId, "storyboard:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    const b = await writableBoard(organizationId, projectId, storyboardId, t);
    await b.destroy({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "storyboard.deleted", targetType: "project", targetId: projectId, metadata: { title: b.title } }, t);
  });
}

// ------------------------------------------------------------------ sequences

export async function createSequence(userId: string, organizationId: string, projectId: string, storyboardId: string, input: unknown): Promise<SequenceView> {
  await authorize(userId, "storyboard:edit", organizationId);
  const data = parse(z.object({ title: titleSchema.optional(), scene: sceneSchema.optional() }), input);
  return getSequelize().transaction(async (t) => {
    const b = await writableBoard(organizationId, projectId, storyboardId, t);
    const count = await StoryboardSequence.count({ where: { organizationId, storyboardId }, transaction: t });
    if (count >= MAX_SEQUENCES) throw new AppError("validation", "This storyboard has the maximum number of sequences.");
    await checkScene(organizationId, projectId, data.scene, t);
    const s = await StoryboardSequence.create(
      { organizationId, storyboardId, title: data.title ?? `Sequence ${count + 1}`, position: count + 1, sceneScriptId: data.scene?.scriptId ?? null, sceneBlockId: data.scene?.sceneBlockId ?? null },
      { transaction: t },
    );
    await StoryboardFrame.create({ organizationId, storyboardId, sequenceId: s.id, position: 1, drawing: emptyDrawing(asAspect(b.aspect)), updatedBy: userId }, { transaction: t });
    await touch(b, userId, t);
    return seqView(s);
  });
}

export async function updateSequence(userId: string, organizationId: string, projectId: string, storyboardId: string, sequenceId: string, input: unknown): Promise<SequenceView> {
  await authorize(userId, "storyboard:edit", organizationId);
  const data = parse(sequenceSchema, input);
  return getSequelize().transaction(async (t) => {
    const b = await writableBoard(organizationId, projectId, storyboardId, t);
    const s = await sequenceFor(organizationId, storyboardId, sequenceId, t);
    if (data.title !== undefined) s.title = data.title;
    if (data.scene !== undefined) {
      await checkScene(organizationId, projectId, data.scene, t);
      s.sceneScriptId = data.scene?.scriptId ?? null;
      s.sceneBlockId = data.scene?.sceneBlockId ?? null;
    }
    await s.save({ transaction: t });
    await touch(b, userId, t);
    return seqView(s);
  });
}

export async function deleteSequence(userId: string, organizationId: string, projectId: string, storyboardId: string, sequenceId: string): Promise<void> {
  await authorize(userId, "storyboard:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    const b = await writableBoard(organizationId, projectId, storyboardId, t);
    const s = await sequenceFor(organizationId, storyboardId, sequenceId, t);
    if ((await StoryboardSequence.count({ where: { organizationId, storyboardId }, transaction: t })) <= 1) throw new AppError("conflict", "A storyboard needs at least one sequence.");
    await s.destroy({ transaction: t }); // its frames go with it
    const rest = await StoryboardSequence.findAll({ where: { organizationId, storyboardId }, order: [["position", "ASC"]], transaction: t });
    for (let i = 0; i < rest.length; i++) if (rest[i].position !== i + 1) await rest[i].update({ position: i + 1 }, { transaction: t });
    await touch(b, userId, t);
  });
}

// ------------------------------------------------------------------ frames

async function renumber(organizationId: string, sequenceId: string, t: Transaction) {
  const frames = await StoryboardFrame.findAll({ where: { organizationId, sequenceId }, order: [["position", "ASC"], ["createdAt", "ASC"], ["id", "ASC"]], transaction: t });
  for (let i = 0; i < frames.length; i++) if (frames[i].position !== i + 1) await frames[i].update({ position: i + 1 }, { transaction: t });
}

/** Make room right after `position` in a sequence (later frames move down one) and return the free slot. */
async function openSlotAfter(organizationId: string, sequenceId: string, position: number, t: Transaction): Promise<number> {
  await StoryboardFrame.increment("position", { by: 1, where: { organizationId, sequenceId, position: { [Op.gt]: position } }, transaction: t });
  return position + 1;
}

async function frameBudget(organizationId: string, storyboardId: string, t: Transaction) {
  if ((await StoryboardFrame.count({ where: { organizationId, storyboardId }, transaction: t })) >= MAX_FRAMES) throw new AppError("validation", "This storyboard has the maximum number of frames.");
}

/** Add a blank frame to a sequence: after `afterFrameId` when given, otherwise at the end. */
export async function createFrame(userId: string, organizationId: string, projectId: string, storyboardId: string, sequenceId: string, afterFrameId?: string | null): Promise<FrameView> {
  await authorize(userId, "storyboard:edit", organizationId);
  return getSequelize().transaction(async (t) => {
    const b = await writableBoard(organizationId, projectId, storyboardId, t);
    await sequenceFor(organizationId, storyboardId, sequenceId, t);
    await frameBudget(organizationId, storyboardId, t);
    let position = (await StoryboardFrame.count({ where: { organizationId, sequenceId }, transaction: t })) + 1;
    if (afterFrameId) {
      const after = await frameFor(organizationId, storyboardId, afterFrameId, t);
      if (after.sequenceId !== sequenceId) throw new AppError("validation", "That frame is in another sequence.");
      position = await openSlotAfter(organizationId, sequenceId, after.position, t);
    }
    const f = await StoryboardFrame.create({ organizationId, storyboardId, sequenceId, position, drawing: emptyDrawing(asAspect(b.aspect)), updatedBy: userId }, { transaction: t });
    await renumber(organizationId, sequenceId, t);
    await touch(b, userId, t);
    return frameView(await f.reload({ transaction: t }));
  });
}

/** Copy a frame (drawing, description, notes, scene link) right after the original. */
export async function duplicateFrame(userId: string, organizationId: string, projectId: string, storyboardId: string, frameId: string): Promise<FrameView> {
  await authorize(userId, "storyboard:edit", organizationId);
  return getSequelize().transaction(async (t) => {
    const b = await writableBoard(organizationId, projectId, storyboardId, t);
    const src = await frameFor(organizationId, storyboardId, frameId, t);
    await frameBudget(organizationId, storyboardId, t);
    const slot = await openSlotAfter(organizationId, src.sequenceId, src.position, t);
    const f = await StoryboardFrame.create(
      { organizationId, storyboardId, sequenceId: src.sequenceId, position: slot, description: src.description, shotNote: src.shotNote, sceneScriptId: src.sceneScriptId, sceneBlockId: src.sceneBlockId, drawing: src.drawing, updatedBy: userId },
      { transaction: t },
    );
    await renumber(organizationId, src.sequenceId, t);
    await touch(b, userId, t);
    return frameView(await f.reload({ transaction: t }));
  });
}

export async function updateFrameMeta(userId: string, organizationId: string, projectId: string, storyboardId: string, frameId: string, input: unknown): Promise<FrameView> {
  await authorize(userId, "storyboard:edit", organizationId);
  const data = parse(frameMetaSchema, input);
  return getSequelize().transaction(async (t) => {
    const b = await writableBoard(organizationId, projectId, storyboardId, t);
    const f = await frameFor(organizationId, storyboardId, frameId, t);
    if (data.description !== undefined) f.description = data.description || null;
    if (data.shotNote !== undefined) f.shotNote = data.shotNote || null;
    if (data.scene !== undefined) {
      await checkScene(organizationId, projectId, data.scene, t);
      f.sceneScriptId = data.scene?.scriptId ?? null;
      f.sceneBlockId = data.scene?.sceneBlockId ?? null;
    }
    f.updatedBy = userId;
    await f.save({ transaction: t });
    await touch(b, userId, t);
    return frameView(f);
  });
}

/**
 * Save a frame's drawing. Optimistic concurrency per frame: a save based on an older version is refused (409) so two
 * people never silently overwrite each other. An identical drawing does not bump the version.
 */
export async function saveFrameDrawing(userId: string, organizationId: string, projectId: string, storyboardId: string, frameId: string, input: unknown): Promise<{ version: number; updatedAt: Date }> {
  await authorize(userId, "storyboard:edit", organizationId);
  const data = parse(saveSchema, input);
  return getSequelize().transaction(async (t) => {
    const b = await writableBoard(organizationId, projectId, storyboardId, t);
    const f = await StoryboardFrame.findOne({ where: { id: isUuid(frameId) ? frameId : "00000000-0000-0000-0000-000000000000", organizationId, storyboardId }, transaction: t, lock: { level: t.LOCK.UPDATE, of: StoryboardFrame } });
    if (!f) throw notFound("Frame");
    const doc = checkDrawing(data.drawing, asAspect(b.aspect));
    await checkImages(organizationId, doc, t);
    if (data.baseVersion !== f.version) throw new AppError("conflict", "Someone else changed this frame. Reload it to continue.");
    if (JSON.stringify(f.drawing) === JSON.stringify(doc)) return { version: f.version, updatedAt: f.updatedAt };
    f.drawing = doc;
    f.version += 1;
    f.updatedBy = userId;
    await f.save({ transaction: t });
    await touch(b, userId, t);
    return { version: f.version, updatedAt: f.updatedAt };
  });
}

export async function deleteFrame(userId: string, organizationId: string, projectId: string, storyboardId: string, frameId: string): Promise<void> {
  await authorize(userId, "storyboard:edit", organizationId);
  await getSequelize().transaction(async (t) => {
    const b = await writableBoard(organizationId, projectId, storyboardId, t);
    const f = await frameFor(organizationId, storyboardId, frameId, t);
    if ((await StoryboardFrame.count({ where: { organizationId, storyboardId }, transaction: t })) <= 1) throw new AppError("conflict", "A storyboard needs at least one frame.");
    await f.destroy({ transaction: t });
    await renumber(organizationId, f.sequenceId, t);
    await touch(b, userId, t);
  });
}

/**
 * Set the order of sequences and of the frames inside them, including moving frames between sequences. The request
 * must list every sequence and every frame of the board exactly once; anything else is refused rather than guessed.
 */
export async function reorderStoryboard(userId: string, organizationId: string, projectId: string, storyboardId: string, input: unknown): Promise<void> {
  await authorize(userId, "storyboard:edit", organizationId);
  const data = parse(reorderSchema, input);
  await getSequelize().transaction(async (t) => {
    const b = await writableBoard(organizationId, projectId, storyboardId, t);
    const [seqs, frames] = await Promise.all([StoryboardSequence.findAll({ where: { organizationId, storyboardId }, transaction: t }), StoryboardFrame.findAll({ where: { organizationId, storyboardId }, transaction: t })]);
    const seqIds = data.sequences.map((s) => s.id);
    const frameIds = data.sequences.flatMap((s) => s.frameIds);
    const sameSet = (a: string[], b: string[]) => a.length === b.length && new Set(a).size === a.length && b.every((x) => a.includes(x));
    if (!sameSet(seqIds, seqs.map((s) => s.id)) || !sameSet(frameIds, frames.map((f) => f.id))) throw new AppError("validation", "The new order must list every sequence and frame once.");
    const seqById = new Map(seqs.map((s) => [s.id, s]));
    const frameById = new Map(frames.map((f) => [f.id, f]));
    for (let i = 0; i < data.sequences.length; i++) {
      const s = data.sequences[i];
      const seq = seqById.get(s.id) as StoryboardSequence;
      if (seq.position !== i + 1) await seq.update({ position: i + 1 }, { transaction: t });
      for (let j = 0; j < s.frameIds.length; j++) {
        const f = frameById.get(s.frameIds[j]) as StoryboardFrame;
        if (f.sequenceId !== s.id || f.position !== j + 1) await f.update({ sequenceId: s.id, position: j + 1 }, { transaction: t });
      }
    }
    await touch(b, userId, t);
  });
}

/** API entry point for adding a frame: body is { sequenceId, afterFrameId? }. */
export async function addFrame(userId: string, organizationId: string, projectId: string, storyboardId: string, input: unknown): Promise<FrameView> {
  await authorize(userId, "storyboard:edit", organizationId);
  const data = parse(z.object({ sequenceId: z.string({ error: "Choose a sequence." }), afterFrameId: z.string().nullable().optional() }), input);
  return createFrame(userId, organizationId, projectId, storyboardId, data.sequenceId, data.afterFrameId ?? null);
}
