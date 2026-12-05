import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import { MediaAsset } from "@/server/database/models/media";
import { SketchTake } from "@/server/database/models/sketch-take";
import { AppError } from "@/server/errors";
import { setStorage, type StorageAdapter } from "@/server/storage";
import { ROLES, roleHas, type Role } from "@/server/permissions/defaults";
import * as orgs from "@/modules/organizations/service";
import * as projects from "@/modules/projects/service";
import * as scripts from "@/modules/scripts/service";
import * as sb from "@/modules/storyboards/service";
import * as sk from "@/modules/sketch/service";
import { setProviders } from "@/modules/sketch/provider";
import { parseFountain } from "@/modules/scripts/screenplay/fountain";
import type { DrawingDoc } from "@/modules/drawing/model";

const sequelize = getSequelize();
const mkUser = (name: string) => User.create({ email: `${name}@example.com`, name, passwordHash: "x", emailVerifiedAt: new Date() });
const addMember = (organizationId: string, userId: string, role: Role) => Membership.create({ organizationId, userId, role });
async function err(p: Promise<unknown>): Promise<AppError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    return e as AppError;
  }
  throw new Error("expected the call to be rejected");
}

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
const objects = new Map<string, Buffer>();
const fakeStorage: StorageAdapter = {
  async createUploadAuthorization() { throw new Error("unused"); },
  async putObject({ objectKey, body }) { objects.set(objectKey, body); },
  async getObjectBytes(k) { return objects.get(k) ?? null; },
  async headObject(k) { const b = objects.get(k); return b ? { size: b.length, contentType: null } : null; },
  async createDownloadUrl(k) { return `memory://${k}`; },
  async deleteObject(k) { objects.delete(k); },
  async ensureBucket() {},
  async configureCors() {},
};

const prompts: string[] = [];
let imageShouldFail = false;
const providers = {
  speech: { name: "fake-speech", transcribe: async () => "wide shot, two figures under a streetlamp" },
  image: {
    name: "fake-image",
    generate: async (prompt: string) => {
      prompts.push(prompt);
      if (imageShouldFail) throw new Error("boom");
      return { bytes: PNG, contentType: "image/png" };
    },
  },
};

let queued: (() => Promise<void>)[] = [];
const runQueued = async () => { const q = queued; queued = []; for (const f of q) await f(); };

let ownerId: string, orgId: string, projectId: string, boardId: string, frameId: string, otherOwnerId: string, otherOrgId: string;
const input = (extra: Record<string, unknown> = {}) => ({ transcript: "wide shot, two figures under a streetlamp", style: "pencil", source: "text", ...extra });
const make = async (extra: Record<string, unknown> = {}) => sk.createTake(ownerId, orgId, projectId, boardId, frameId, input(extra));
const frameDrawing = async () => (await sb.getStoryboard(ownerId, orgId, projectId, boardId)).frames[0].drawing as DrawingDoc;

beforeEach(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
  objects.clear();
  prompts.length = 0;
  imageShouldFail = false;
  queued = [];
  setStorage(fakeStorage);
  setProviders(providers);
  sk.setSketchScheduler((fn) => { queued.push(fn); });
  ownerId = (await mkUser("owner")).id;
  orgId = (await orgs.createOrganization(ownerId, { name: "Acme" })).id;
  projectId = (await projects.createProject(ownerId, orgId, { title: "Film", type: "short_film" })).id;
  const board = await sb.createStoryboard(ownerId, orgId, projectId, { title: "Act one", aspect: "16:9" });
  boardId = board.id;
  frameId = board.frames[0].id;
  otherOwnerId = (await mkUser("other")).id;
  otherOrgId = (await orgs.createOrganization(otherOwnerId, { name: "Rival" })).id;
});
afterEach(() => { setProviders(undefined); sk.setSketchScheduler(undefined); setStorage(undefined); });
afterAll(() => sequelize.close());

describe("availability", () => {
  it("reports what is configured and refuses to generate without a provider", async () => {
    expect(sk.availability()).toEqual({ image: true, speech: true });
    setProviders({ speech: null, image: null });
    expect(sk.availability()).toEqual({ image: false, speech: false });
    expect((await err(make())).code).toBe("conflict");
    expect((await err(sk.transcribeAudio(ownerId, orgId, projectId, boardId, frameId, Buffer.alloc(500), "audio/webm"))).code).toBe("conflict");
    setProviders({ speech: null, image: providers.image });
    expect(sk.availability()).toEqual({ image: true, speech: false });
    expect((await make()).status).toBe("queued");
  });
});

describe("a typed take", () => {
  it("runs in the background and ends up ready with a stored image", async () => {
    const t = await make();
    expect(t).toMatchObject({ status: "queued", source: "text", style: "pencil", imageAssetId: null });
    await runQueued();
    const done = await sk.getTake(ownerId, orgId, projectId, boardId, frameId, t.id);
    expect(done.status).toBe("ready");
    const asset = await MediaAsset.findByPk(done.imageAssetId!);
    expect(asset).toMatchObject({ organizationId: orgId, purpose: "sketch", contentType: "image/png" });
    expect(objects.get(asset!.objectKey)?.length).toBe(PNG.length);
    expect(prompts[0]).toContain("Storyboard panel: wide shot");
    expect((await SketchTake.findByPk(t.id))!.provider).toBe("fake-image");
  });
  it("validates the description, style and source", async () => {
    expect((await err(make({ transcript: " " }))).code).toBe("validation");
    expect((await err(make({ transcript: "x".repeat(1501) }))).code).toBe("validation");
    expect((await err(make({ style: "photoreal" }))).code).toBe("validation");
    expect((await err(make({ source: "voice" }))).code).toBe("validation");
  });
  it("sends only the linked scene to the provider", async () => {
    const script = await scripts.createScript(ownerId, orgId, projectId, { kind: "screenplay", title: "Draft" });
    const doc = parseFountain("INT. KITCHEN - NIGHT\n\nBob opens the fridge.\n\nEXT. ALLEY - DAY\n\nSECRET PLOT TWIST HERE.\n");
    await scripts.saveScript(ownerId, orgId, script.id, { baseVersion: 1, content: doc });
    const block = doc.blocks.find((b) => b.type === "scene_heading")!.id;
    await sb.updateFrameMeta(ownerId, orgId, projectId, boardId, frameId, { scene: { scriptId: script.id, sceneBlockId: block } });
    await make();
    await runQueued();
    expect(prompts[0]).toContain("kitchen");
    expect(prompts[0]).toContain("Bob opens the fridge");
    expect(prompts[0]).not.toContain("SECRET PLOT TWIST");
  });
  it("shows a failure, keeps the secret out of it, and can be retried", async () => {
    imageShouldFail = true;
    const t = await make();
    await runQueued();
    const failed = await sk.getTake(ownerId, orgId, projectId, boardId, frameId, t.id);
    expect(failed.status).toBe("failed");
    expect(failed.error).toBe("The image service could not make a sketch. Try again.");
    imageShouldFail = false;
    expect((await sk.retryTake(ownerId, orgId, projectId, boardId, frameId, t.id)).status).toBe("queued");
    await runQueued();
    expect((await sk.getTake(ownerId, orgId, projectId, boardId, frameId, t.id)).status).toBe("ready");
    expect((await SketchTake.findByPk(t.id))!.attempts).toBe(2);
    expect((await err(sk.retryTake(ownerId, orgId, projectId, boardId, frameId, t.id))).code).toBe("conflict");
  });
  it("marks a take that has been generating for too long as failed", async () => {
    const t = await make();
    await SketchTake.update({ status: "generating", startedAt: new Date(Date.now() - 10 * 60 * 1000) }, { where: { id: t.id, organizationId: orgId } });
    expect((await sk.getTake(ownerId, orgId, projectId, boardId, frameId, t.id)).status).toBe("failed");
  });
  it("is rate limited per user", async () => {
    for (let i = 0; i < sk.TAKES_PER_HOUR; i++) await make();
    expect((await err(make())).code).toBe("rate_limited");
  });
  it("runs a take only once even if the runner is called twice", async () => {
    const t = await make();
    await Promise.all([sk.runTake(orgId, t.id), sk.runTake(orgId, t.id)]);
    expect(prompts).toHaveLength(1);
  });
});

describe("a voice take", () => {
  it("transcribes, stores the audio and links it to the take", async () => {
    const r = await sk.transcribeAudio(ownerId, orgId, projectId, boardId, frameId, Buffer.alloc(900, 1), "audio/webm;codecs=opus");
    expect(r.transcript).toBe("wide shot, two figures under a streetlamp");
    const audio = await MediaAsset.findByPk(r.audioAssetId);
    expect(audio).toMatchObject({ purpose: "sketch_audio", contentType: "audio/webm", organizationId: orgId });
    const t = await make({ source: "voice", audioAssetId: r.audioAssetId });
    expect(t.source).toBe("voice");
    expect((await SketchTake.findByPk(t.id))!.audioAssetId).toBe(r.audioAssetId);
  });
  it("rejects bad recordings and unusable audio references", async () => {
    expect((await err(sk.transcribeAudio(ownerId, orgId, projectId, boardId, frameId, Buffer.alloc(10), "audio/webm"))).code).toBe("validation");
    expect((await err(sk.transcribeAudio(ownerId, orgId, projectId, boardId, frameId, Buffer.alloc(900), "video/mp4"))).code).toBe("validation");
    expect((await err(sk.transcribeAudio(ownerId, orgId, projectId, boardId, frameId, Buffer.alloc(sk.MAX_AUDIO_BYTES + 1), "audio/webm"))).code).toBe("validation");
    expect((await err(make({ source: "voice", audioAssetId: "nope" }))).code).toBe("validation");
    const foreign = await MediaAsset.create({ organizationId: otherOrgId, uploadedBy: otherOwnerId, purpose: "sketch_audio", objectKey: "k/x", fileName: "a", contentType: "audio/webm", sizeBytes: 5 });
    expect((await err(make({ source: "voice", audioAssetId: foreign.id }))).code).toBe("validation");
  });
  it("hides a speech service failure behind a friendly message", async () => {
    setProviders({ speech: { name: "s", transcribe: async () => { throw new Error("API key sk-secret rejected"); } }, image: providers.image });
    const e = await err(sk.transcribeAudio(ownerId, orgId, projectId, boardId, frameId, Buffer.alloc(900), "audio/webm"));
    expect(e.message).not.toContain("secret");
    expect(e.message).toMatch(/Type the description instead/);
  });
  it("removes audio that was never used", async () => {
    const r = await sk.transcribeAudio(ownerId, orgId, projectId, boardId, frameId, Buffer.alloc(900), "audio/webm");
    const used = await sk.transcribeAudio(ownerId, orgId, projectId, boardId, frameId, Buffer.alloc(900), "audio/webm");
    await make({ source: "voice", audioAssetId: used.audioAssetId });
    expect(await sk.sweepOrphanAudio(new Date(Date.now() + 2 * 24 * 60 * 60 * 1000))).toBe(1);
    expect((await MediaAsset.findByPk(r.audioAssetId))!.deletedAt).not.toBeNull();
    expect((await MediaAsset.findByPk(used.audioAssetId))!.deletedAt).toBeNull();
  });
});

describe("accept and discard", () => {
  it("adds the sketch behind existing strokes and never replaces them", async () => {
    const d0 = await frameDrawing();
    const pen = { id: "p1", type: "pen" as const, color: "#1f2328", width: 4, points: [[0, 0], [60, 60]] as [number, number][] };
    await sb.saveFrameDrawing(ownerId, orgId, projectId, boardId, frameId, { baseVersion: 1, drawing: { ...d0, shapes: [pen] } });
    const t = await make();
    await runQueued();
    const r = await sk.acceptTake(ownerId, orgId, projectId, boardId, frameId, t.id);
    expect(r.frameVersion).toBe(3);
    const d = await frameDrawing();
    expect(d.shapes.map((s) => s.type)).toEqual(["image", "pen"]);
    const img = d.shapes[0] as Extract<(typeof d.shapes)[number], { type: "image" }>;
    expect(img.assetId).toBe((await SketchTake.findByPk(t.id))!.imageAssetId);
    expect(img.w / img.h).toBeCloseTo(1.5, 1);
    expect(img.x).toBeGreaterThanOrEqual(0);
    expect(img.x + img.w).toBeLessThanOrEqual(d.width);
    expect((await sb.getStoryboard(ownerId, orgId, projectId, boardId)).frames[0].description).toBe("wide shot, two figures under a streetlamp");
    expect((await sk.getTake(ownerId, orgId, projectId, boardId, frameId, t.id)).status).toBe("accepted");
    expect((await err(sk.acceptTake(ownerId, orgId, projectId, boardId, frameId, t.id))).code).toBe("conflict");
    // The old client copy of the frame is now out of date, so its save is refused rather than wiping the sketch.
    expect((await err(sb.saveFrameDrawing(ownerId, orgId, projectId, boardId, frameId, { baseVersion: 2, drawing: { ...d0, shapes: [pen] } }))).code).toBe("conflict");
  });
  it("only accepts a ready sketch", async () => {
    const t = await make();
    expect((await err(sk.acceptTake(ownerId, orgId, projectId, boardId, frameId, t.id))).code).toBe("conflict");
  });
  it("discards a candidate and deletes its image without touching the frame", async () => {
    const t = await make();
    await runQueued();
    const key = (await MediaAsset.findByPk((await SketchTake.findByPk(t.id))!.imageAssetId!))!.objectKey;
    await sk.discardTake(ownerId, orgId, projectId, boardId, frameId, t.id);
    expect(objects.has(key)).toBe(false);
    expect((await frameDrawing()).shapes).toHaveLength(0);
    expect(await sk.listTakes(ownerId, orgId, projectId, boardId, frameId)).toEqual([]);
  });
  it("refuses to discard an accepted or running sketch", async () => {
    const running = await make();
    await SketchTake.update({ status: "generating", startedAt: new Date() }, { where: { id: running.id, organizationId: orgId } });
    expect((await err(sk.discardTake(ownerId, orgId, projectId, boardId, frameId, running.id))).code).toBe("conflict");
    const accepted = await make();
    await SketchTake.update({ status: "queued", startedAt: null }, { where: { id: running.id, organizationId: orgId } });
    await runQueued();
    await sk.runTake(orgId, accepted.id);
    await sk.acceptTake(ownerId, orgId, projectId, boardId, frameId, accepted.id);
    expect((await err(sk.discardTake(ownerId, orgId, projectId, boardId, frameId, accepted.id))).code).toBe("conflict");
  });
  it("a refinement of a spoken take keeps the recording", async () => {
    const r = await sk.transcribeAudio(ownerId, orgId, projectId, boardId, frameId, Buffer.alloc(900, 1), "audio/webm");
    const a = await make({ source: "voice", audioAssetId: r.audioAssetId });
    await runQueued();
    const b = await make({ source: "voice", refinement: "add rain", parentTakeId: a.id });
    expect((await SketchTake.findByPk(b.id))!.audioAssetId).toBe(r.audioAssetId);
    // Discarding one take keeps the shared recording for the other.
    await runQueued();
    await sk.discardTake(ownerId, orgId, projectId, boardId, frameId, a.id);
    expect((await MediaAsset.findByPk(r.audioAssetId))!.deletedAt).toBeNull();
    await sk.discardTake(ownerId, orgId, projectId, boardId, frameId, b.id);
    expect((await MediaAsset.findByPk(r.audioAssetId))!.deletedAt).not.toBeNull();
    // A voice refinement of a typed take still has nothing to attach.
    const typed = await make();
    expect((await err(make({ source: "voice", refinement: "x", parentTakeId: typed.id }))).code).toBe("validation");
  });
  it("refinements keep their lineage", async () => {
    const a = await make();
    await runQueued();
    const b = await make({ refinement: "make it a close-up", parentTakeId: a.id });
    await runQueued();
    expect(b).toMatchObject({ parentTakeId: a.id, refinement: "make it a close-up" });
    expect(prompts[1]).toContain("Change from the previous attempt: make it a close-up");
    expect(b.promptSummary).toContain("refined");
  });
});

describe("tenancy, archive and roles", () => {
  it("hides takes from other organizations, projects and frames", async () => {
    const t = await make();
    expect((await err(sk.getTake(otherOwnerId, orgId, projectId, boardId, frameId, t.id))).code).toBe("not_found");
    const p2 = (await projects.createProject(otherOwnerId, otherOrgId, { title: "X", type: "short_film" })).id;
    expect((await err(sk.getTake(otherOwnerId, otherOrgId, p2, boardId, frameId, t.id))).code).toBe("not_found");
    const b2 = await sb.createStoryboard(ownerId, orgId, projectId, { title: "Other board", aspect: "16:9" });
    expect((await err(sk.getTake(ownerId, orgId, projectId, b2.id, b2.frames[0].id, t.id))).code).toBe("not_found");
    expect((await err(sk.acceptTake(otherOwnerId, orgId, projectId, boardId, frameId, t.id))).code).toBe("not_found");
    // The background runner is scoped by organization too: another tenant's id does not claim the take.
    await sk.runTake(otherOrgId, t.id);
    expect((await SketchTake.findByPk(t.id))!.status).toBe("queued");
  });
  it("is read-only in archived projects", async () => {
    const t = await make();
    await runQueued();
    await projects.archiveProject(ownerId, orgId, projectId);
    expect((await err(make())).code).toBe("conflict");
    expect((await err(sk.acceptTake(ownerId, orgId, projectId, boardId, frameId, t.id))).code).toBe("conflict");
    expect((await sk.listTakes(ownerId, orgId, projectId, boardId, frameId)).length).toBe(1);
  });
  it.each(ROLES.filter((r) => r !== "owner"))("%s follows the storyboard permissions", async (role) => {
    const u = await mkUser(role);
    await addMember(orgId, u.id, role);
    const t = await make();
    const view = roleHas(role, "storyboard:view");
    const edit = roleHas(role, "storyboard:edit");
    const code = async (p: Promise<unknown>) => ((await p.then(() => null, (e) => e)) as AppError | null)?.code ?? "ok";
    expect(await code(sk.listTakes(u.id, orgId, projectId, boardId, frameId))).toBe(view ? "ok" : "forbidden");
    expect(await code(sk.getTake(u.id, orgId, projectId, boardId, frameId, t.id))).toBe(view ? "ok" : "forbidden");
    expect(await code(sk.createTake(u.id, orgId, projectId, boardId, frameId, input()))).toBe(edit ? "ok" : "forbidden");
    expect(await code(sk.discardTake(u.id, orgId, projectId, boardId, frameId, t.id))).toBe(edit ? "ok" : "forbidden");
  });
});
