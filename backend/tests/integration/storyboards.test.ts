import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import { MediaAsset } from "@/server/database/models/media";
import { StoryboardFrame } from "@/server/database/models/storyboard";
import { AppError } from "@/server/errors";
import { ROLES, roleHas, type Role } from "@/server/permissions/defaults";
import * as orgs from "@/modules/organizations/service";
import * as projects from "@/modules/projects/service";
import * as scripts from "@/modules/scripts/service";
import * as sb from "@/modules/storyboards/service";
import { emptyDrawing, type DrawingDoc, type Shape } from "@/modules/drawing/model";
import { parseFountain } from "@/modules/scripts/screenplay/fountain";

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

const pen = (id = "s1"): Shape => ({ id, type: "pen", color: "#1f2328", width: 4, points: [[0, 0], [50, 50]] });
const drawing = (shapes: Shape[], aspect: "16:9" | "9:16" = "16:9"): DrawingDoc => ({ ...emptyDrawing(aspect), shapes });

let ownerId: string, orgId: string, projectId: string, otherOwnerId: string, otherOrgId: string;
const mk = (aspect = "16:9") => sb.createStoryboard(ownerId, orgId, projectId, { title: "Act one", aspect });

beforeEach(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
  ownerId = (await mkUser("owner")).id;
  orgId = (await orgs.createOrganization(ownerId, { name: "Acme" })).id;
  projectId = (await projects.createProject(ownerId, orgId, { title: "Film", type: "short_film" })).id;
  otherOwnerId = (await mkUser("other")).id;
  otherOrgId = (await orgs.createOrganization(otherOwnerId, { name: "Rival" })).id;
});
afterAll(() => sequelize.close());

describe("create and read", () => {
  it("starts with one sequence holding one blank frame, sized to the aspect ratio", async () => {
    const b = await mk("2.39:1");
    expect(b).toMatchObject({ title: "Act one", aspect: "2.39:1" });
    expect(b.sequences).toHaveLength(1);
    expect(b.frames).toHaveLength(1);
    expect(b.frames[0]).toMatchObject({ position: 1, version: 1, description: null, scene: null });
    expect(b.frames[0].drawing).toMatchObject({ width: 1600, height: 670, shapes: [] });
    expect((await sb.listStoryboards(ownerId, orgId, projectId)).map((x) => [x.title, x.frameCount])).toEqual([["Act one", 1]]);
  });
  it("validates the title and aspect ratio", async () => {
    expect((await err(sb.createStoryboard(ownerId, orgId, projectId, { title: " ", aspect: "16:9" }))).code).toBe("validation");
    expect((await err(sb.createStoryboard(ownerId, orgId, projectId, { title: "x", aspect: "3:2" }))).code).toBe("validation");
  });
  it("renames, changes aspect only while untouched, and deletes", async () => {
    const b = await mk();
    expect(await sb.updateStoryboard(ownerId, orgId, projectId, b.id, { title: "Act 1", aspect: "9:16" })).toEqual({ title: "Act 1", aspect: "9:16" });
    expect((await sb.getStoryboard(ownerId, orgId, projectId, b.id)).frames[0].drawing).toMatchObject({ width: 900, height: 1600 });
    await sb.saveFrameDrawing(ownerId, orgId, projectId, b.id, b.frames[0].id, { baseVersion: 2, drawing: drawing([pen()], "9:16") });
    expect((await err(sb.updateStoryboard(ownerId, orgId, projectId, b.id, { aspect: "4:3" }))).code).toBe("conflict");
    await sb.deleteStoryboard(ownerId, orgId, projectId, b.id);
    expect(await StoryboardFrame.count()).toBe(0);
  });
});

describe("sequences and frames", () => {
  it("adds sequences and frames, keeps positions dense, duplicates with content, and never deletes the last of anything", async () => {
    const b = await mk();
    const seq1 = b.sequences[0].id;
    const f1 = b.frames[0].id;
    const f2 = await sb.createFrame(ownerId, orgId, projectId, b.id, seq1);
    const f3 = await sb.createFrame(ownerId, orgId, projectId, b.id, seq1, f1); // between f1 and f2
    let v = await sb.getStoryboard(ownerId, orgId, projectId, b.id);
    expect(v.frames.map((f) => [f.id, f.position])).toEqual([[f1, 1], [f3.id, 2], [f2.id, 3]]);
    await sb.updateFrameMeta(ownerId, orgId, projectId, b.id, f1, { description: "Wide of the kitchen", shotNote: "Handheld" });
    await sb.saveFrameDrawing(ownerId, orgId, projectId, b.id, f1, { baseVersion: 1, drawing: drawing([pen()]) });
    const dup = await sb.duplicateFrame(ownerId, orgId, projectId, b.id, f1);
    expect(dup).toMatchObject({ position: 2, description: "Wide of the kitchen", shotNote: "Handheld", version: 1 });
    expect(dup.drawing.shapes).toHaveLength(1);
    v = await sb.getStoryboard(ownerId, orgId, projectId, b.id);
    expect(v.frames.map((f) => f.position)).toEqual([1, 2, 3, 4]);
    await sb.deleteFrame(ownerId, orgId, projectId, b.id, dup.id);
    expect((await sb.getStoryboard(ownerId, orgId, projectId, b.id)).frames.map((f) => f.position)).toEqual([1, 2, 3]);
    // sequences
    const s2 = await sb.createSequence(ownerId, orgId, projectId, b.id, { title: "Chase" });
    expect(s2).toMatchObject({ title: "Chase", position: 2 });
    expect(await sb.updateSequence(ownerId, orgId, projectId, b.id, s2.id, { title: "Car chase" })).toMatchObject({ title: "Car chase" });
    await sb.deleteSequence(ownerId, orgId, projectId, b.id, s2.id);
    expect((await err(sb.deleteSequence(ownerId, orgId, projectId, b.id, seq1))).code).toBe("conflict");
    const only = await sb.createStoryboard(ownerId, orgId, projectId, { title: "Tiny", aspect: "1:1" });
    expect((await err(sb.deleteFrame(ownerId, orgId, projectId, only.id, only.frames[0].id))).code).toBe("conflict");
  });
  it("frame operations never cross storyboards, sequences or organizations", async () => {
    const a = await mk();
    const c = await sb.createStoryboard(ownerId, orgId, projectId, { title: "Other board", aspect: "16:9" });
    expect((await err(sb.deleteFrame(ownerId, orgId, projectId, a.id, c.frames[0].id))).code).toBe("not_found");
    expect((await err(sb.createFrame(ownerId, orgId, projectId, a.id, c.sequences[0].id))).code).toBe("not_found");
    expect((await err(sb.createFrame(ownerId, orgId, projectId, a.id, a.sequences[0].id, c.frames[0].id))).code).toBe("not_found");
    expect((await err(sb.saveFrameDrawing(ownerId, orgId, projectId, a.id, "not-a-uuid", { baseVersion: 1, drawing: drawing([]) }))).code).toBe("not_found");
  });
  it("reorders sequences and moves frames between them, refusing partial or foreign lists", async () => {
    const b = await mk();
    const s1 = b.sequences[0].id;
    const s2 = (await sb.createSequence(ownerId, orgId, projectId, b.id, {})).id;
    const fa = b.frames[0].id;
    const fb = (await sb.createFrame(ownerId, orgId, projectId, b.id, s1)).id;
    const fc = (await sb.getStoryboard(ownerId, orgId, projectId, b.id)).frames.find((f) => f.sequenceId === s2)!.id;
    await sb.reorderStoryboard(ownerId, orgId, projectId, b.id, { sequences: [{ id: s2, frameIds: [fb, fc] }, { id: s1, frameIds: [fa] }] });
    const v = await sb.getStoryboard(ownerId, orgId, projectId, b.id);
    expect(v.sequences.map((s) => s.id)).toEqual([s2, s1]);
    expect(v.frames.map((f) => [f.id, f.sequenceId, f.position]).sort()).toEqual([[fa, s1, 1], [fb, s2, 1], [fc, s2, 2]].sort());
    for (const bad of [
      { sequences: [{ id: s2, frameIds: [fb] }, { id: s1, frameIds: [fa] }] }, // missing fc
      { sequences: [{ id: s2, frameIds: [fb, fc, fa] }, { id: s1, frameIds: [fa] }] }, // duplicate
      { sequences: [{ id: s1, frameIds: [fa, fb, fc] }] }, // missing sequence
      { sequences: [{ id: s1, frameIds: [fa, fb, fc] }, { id: s2, frameIds: [] }, { id: "11111111-1111-4111-8111-111111111111", frameIds: [] }] },
    ])
      expect((await err(sb.reorderStoryboard(ownerId, orgId, projectId, b.id, bad))).code).toBe("validation");
  });
});

describe("saving drawings", () => {
  it("bumps the version, refuses stale saves, ignores no-op saves and keeps the previous drawing on failure", async () => {
    const b = await mk();
    const id = b.frames[0].id;
    expect(await sb.saveFrameDrawing(ownerId, orgId, projectId, b.id, id, { baseVersion: 1, drawing: drawing([pen()]) })).toMatchObject({ version: 2 });
    expect(await sb.saveFrameDrawing(ownerId, orgId, projectId, b.id, id, { baseVersion: 2, drawing: drawing([pen()]) })).toMatchObject({ version: 2 }); // unchanged
    expect((await err(sb.saveFrameDrawing(ownerId, orgId, projectId, b.id, id, { baseVersion: 1, drawing: drawing([pen("other")]) }))).code).toBe("conflict");
    expect((await err(sb.saveFrameDrawing(ownerId, orgId, projectId, b.id, id, { baseVersion: 2, drawing: { v: 1, width: 1600, height: 900, shapes: [{ id: "x", type: "blob" }] } }))).code).toBe("validation");
    expect((await err(sb.saveFrameDrawing(ownerId, orgId, projectId, b.id, id, { baseVersion: 2, drawing: drawing([], "9:16") }))).code).toBe("validation");
    const v = await sb.getStoryboard(ownerId, orgId, projectId, b.id);
    expect(v.frames[0]).toMatchObject({ version: 2 });
    expect(v.frames[0].drawing.shapes.map((s) => s.id)).toEqual(["s1"]);
  });
  it("two simultaneous saves from the same version: exactly one wins", async () => {
    const b = await mk();
    const id = b.frames[0].id;
    const r = await Promise.allSettled([
      sb.saveFrameDrawing(ownerId, orgId, projectId, b.id, id, { baseVersion: 1, drawing: drawing([pen("a")]) }),
      sb.saveFrameDrawing(ownerId, orgId, projectId, b.id, id, { baseVersion: 1, drawing: drawing([pen("b")]) }),
    ]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(r.filter((x) => x.status === "rejected")).toHaveLength(1);
  });
  it("only accepts reference images that are live image uploads of this organization", async () => {
    const b = await mk();
    const id = b.frames[0].id;
    const mkAsset = (organizationId: string, contentType: string, deletedAt: Date | null = null) =>
      MediaAsset.create({ organizationId, uploadedBy: ownerId, purpose: "media", objectKey: `org/${organizationId}/${Math.random()}`, fileName: "ref", contentType, sizeBytes: 10, deletedAt });
    const img = (assetId: string): Shape => ({ id: "i", type: "image", assetId, x: 0, y: 0, w: 100, h: 100, opacity: 1 });
    const good = await mkAsset(orgId, "image/png");
    expect(await sb.saveFrameDrawing(ownerId, orgId, projectId, b.id, id, { baseVersion: 1, drawing: drawing([img(good.id)]) })).toMatchObject({ version: 2 });
    for (const asset of [await mkAsset(otherOrgId, "image/png"), await mkAsset(orgId, "application/pdf"), await mkAsset(orgId, "image/png", new Date())])
      expect((await err(sb.saveFrameDrawing(ownerId, orgId, projectId, b.id, id, { baseVersion: 2, drawing: drawing([img(asset.id)]) }))).code).toBe("validation");
    expect((await err(sb.saveFrameDrawing(ownerId, orgId, projectId, b.id, id, { baseVersion: 2, drawing: drawing([img("nope")]) }))).code).toBe("validation");
  });
  it("rejects drawings over the size limit", async () => {
    const b = await mk();
    const big: Shape[] = Array.from({ length: 400 }, (_, i) => ({ id: `s${i}`, type: "pen", color: "#1f2328", width: 4, points: Array.from({ length: 4000 }, (_, k) => [k + Math.random(), k + Math.random()] as [number, number]) }));
    expect((await err(sb.saveFrameDrawing(ownerId, orgId, projectId, b.id, b.frames[0].id, { baseVersion: 1, drawing: drawing(big) }))).code).toBe("validation");
  });
});

describe("scene links", () => {
  it("links a frame or sequence to a real scene of a project screenplay, and refuses anything else", async () => {
    const script = await scripts.createScript(ownerId, orgId, projectId, { kind: "screenplay", title: "Draft" });
    const doc = parseFountain("INT. KITCHEN - NIGHT\n\nBob.\n");
    await scripts.saveScript(ownerId, orgId, script.id, { baseVersion: 1, content: doc });
    const sceneBlockId = doc.blocks.find((x) => x.type === "scene_heading")!.id;
    const b = await mk();
    const f = b.frames[0].id;
    expect((await sb.updateFrameMeta(ownerId, orgId, projectId, b.id, f, { scene: { scriptId: script.id, sceneBlockId } })).scene).toEqual({ scriptId: script.id, sceneBlockId });
    expect((await sb.updateSequence(ownerId, orgId, projectId, b.id, b.sequences[0].id, { scene: { scriptId: script.id, sceneBlockId } })).scene).toEqual({ scriptId: script.id, sceneBlockId });
    expect((await err(sb.updateFrameMeta(ownerId, orgId, projectId, b.id, f, { scene: { scriptId: script.id, sceneBlockId: "ghost" } }))).code).toBe("validation");
    expect((await err(sb.updateFrameMeta(ownerId, orgId, projectId, b.id, f, { scene: { scriptId: "nope", sceneBlockId } }))).code).toBe("validation");
    // a script from another project of the same organization
    const p2 = (await projects.createProject(ownerId, orgId, { title: "Other", type: "short_film" })).id;
    const s2 = await scripts.createScript(ownerId, orgId, p2, { kind: "screenplay", title: "Elsewhere" });
    expect((await err(sb.updateFrameMeta(ownerId, orgId, projectId, b.id, f, { scene: { scriptId: s2.id, sceneBlockId } }))).code).toBe("validation");
    expect((await sb.updateFrameMeta(ownerId, orgId, projectId, b.id, f, { scene: null })).scene).toBeNull();
  });
});

describe("archived projects", () => {
  it("are read-only but still readable", async () => {
    const b = await mk();
    await projects.archiveProject(ownerId, orgId, projectId);
    expect((await err(sb.createStoryboard(ownerId, orgId, projectId, { title: "x", aspect: "16:9" }))).code).toBe("conflict");
    expect((await err(sb.saveFrameDrawing(ownerId, orgId, projectId, b.id, b.frames[0].id, { baseVersion: 1, drawing: drawing([pen()]) }))).code).toBe("conflict");
    expect((await err(sb.createFrame(ownerId, orgId, projectId, b.id, b.sequences[0].id))).code).toBe("conflict");
    expect((await sb.getStoryboard(ownerId, orgId, projectId, b.id)).frames).toHaveLength(1);
  });
});

describe("tenancy", () => {
  it("another organization cannot read or change anything, whatever ids it guesses", async () => {
    const b = await mk();
    const f = b.frames[0].id;
    const s = b.sequences[0].id;
    const calls: (() => Promise<unknown>)[] = [
      () => sb.listStoryboards(otherOwnerId, orgId, projectId),
      () => sb.getStoryboard(otherOwnerId, orgId, projectId, b.id),
      () => sb.createStoryboard(otherOwnerId, orgId, projectId, { title: "x", aspect: "16:9" }),
      () => sb.updateStoryboard(otherOwnerId, orgId, projectId, b.id, { title: "x" }),
      () => sb.deleteStoryboard(otherOwnerId, orgId, projectId, b.id),
      () => sb.createSequence(otherOwnerId, orgId, projectId, b.id, {}),
      () => sb.updateSequence(otherOwnerId, orgId, projectId, b.id, s, { title: "x" }),
      () => sb.deleteSequence(otherOwnerId, orgId, projectId, b.id, s),
      () => sb.createFrame(otherOwnerId, orgId, projectId, b.id, s),
      () => sb.duplicateFrame(otherOwnerId, orgId, projectId, b.id, f),
      () => sb.updateFrameMeta(otherOwnerId, orgId, projectId, b.id, f, { description: "x" }),
      () => sb.saveFrameDrawing(otherOwnerId, orgId, projectId, b.id, f, { baseVersion: 1, drawing: drawing([pen()]) }),
      () => sb.deleteFrame(otherOwnerId, orgId, projectId, b.id, f),
      () => sb.reorderStoryboard(otherOwnerId, orgId, projectId, b.id, { sequences: [{ id: s, frameIds: [f] }] }),
      // in their own organization, with our ids
      () => sb.getStoryboard(otherOwnerId, otherOrgId, projectId, b.id),
      () => sb.saveFrameDrawing(otherOwnerId, otherOrgId, projectId, b.id, f, { baseVersion: 1, drawing: drawing([pen()]) }),
      () => sb.deleteStoryboard(otherOwnerId, otherOrgId, projectId, b.id),
    ];
    for (const c of calls) expect((await err(c())).code).toBe("not_found");
    const v = await sb.getStoryboard(ownerId, orgId, projectId, b.id);
    expect(v.title).toBe("Act one");
    expect(v.frames[0].version).toBe(1);
  });
  it("a storyboard is only reachable through its own project", async () => {
    const b = await mk();
    const p2 = (await projects.createProject(ownerId, orgId, { title: "Other", type: "short_film" })).id;
    expect((await err(sb.getStoryboard(ownerId, orgId, p2, b.id))).code).toBe("not_found");
    expect((await err(sb.deleteStoryboard(ownerId, orgId, p2, b.id))).code).toBe("not_found");
  });
});

describe("permissions", () => {
  it("everyone but crew-less viewers can read; creative and production roles can edit; client viewers can only view", async () => {
    const b = await mk();
    const editors: Role[] = ["owner", "administrator", "producer", "production_manager", "director", "assistant_director", "department_head", "agency_producer", "screenwriter", "copywriter_creative", "content_creator", "social_producer"];
    for (const role of ROLES) {
      const u = await mkUser(`u-${role}`);
      await addMember(orgId, u.id, role);
      expect(roleHas(role, "storyboard:view"), `${role} view`).toBe(true);
      expect(roleHas(role, "storyboard:edit"), `${role} edit`).toBe(editors.includes(role));
      await sb.getStoryboard(u.id, orgId, projectId, b.id);
      const create = sb.createFrame(u.id, orgId, projectId, b.id, b.sequences[0].id);
      if (editors.includes(role)) await create;
      else expect((await err(create)).code).toBe("forbidden");
    }
  });
});
