import { z } from "zod";
import { randomUUID } from "node:crypto";
import { Op, type Transaction } from "sequelize";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { recordAudit } from "@/server/audit/audit";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { getStorage } from "@/server/storage";
import { Project } from "@/server/database/models/project";
import { Script } from "@/server/database/models/script";
import { MediaAsset } from "@/server/database/models/media";
import { Storyboard, StoryboardFrame } from "@/server/database/models/storyboard";
import { SketchTake, type TakeStatus } from "@/server/database/models/sketch-take";
import { newShapeId, type DrawingDoc } from "../drawing/model";
import { validateScreenplay } from "../scripts/screenplay/model";
import { buildPrompt, promptSummary, sceneContext, MAX_REFINEMENT, MAX_TRANSCRIPT, STYLE_KEYS, type StyleKey } from "./prompt";
import { getProviders, sketchAvailability, type Availability } from "./provider";

export const MAX_AUDIO_BYTES = 6 * 1024 * 1024;
export const TAKES_PER_HOUR = 20;
export const GENERATION_TIMEOUT_MS = 90_000;
const STALE_MS = GENERATION_TIMEOUT_MS + 30_000;
const MAX_SHAPES = 2000;
const AUDIO_TYPES = new Set(["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav", "audio/x-wav"]);

export type TakeView = {
  id: string;
  frameId: string;
  status: TakeStatus;
  error: string | null;
  source: "voice" | "text" | "mixed";
  transcript: string;
  refinement: string | null;
  style: StyleKey;
  promptSummary: string;
  imageAssetId: string | null;
  parentTakeId: string | null;
  createdAt: Date;
};

const createSchema = z.object({
  transcript: z.string({ error: "Describe the frame first." }).trim().min(3, "Describe the frame in a few words.").max(MAX_TRANSCRIPT, `Use at most ${MAX_TRANSCRIPT} characters.`),
  style: z.enum(STYLE_KEYS, { error: "Choose a sketch style." }),
  source: z.enum(["voice", "text", "mixed"], { error: "Unknown source." }),
  audioAssetId: z.string().nullable().optional(),
  refinement: z.string().trim().max(MAX_REFINEMENT, `Use at most ${MAX_REFINEMENT} characters.`).nullable().optional(),
  parentTakeId: z.string().nullable().optional(),
});

const notFound = (what = "Sketch") => new AppError("not_found", `${what} not found.`);
const unavailable = () => new AppError("conflict", "Sketch generation is not set up on this server. Drawing, uploads and notes still work.");

export function availability(): Availability {
  return sketchAvailability();
}

/** Tests replace this to run takes by hand; by default a take starts on the next tick, after the request has been answered. */
let scheduler: (fn: () => Promise<void>) => void = (fn) => {
  setTimeout(() => void fn().catch((e) => console.error("sketch take failed unexpectedly", e)), 0);
};
export function setSketchScheduler(s: ((fn: () => Promise<void>) => void) | undefined) {
  scheduler = s ?? ((fn) => void setTimeout(() => void fn().catch((e) => console.error("sketch take failed unexpectedly", e)), 0));
}

const view = (t: SketchTake): TakeView => ({
  id: t.id, frameId: t.frameId, status: t.status, error: t.error, source: t.source, transcript: t.transcript, refinement: t.refinement, style: t.style as StyleKey,
  promptSummary: t.promptSummary, imageAssetId: t.imageAssetId, parentTakeId: t.parentTakeId, createdAt: t.createdAt,
});

async function projectFor(organizationId: string, projectId: string, t?: Transaction): Promise<Project> {
  if (!isUuid(projectId)) throw notFound("Project");
  const p = await Project.findOne({ where: { id: projectId, organizationId }, transaction: t });
  if (!p) throw notFound("Project");
  return p;
}

async function frameFor(organizationId: string, projectId: string, storyboardId: string, frameId: string, t?: Transaction, lock = false): Promise<StoryboardFrame> {
  if (!isUuid(storyboardId) || !isUuid(frameId)) throw notFound("Frame");
  const board = await Storyboard.findOne({ where: { id: storyboardId, organizationId, projectId }, transaction: t });
  if (!board) throw notFound("Storyboard");
  const f = await StoryboardFrame.findOne({ where: { id: frameId, organizationId, storyboardId }, transaction: t, lock: lock && t ? { level: t.LOCK.UPDATE, of: StoryboardFrame } : undefined });
  if (!f) throw notFound("Frame");
  return f;
}

async function takeFor(organizationId: string, frameId: string, takeId: string, t?: Transaction, lock = false): Promise<SketchTake> {
  if (!isUuid(takeId)) throw notFound();
  const k = await SketchTake.findOne({ where: { id: takeId, organizationId, frameId }, transaction: t, lock: lock && t ? { level: t.LOCK.UPDATE, of: SketchTake } : undefined });
  if (!k) throw notFound();
  return k;
}

async function writableProject(organizationId: string, projectId: string): Promise<void> {
  const p = await projectFor(organizationId, projectId);
  if (p.archivedAt) throw new AppError("conflict", "This project is archived. Restore it to change its storyboards.");
}

/** A take that has been "generating" for too long was lost (the server restarted, the provider hung): show it as failed so it can be retried. */
async function expireIfStale(k: SketchTake): Promise<SketchTake> {
  if (k.status === "generating" && k.startedAt && Date.now() - k.startedAt.getTime() > STALE_MS) {
    k.status = "failed";
    k.error = "Generation took too long. Try again.";
    k.finishedAt = new Date();
    await k.save();
  }
  return k;
}

// ------------------------------------------------------------------ speech

/**
 * Turn a recorded take into text. The audio is kept in object storage (so the team can audit how a frame was made)
 * and attached to the sketch the user then generates; a take that is never used is removed with `sweepOrphanAudio`.
 */
export async function transcribeAudio(userId: string, organizationId: string, projectId: string, storyboardId: string, frameId: string, audio: Buffer, contentType: string): Promise<{ transcript: string; audioAssetId: string }> {
  await authorize(userId, "storyboard:edit", organizationId);
  const providers = getProviders();
  if (!providers.speech || !providers.image) throw unavailable();
  const type = contentType.split(";")[0].trim().toLowerCase();
  if (!AUDIO_TYPES.has(type)) throw new AppError("validation", "That recording format is not supported.");
  if (audio.length < 200) throw new AppError("validation", "The recording is empty. Hold the microphone button and speak.");
  if (audio.length > MAX_AUDIO_BYTES) throw new AppError("validation", "That recording is too long. Keep it under about a minute.");
  await writableProject(organizationId, projectId);
  await frameFor(organizationId, projectId, storyboardId, frameId);
  await rateLimit(userId, organizationId);

  let text: string;
  try {
    text = await providers.speech.transcribe(audio, type, AbortSignal.timeout(60_000));
  } catch (e) {
    console.error("transcription failed", e instanceof Error ? e.message : e);
    throw new AppError("conflict", "The speech service could not transcribe that. Type the description instead, or try again.");
  }
  if (!text) throw new AppError("validation", "No speech was heard. Try again, or type the description.");
  const objectKey = `org/${organizationId}/${randomUUID()}`;
  await getStorage().putObject({ objectKey, body: audio, contentType: type });
  const asset = await MediaAsset.create({ organizationId, uploadedBy: userId, purpose: "sketch_audio", objectKey, fileName: "voice-take", contentType: type, sizeBytes: audio.length });
  return { transcript: text.slice(0, MAX_TRANSCRIPT), audioAssetId: asset.id };
}

async function rateLimit(userId: string, organizationId: string): Promise<void> {
  const since = new Date(Date.now() - 60 * 60 * 1000);
  const n = await SketchTake.count({ where: { organizationId, createdBy: userId, createdAt: { [Op.gt]: since } } });
  if (n >= TAKES_PER_HOUR) throw new AppError("rate_limited", "That is a lot of sketches for one hour. Wait a little and try again.");
}

// ------------------------------------------------------------------ takes

export async function listTakes(userId: string, organizationId: string, projectId: string, storyboardId: string, frameId: string): Promise<TakeView[]> {
  await authorize(userId, "storyboard:view", organizationId);
  await projectFor(organizationId, projectId);
  await frameFor(organizationId, projectId, storyboardId, frameId);
  const rows = await SketchTake.findAll({ where: { organizationId, frameId, status: { [Op.ne]: "discarded" } }, order: [["createdAt", "DESC"], ["id", "DESC"]], limit: 30 });
  return (await Promise.all(rows.map(expireIfStale))).map(view);
}

export async function getTake(userId: string, organizationId: string, projectId: string, storyboardId: string, frameId: string, takeId: string): Promise<TakeView> {
  await authorize(userId, "storyboard:view", organizationId);
  await projectFor(organizationId, projectId);
  await frameFor(organizationId, projectId, storyboardId, frameId);
  return view(await expireIfStale(await takeFor(organizationId, frameId, takeId)));
}

export async function createTake(userId: string, organizationId: string, projectId: string, storyboardId: string, frameId: string, input: unknown): Promise<TakeView> {
  await authorize(userId, "storyboard:edit", organizationId);
  const data = parse(createSchema, input);
  if (!getProviders().image) throw unavailable();
  await writableProject(organizationId, projectId);
  const frame = await frameFor(organizationId, projectId, storyboardId, frameId);
  const parent = data.parentTakeId ? await takeFor(organizationId, frameId, data.parentTakeId) : null;
  // A refinement of a spoken description keeps that recording, so the new sketch still says how it began.
  const audioAssetId = data.audioAssetId ?? parent?.audioAssetId ?? null;
  if (audioAssetId) {
    if (!isUuid(audioAssetId)) throw new AppError("validation", "That recording is not available.");
    const audio = await MediaAsset.findOne({ where: { id: audioAssetId, organizationId, purpose: "sketch_audio", ...(data.audioAssetId ? { uploadedBy: userId } : {}), deletedAt: null } });
    if (!audio) throw new AppError("validation", "That recording is not available.");
  } else if (data.source !== "text") throw new AppError("validation", "A voice description needs its recording.");
  await rateLimit(userId, organizationId);

  const hasScene = !!frame.sceneScriptId && !!frame.sceneBlockId;
  const take = await SketchTake.create({
    organizationId, projectId, storyboardId, frameId, sceneScriptId: frame.sceneScriptId, sceneBlockId: frame.sceneBlockId, parentTakeId: data.parentTakeId ?? null,
    source: data.source, transcript: data.transcript, refinement: data.refinement || null, style: data.style, promptSummary: promptSummary({ style: data.style, hasScene, refined: !!data.refinement }),
    audioAssetId, createdBy: userId,
  });
  scheduler(() => runTake(organizationId, take.id));
  return view(take);
}

/** Background work: claim the take, build the prompt from this scene only, ask the provider, store the picture. */
export async function runTake(organizationId: string, takeId: string): Promise<void> {
  const [claimed] = await SketchTake.update({ status: "generating", startedAt: new Date(), error: null }, { where: { id: takeId, organizationId, status: "queued" } });
  if (!claimed) return;
  const take = await SketchTake.findOne({ where: { id: takeId, organizationId } });
  if (!take) return;
  take.attempts += 1;
  await take.save();
  try {
    const provider = getProviders().image;
    if (!provider) throw new Error("no image provider");
    let scene = null;
    if (take.sceneScriptId && take.sceneBlockId) {
      const script = await Script.findOne({ where: { id: take.sceneScriptId, organizationId, projectId: take.projectId, kind: "screenplay" } });
      const parsed = script ? validateScreenplay(script.content) : null;
      if (parsed?.ok) scene = sceneContext(parsed.doc, take.sceneBlockId);
    }
    const prompt = buildPrompt({ transcript: take.transcript, style: take.style as StyleKey, refinement: take.refinement, scene });
    const out = await provider.generate(prompt, AbortSignal.timeout(GENERATION_TIMEOUT_MS));
    const ext = out.contentType === "image/jpeg" ? "jpg" : out.contentType === "image/webp" ? "webp" : "png";
    const objectKey = `org/${organizationId}/${randomUUID()}`;
    await getStorage().putObject({ objectKey, body: out.bytes, contentType: out.contentType });
    const asset = await MediaAsset.create({ organizationId, uploadedBy: take.createdBy, purpose: "sketch", objectKey, fileName: `sketch-${take.id.slice(0, 8)}.${ext}`, contentType: out.contentType, sizeBytes: out.bytes.length });
    take.imageAssetId = asset.id;
    take.provider = provider.name;
    take.status = "ready";
    take.error = null;
  } catch (e) {
    console.error("sketch generation failed", e instanceof Error ? e.message : e);
    take.status = "failed";
    take.error = e instanceof Error && e.name === "TimeoutError" ? "The image service took too long. Try again." : "The image service could not make a sketch. Try again.";
  }
  take.finishedAt = new Date();
  await take.save();
}

export async function retryTake(userId: string, organizationId: string, projectId: string, storyboardId: string, frameId: string, takeId: string): Promise<TakeView> {
  await authorize(userId, "storyboard:edit", organizationId);
  if (!getProviders().image) throw unavailable();
  await writableProject(organizationId, projectId);
  await frameFor(organizationId, projectId, storyboardId, frameId);
  const take = await expireIfStale(await takeFor(organizationId, frameId, takeId));
  if (take.status !== "failed") throw new AppError("conflict", "Only a failed sketch can be retried.");
  await rateLimit(userId, organizationId);
  take.status = "queued";
  take.error = null;
  take.finishedAt = null;
  await take.save();
  scheduler(() => runTake(organizationId, take.id));
  return view(take);
}

/**
 * Put the sketch on the frame as an underlay: it goes behind whatever is already drawn, so a hand-drawn frame is
 * never replaced, and it stays an ordinary image shape the user can move, resize or draw over.
 */
export async function acceptTake(userId: string, organizationId: string, projectId: string, storyboardId: string, frameId: string, takeId: string): Promise<{ frameVersion: number }> {
  await authorize(userId, "storyboard:edit", organizationId);
  await writableProject(organizationId, projectId);
  return getSequelize().transaction(async (t) => {
    const f = await frameFor(organizationId, projectId, storyboardId, frameId, t, true);
    const take = await takeFor(organizationId, frameId, takeId, t, true);
    if (take.status !== "ready" || !take.imageAssetId) throw new AppError("conflict", "That sketch is not ready to accept.");
    const asset = await MediaAsset.findOne({ where: { id: take.imageAssetId, organizationId, deletedAt: null }, transaction: t });
    if (!asset) throw new AppError("conflict", "That sketch image is no longer available.");
    const d = f.drawing as DrawingDoc;
    if (d.shapes.length >= MAX_SHAPES) throw new AppError("validation", "This frame has too many strokes to add a sketch. Remove some first.");
    // Fit the picture inside the frame, centred, keeping its 3:2 shape.
    const ratio = 1536 / 1024;
    let w = d.width, h = d.width / ratio;
    if (h > d.height) { h = d.height; w = d.height * ratio; }
    const image = { id: newShapeId(), type: "image" as const, assetId: asset.id, x: Math.round((d.width - w) / 2), y: Math.round((d.height - h) / 2), w: Math.round(w), h: Math.round(h), opacity: 1 };
    f.drawing = { ...d, shapes: [image, ...d.shapes] };
    f.version += 1;
    f.updatedBy = userId;
    if (!f.description) f.description = take.transcript.slice(0, 2000);
    await f.save({ transaction: t });
    take.status = "accepted";
    await take.save({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "sketch.accepted", targetType: "project", targetId: projectId, metadata: { takeId: take.id, frameId, source: take.source, style: take.style } }, t);
    return { frameVersion: f.version };
  });
}

export async function discardTake(userId: string, organizationId: string, projectId: string, storyboardId: string, frameId: string, takeId: string): Promise<void> {
  await authorize(userId, "storyboard:edit", organizationId);
  await writableProject(organizationId, projectId);
  await frameFor(organizationId, projectId, storyboardId, frameId);
  const take = await takeFor(organizationId, frameId, takeId);
  if (take.status === "accepted") throw new AppError("conflict", "An accepted sketch is part of the frame. Delete it from the canvas instead.");
  if (take.status === "generating") throw new AppError("conflict", "That sketch is still being made. Wait for it to finish.");
  const storage = getStorage();
  for (const id of [take.imageAssetId, take.audioAssetId]) {
    if (!id) continue;
    const asset = await MediaAsset.findOne({ where: { id, organizationId, deletedAt: null } });
    if (!asset) continue;
    // A picture can be shared with nothing else, but an audio take may belong to several takes of the same description.
    const stillUsed = id === take.audioAssetId ? await SketchTake.count({ where: { organizationId, audioAssetId: id, id: { [Op.ne]: take.id }, status: { [Op.ne]: "discarded" } } }) : 0;
    if (stillUsed) continue;
    asset.deletedAt = new Date();
    await asset.save();
    await storage.deleteObject(asset.objectKey).catch((e) => console.error("object delete failed (will be swept)", asset.objectKey, e));
  }
  take.status = "discarded";
  take.imageAssetId = null;
  take.audioAssetId = null;
  await take.save();
}

/** Remove audio that was transcribed but never used for a sketch (older than a day). */
export async function sweepOrphanAudio(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const old = await MediaAsset.findAll({ where: { purpose: "sketch_audio", deletedAt: null, createdAt: { [Op.lt]: cutoff } }, limit: 200 });
  let n = 0;
  for (const a of old) {
    if (await SketchTake.count({ where: { organizationId: a.organizationId, audioAssetId: a.id } })) continue;
    a.deletedAt = now;
    await a.save();
    await getStorage().deleteObject(a.objectKey).catch(() => {});
    n++;
  }
  return n;
}
