import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import { Shot } from "@/server/database/models/shot";
import { StoryboardFrame } from "@/server/database/models/storyboard";
import { AppError } from "@/server/errors";
import { ROLES, roleHas, type Role } from "@/server/permissions/defaults";
import * as orgs from "@/modules/organizations/service";
import * as projects from "@/modules/projects/service";
import * as scripts from "@/modules/scripts/service";
import * as sb from "@/modules/storyboards/service";
import * as fp from "@/modules/floorplans/service";
import * as sl from "@/modules/shots/service";
import { DEFAULT_VIEW, arrange } from "@/modules/shots/view";
import * as schedule from "@/modules/schedule/service";
import { exportShotList } from "@/modules/shots/export";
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

let ownerId: string, orgId: string, projectId: string, otherOwnerId: string, otherOrgId: string, otherProjectId: string;
const mk = (title = "Day 1") => sl.createShotList(ownerId, orgId, projectId, { title });
const exportShotListText = async (listId: string) => (await exportShotList(ownerId, orgId, projectId, listId, "csv")).body;
const order = async (listId: string) => (await sl.getShotList(ownerId, orgId, projectId, listId)).shots.map((s) => s.description);

beforeEach(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
  ownerId = (await mkUser("owner")).id;
  orgId = (await orgs.createOrganization(ownerId, { name: "Acme" })).id;
  projectId = (await projects.createProject(ownerId, orgId, { title: "Film", type: "short_film" })).id;
  otherOwnerId = (await mkUser("other")).id;
  otherOrgId = (await orgs.createOrganization(otherOwnerId, { name: "Rival" })).id;
  otherProjectId = (await projects.createProject(otherOwnerId, otherOrgId, { title: "Theirs", type: "short_film" })).id;
});
afterAll(() => sequelize.close());

describe("shot lists", () => {
  it("starts with one blank planned shot and lists with progress", async () => {
    const l = await mk();
    expect(l.shots).toHaveLength(1);
    expect(l.shots[0]).toMatchObject({ position: 1, status: "planned", priority: "normal", frameId: null, floorPlanId: null, scene: null });
    await sl.updateShot(ownerId, orgId, projectId, l.id, l.shots[0].id, { status: "shot" });
    await sl.createShot(ownerId, orgId, projectId, l.id, {});
    expect(await sl.listShotLists(ownerId, orgId, projectId)).toMatchObject([{ title: "Day 1", shotCount: 2, shotDone: 1 }]);
    expect((await err(sl.createShotList(ownerId, orgId, projectId, { title: "  " }))).code).toBe("validation");
  });

  it("creates, edits and clears every shot field with validation", async () => {
    const l = await mk();
    const id = l.shots[0].id;
    const s = await sl.updateShot(ownerId, orgId, projectId, l.id, id, {
      description: "  Bob pours the tea ",
      shotSize: "cu",
      cameraAngle: "low",
      cameraMovement: "dolly",
      lens: "50mm",
      cameraSetup: "A cam",
      framing: "Tight on hands",
      durationSeconds: 65,
      equipment: "Dolly, track",
      lightingNotes: "Warm practical",
      audioNotes: "Kettle whistle",
      departmentNotes: "Art: two cups",
      priority: "must",
      status: "ready",
      shootingDay: 2,
    });
    expect(s).toMatchObject({ description: "Bob pours the tea", shotSize: "cu", cameraAngle: "low", cameraMovement: "dolly", durationSeconds: 65, priority: "must", status: "ready", shootingDay: 2 });
    const cleared = await sl.updateShot(ownerId, orgId, projectId, l.id, id, { description: "", shotSize: null, durationSeconds: null, shootingDay: null });
    expect(cleared).toMatchObject({ description: null, shotSize: null, durationSeconds: null, shootingDay: null, lens: "50mm" });
    for (const bad of [{ shotSize: "huge" }, { cameraAngle: "x" }, { cameraMovement: "x" }, { priority: "urgent" }, { status: "done" }, { durationSeconds: 3601 }, { durationSeconds: -1 }, { durationSeconds: 1.5 }, { shootingDay: 0 }, { shootingDay: 1000 }, { description: "x".repeat(2001) }, { lens: "x".repeat(201) }]) {
      expect((await err(sl.updateShot(ownerId, orgId, projectId, l.id, id, bad))).code, JSON.stringify(bad).slice(0, 40)).toBe("validation");
    }
  });

  it("adds shots at the end or after another, duplicates, deletes and keeps numbers dense", async () => {
    const l = await mk();
    const a = l.shots[0].id;
    await sl.updateShot(ownerId, orgId, projectId, l.id, a, { description: "A", status: "shot" });
    const c = await sl.createShot(ownerId, orgId, projectId, l.id, { description: "C" });
    const b = await sl.createShot(ownerId, orgId, projectId, l.id, { description: "B", afterShotId: a });
    expect(await order(l.id)).toEqual(["A", "B", "C"]);
    expect((await sl.getShotList(ownerId, orgId, projectId, l.id)).shots.map((s) => s.position)).toEqual([1, 2, 3]);
    const copy = await sl.duplicateShot(ownerId, orgId, projectId, l.id, a);
    expect(copy).toMatchObject({ description: "A", status: "planned", position: 2 });
    expect(await order(l.id)).toEqual(["A", "A", "B", "C"]);
    await sl.deleteShot(ownerId, orgId, projectId, l.id, b.id);
    expect((await sl.getShotList(ownerId, orgId, projectId, l.id)).shots.map((s) => s.position)).toEqual([1, 2, 3]);
    await sl.deleteShot(ownerId, orgId, projectId, l.id, copy.id);
    await sl.deleteShot(ownerId, orgId, projectId, l.id, c.id);
    expect((await err(sl.deleteShot(ownerId, orgId, projectId, l.id, a))).code).toBe("conflict");
  });

  it("lets a shot carry its own number, which survives moves, is not copied, and is exported", async () => {
    const l = await mk();
    const a = l.shots[0].id;
    const b = await sl.createShot(ownerId, orgId, projectId, l.id, { description: "B" });
    const set = await sl.updateShot(ownerId, orgId, projectId, l.id, a, { shotNumber: "12A", description: "A" });
    expect(set).toMatchObject({ number: "12A", position: 1 });
    expect(b.number).toBe("2");
    await sl.reorderShots(ownerId, orgId, projectId, l.id, { ids: [b.id, a] });
    const after = (await sl.getShotList(ownerId, orgId, projectId, l.id)).shots;
    expect(after.map((s) => s.number)).toEqual(["1", "12A"]);
    expect((await sl.duplicateShot(ownerId, orgId, projectId, l.id, a)).number).toBe("3");
    expect((await sl.getShotList(ownerId, orgId, projectId, l.id)).shots.find((s) => s.id === a)!.number).toBe("12A");
    expect((await err(sl.updateShot(ownerId, orgId, projectId, l.id, a, { shotNumber: "bad number!" }))).code).toBe("validation");
    expect((await err(sl.updateShot(ownerId, orgId, projectId, l.id, a, { shotNumber: "x".repeat(13) }))).code).toBe("validation");
    expect((await exportShotListText(l.id)).split(String.fromCharCode(13, 10))[2].startsWith("12A,")).toBe(true);
    expect((await sl.updateShot(ownerId, orgId, projectId, l.id, a, { shotNumber: "" })).number).toBe("2");
  });

  it("takes a shot's day from the schedule when its scene is planned on a shooting day", async () => {
    const script = await scripts.createScript(ownerId, orgId, projectId, { title: "Draft", kind: "screenplay" });
    await scripts.saveScript(ownerId, orgId, script.id, { baseVersion: script.version, content: parseFountain("INT. KITCHEN - NIGHT\n\nBob stirs.\n\nEXT. STREET - DAY\n\nAmy runs.") });
    const heads = ((await scripts.getScript(ownerId, orgId, script.id)).content as { blocks: { id: string; type: string }[] }).blocks.filter((b) => b.type === "scene_heading");
    const sch = await schedule.createSchedule(ownerId, orgId, projectId, { title: "Main" });
    await schedule.createDay(ownerId, orgId, projectId, sch.id, { kind: "prep", date: "2026-06-01" });
    await schedule.createDay(ownerId, orgId, projectId, sch.id, { kind: "shoot", date: "2026-06-02" });
    const second = await schedule.createDay(ownerId, orgId, projectId, sch.id, { kind: "shoot", date: "2026-06-03" });
    await schedule.createStrip(ownerId, orgId, projectId, sch.id, { kind: "scene", dayId: second.id, sceneBlockId: heads[0].id });
    const l = await mk();
    const a = l.shots[0].id;
    const b = (await sl.createShot(ownerId, orgId, projectId, l.id, { description: "unplanned scene" })).id;
    await sl.updateShot(ownerId, orgId, projectId, l.id, a, { scene: { scriptId: script.id, sceneBlockId: heads[0].id }, shootingDay: 9 });
    await sl.updateShot(ownerId, orgId, projectId, l.id, b, { scene: { scriptId: script.id, sceneBlockId: heads[1].id }, shootingDay: 4 });
    const shots = (await sl.getShotList(ownerId, orgId, projectId, l.id)).shots;
    expect(shots[0].scheduledDay).toEqual({ number: 2, date: "2026-06-03" });
    expect(shots[0].shootingDay).toBe(9);
    expect(shots[1].scheduledDay).toBeNull();
    const csvRows = (await exportShotListText(l.id)).split(String.fromCharCode(13, 10));
    expect(csvRows[1].split(",").includes("2")).toBe(true);
    const grouped = arrange(shots, { ...DEFAULT_VIEW, group: "day" }, () => "");
    expect(grouped.map((g) => g.label)).toEqual(["Day 2", "Day 4"]);
  });

  it("changes or removes several shots at once, all or nothing", async () => {
    const l = await mk();
    const a = l.shots[0].id;
    const b = (await sl.createShot(ownerId, orgId, projectId, l.id, { description: "B" })).id;
    const c = (await sl.createShot(ownerId, orgId, projectId, l.id, { description: "C" })).id;
    expect(await sl.bulkUpdateShots(ownerId, orgId, projectId, l.id, { ids: [a, b], patch: { status: "shot", shootingDay: 3, priority: "must" } })).toEqual({ updated: 2 });
    const shots = (await sl.getShotList(ownerId, orgId, projectId, l.id)).shots;
    expect(shots.map((s) => [s.status, s.shootingDay, s.priority])).toEqual([["shot", 3, "must"], ["shot", 3, "must"], ["planned", null, "normal"]]);
    expect((await err(sl.bulkUpdateShots(ownerId, orgId, projectId, l.id, { ids: [a, "00000000-0000-4000-8000-000000000000"], patch: { status: "planned" } }))).code).toBe("not_found");
    expect((await sl.getShotList(ownerId, orgId, projectId, l.id)).shots[0].status).toBe("shot");
    expect((await err(sl.bulkUpdateShots(ownerId, orgId, projectId, l.id, { ids: [a], patch: {} }))).code).toBe("validation");
    expect((await err(sl.bulkUpdateShots(ownerId, orgId, projectId, l.id, { ids: [a], patch: { description: "nope" } }))).code).toBe("validation");
    expect((await err(sl.bulkUpdateShots(ownerId, orgId, projectId, l.id, { ids: [a], patch: { shootingDay: 0 } }))).code).toBe("validation");
    expect((await err(sl.bulkDeleteShots(ownerId, orgId, projectId, l.id, { ids: [a, b, c] }))).code).toBe("conflict");
    expect(await sl.bulkDeleteShots(ownerId, orgId, projectId, l.id, { ids: [a, c] })).toEqual({ deleted: 2 });
    expect((await sl.getShotList(ownerId, orgId, projectId, l.id)).shots.map((s) => [s.id, s.position])).toEqual([[b, 1]]);
    expect((await err(sl.bulkUpdateShots(otherOwnerId, otherOrgId, projectId, l.id, { ids: [b], patch: { status: "planned" } }))).code).toBe("not_found");
  });

  it("reorders only with the complete set of shots", async () => {
    const l = await mk();
    const a = l.shots[0].id;
    await sl.updateShot(ownerId, orgId, projectId, l.id, a, { description: "A" });
    const b = await sl.createShot(ownerId, orgId, projectId, l.id, { description: "B" });
    const c = await sl.createShot(ownerId, orgId, projectId, l.id, { description: "C" });
    await sl.reorderShots(ownerId, orgId, projectId, l.id, { ids: [c.id, a, b.id] });
    expect(await order(l.id)).toEqual(["C", "A", "B"]);
    for (const ids of [[a, b.id], [a, a, b.id], [a, b.id, c.id, c.id], [a, b.id, "00000000-0000-4000-8000-000000000000"]]) {
      expect((await err(sl.reorderShots(ownerId, orgId, projectId, l.id, { ids }))).code).toBe("validation");
    }
    expect(await order(l.id)).toEqual(["C", "A", "B"]);
  });

  it("links to a scene, storyboard frame and floor plan, and refuses foreign or invented ones", async () => {
    const script = await scripts.createScript(ownerId, orgId, projectId, { title: "Draft", kind: "screenplay" });
    await scripts.saveScript(ownerId, orgId, script.id, { baseVersion: script.version, content: parseFountain("INT. KITCHEN - NIGHT\n\nBob stirs the pot.") });
    const blockId = ((await scripts.getScript(ownerId, orgId, script.id)).content as { blocks: { id: string; type: string }[] }).blocks.find((b) => b.type === "scene_heading")!.id;
    const board = await sb.createStoryboard(ownerId, orgId, projectId, { title: "Board", aspect: "16:9" });
    const plan = await fp.createFloorPlan(ownerId, orgId, projectId, { title: "Kitchen" });
    const l = await mk();
    const id = l.shots[0].id;
    const s = await sl.updateShot(ownerId, orgId, projectId, l.id, id, { scene: { scriptId: script.id, sceneBlockId: blockId }, frameId: board.frames[0].id, floorPlanId: plan.id });
    expect(s).toMatchObject({ scene: { scriptId: script.id, sceneBlockId: blockId }, frameId: board.frames[0].id, floorPlanId: plan.id });
    const view = await sl.getShotList(ownerId, orgId, projectId, l.id);
    expect(view.scenes.map((x) => x.label)).toEqual([expect.stringContaining("KITCHEN")]);
    expect(view.frames[board.frames[0].id]).toMatchObject({ storyboardId: board.id, storyboardTitle: "Board", aspect: "16:9" });
    expect(view.floorPlans[plan.id]).toEqual({ id: plan.id, title: "Kitchen" });

    const theirBoard = await sb.createStoryboard(otherOwnerId, otherOrgId, otherProjectId, { title: "Theirs", aspect: "16:9" });
    const theirPlan = await fp.createFloorPlan(otherOwnerId, otherOrgId, otherProjectId, { title: "Theirs" });
    const sameOrgOtherProject = await projects.createProject(ownerId, orgId, { title: "Second", type: "short_film" });
    const strayPlan = await fp.createFloorPlan(ownerId, orgId, sameOrgOtherProject.id, { title: "Stray" });
    const strayBoard = await sb.createStoryboard(ownerId, orgId, sameOrgOtherProject.id, { title: "Stray", aspect: "16:9" });
    for (const bad of [
      { frameId: theirBoard.frames[0].id },
      { frameId: strayBoard.frames[0].id },
      { frameId: "nope" },
      { floorPlanId: theirPlan.id },
      { floorPlanId: strayPlan.id },
      { floorPlanId: "nope" },
      { scene: { scriptId: script.id, sceneBlockId: "nope" } },
    ]) {
      expect((await err(sl.updateShot(ownerId, orgId, projectId, l.id, id, bad))).code, JSON.stringify(bad).slice(0, 50)).toBe("validation");
    }
    expect(await sl.updateShot(ownerId, orgId, projectId, l.id, id, { frameId: null, floorPlanId: null, scene: null })).toMatchObject({ frameId: null, floorPlanId: null, scene: null });
  });

  it("keeps the shot when its frame or plan is deleted", async () => {
    const board = await sb.createStoryboard(ownerId, orgId, projectId, { title: "Board", aspect: "16:9" });
    const plan = await fp.createFloorPlan(ownerId, orgId, projectId, { title: "Kitchen" });
    const l = await mk();
    await sl.updateShot(ownerId, orgId, projectId, l.id, l.shots[0].id, { frameId: board.frames[0].id, floorPlanId: plan.id });
    await sb.deleteStoryboard(ownerId, orgId, projectId, board.id);
    await fp.deleteFloorPlan(ownerId, orgId, projectId, plan.id);
    expect((await sl.getShotList(ownerId, orgId, projectId, l.id)).shots[0]).toMatchObject({ frameId: null, floorPlanId: null });
  });

  it("offers the project's frames and plans as link targets", async () => {
    expect(await sl.listLinkTargets(ownerId, orgId, projectId)).toEqual({ storyboards: [], floorPlans: [] });
    const board = await sb.createStoryboard(ownerId, orgId, projectId, { title: "Board", aspect: "16:9" });
    await fp.createFloorPlan(ownerId, orgId, projectId, { title: "Kitchen" });
    await sb.createFrame(ownerId, orgId, projectId, board.id, board.sequences[0].id);
    const t = await sl.listLinkTargets(ownerId, orgId, projectId);
    expect(t.storyboards).toHaveLength(1);
    expect(t.storyboards[0].frames.map((f) => f.label)).toEqual(["Sequence 1 · frame 1", "Sequence 1 · frame 2"]);
    expect(t.floorPlans.map((p) => p.title)).toEqual(["Kitchen"]);
  });

  it("makes a storyboard frame for a shot, in the sequence of its scene, carrying its description", async () => {
    const l = await mk();
    const id = l.shots[0].id;
    expect((await err(sl.createShotFrame(ownerId, orgId, projectId, l.id, id, {}))).code).toBe("conflict"); // no storyboard yet
    const script = await scripts.createScript(ownerId, orgId, projectId, { title: "Draft", kind: "screenplay" });
    await scripts.saveScript(ownerId, orgId, script.id, { baseVersion: script.version, content: parseFountain("INT. KITCHEN - NIGHT\n\nBob stirs the pot.") });
    const blockId = ((await scripts.getScript(ownerId, orgId, script.id)).content as { blocks: { id: string; type: string }[] }).blocks.find((b) => b.type === "scene_heading")!.id;
    const board = await sb.createStoryboard(ownerId, orgId, projectId, { title: "Board", aspect: "16:9" });
    const kitchen = await sb.createSequence(ownerId, orgId, projectId, board.id, { title: "Kitchen", scene: { scriptId: script.id, sceneBlockId: blockId } });
    await sb.createSequence(ownerId, orgId, projectId, board.id, { title: "Garden" });
    await sl.updateShot(ownerId, orgId, projectId, l.id, id, { description: "Close on the kettle", scene: { scriptId: script.id, sceneBlockId: blockId } });
    const made = await sl.createShotFrame(ownerId, orgId, projectId, l.id, id, {});
    const frame = await StoryboardFrame.findByPk(made.frameId);
    expect(frame).toMatchObject({ sequenceId: kitchen.id, description: "Close on the kettle", organizationId: orgId });
    expect((await sl.getShotList(ownerId, orgId, projectId, l.id)).shots[0].frameId).toBe(made.frameId);
    expect((await err(sl.createShotFrame(ownerId, orgId, projectId, l.id, id, {}))).code).toBe("conflict"); // already has one
    const second = await sl.createShot(ownerId, orgId, projectId, l.id, { description: "Wide" });
    expect((await err(sl.createShotFrame(ownerId, orgId, projectId, l.id, second.id, { storyboardId: "nope" }))).code).toBe("validation");
    const theirs = await sb.createStoryboard(otherOwnerId, otherOrgId, otherProjectId, { title: "Theirs", aspect: "16:9" });
    expect((await err(sl.createShotFrame(ownerId, orgId, projectId, l.id, second.id, { storyboardId: theirs.id }))).code).toBe("validation");
  });

  it("exports a spreadsheet with readable labels, a byte-order mark and defused formulas", async () => {
    const board = await sb.createStoryboard(ownerId, orgId, projectId, { title: "Board", aspect: "16:9" });
    const l = await mk("Night, shoot");
    await sl.updateShot(ownerId, orgId, projectId, l.id, l.shots[0].id, { description: "=HYPERLINK(\"x\")", shotSize: "ecu", durationSeconds: 65, priority: "must", status: "ready", frameId: board.frames[0].id, equipment: "Line one,\nline two" });
    const f = await exportShotList(ownerId, orgId, projectId, l.id, "csv");
    expect(f).toMatchObject({ filename: "Night-shoot.csv", contentType: "text/csv; charset=utf-8" });
    expect(f.body.charCodeAt(0)).toBe(0xfeff);
    const lines = f.body.slice(1).split("\r\n");
    expect(lines[0]).toBe("Shot,Scene,Description,Size,Angle,Movement,Lens,Camera setup,Framing,Seconds,Length,Equipment,Lighting,Audio,Department notes,Priority,Status,Shooting day,Storyboard frame,Floor plan");
    expect(f.body).toContain("'=HYPERLINK");
    expect(f.body).toContain("Extreme close-up");
    expect(f.body).toContain("1:05");
    expect(f.body).toContain("Must get");
    expect(f.body).toContain("Board · Sequence 1 · frame 1");
    expect(f.body).toContain('"Line one,\nline two"');
    expect((await err(exportShotList(ownerId, orgId, projectId, l.id, "pdf"))).code).toBe("validation");
  });

  it("renames, deletes and is read-only in an archived project", async () => {
    const l = await mk();
    expect(await sl.updateShotList(ownerId, orgId, projectId, l.id, { title: "Day 2" })).toEqual({ title: "Day 2" });
    await sl.createShot(ownerId, orgId, projectId, l.id, {});
    await sl.deleteShotList(ownerId, orgId, projectId, l.id);
    expect(await Shot.count({ where: { organizationId: orgId } })).toBe(0);
    const l2 = await mk("Again");
    await projects.archiveProject(ownerId, orgId, projectId);
    expect((await sl.getShotList(ownerId, orgId, projectId, l2.id)).title).toBe("Again");
    for (const run of [() => mk(), () => sl.updateShot(ownerId, orgId, projectId, l2.id, l2.shots[0].id, { status: "shot" }), () => sl.createShot(ownerId, orgId, projectId, l2.id, {}), () => sl.deleteShotList(ownerId, orgId, projectId, l2.id)]) {
      expect((await err(run())).code).toBe("conflict");
    }
  });

  it("enforces the shot limit", async () => {
    const l = await mk();
    const rows = Array.from({ length: 499 }, (_, i) => ({ organizationId: orgId, shotListId: l.id, position: i + 2 }));
    await Shot.bulkCreate(rows);
    expect((await err(sl.createShot(ownerId, orgId, projectId, l.id, {}))).code).toBe("validation");
    expect((await err(sl.duplicateShot(ownerId, orgId, projectId, l.id, l.shots[0].id))).code).toBe("validation");
  });

  it("follows the permissions: edit roles write, everyone who can open the project reads, other organizations see nothing", async () => {
    const l = await mk();
    const shotId = l.shots[0].id;
    const editors: Role[] = ["owner", "administrator", "producer", "production_manager", "director", "assistant_director", "department_head", "agency_producer", "screenwriter", "copywriter_creative", "content_creator", "social_producer"];
    for (const role of ROLES) {
      const u = await mkUser(`r-${role}`);
      await addMember(orgId, u.id, role);
      expect(roleHas(role, "shotlist:edit"), `${role} edit`).toBe(editors.includes(role));
      const make = sl.createShotList(u.id, orgId, projectId, { title: `by ${role}` });
      if (editors.includes(role)) await make;
      else expect((await err(make)).code, role).toBe("forbidden");
      const read = sl.getShotList(u.id, orgId, projectId, l.id);
      if (roleHas(role, "shotlist:view")) await read;
      else expect((await err(read)).code, role).toBe("forbidden");
      if (!editors.includes(role)) {
        for (const run of [() => sl.updateShot(u.id, orgId, projectId, l.id, shotId, { status: "shot" }), () => sl.createShot(u.id, orgId, projectId, l.id, {}), () => sl.deleteShot(u.id, orgId, projectId, l.id, shotId), () => sl.duplicateShot(u.id, orgId, projectId, l.id, shotId), () => sl.reorderShots(u.id, orgId, projectId, l.id, { ids: [shotId] }), () => sl.deleteShotList(u.id, orgId, projectId, l.id)]) {
          expect((await err(run())).code, role).toBe("forbidden");
        }
      }
    }
    // Viewing needs the shot list permission, and the client viewer has it.
    expect(roleHas("client_viewer", "shotlist:view")).toBe(true);
    expect(roleHas("client_viewer", "shotlist:edit")).toBe(false);
  });

  it("is invisible across organizations and projects (IDOR)", async () => {
    const l = await mk();
    const shotId = l.shots[0].id;
    const theirs = await sl.createShotList(otherOwnerId, otherOrgId, otherProjectId, { title: "Theirs" });
    const calls: [string, () => Promise<unknown>][] = [
      ["get by org", () => sl.getShotList(otherOwnerId, otherOrgId, projectId, l.id)],
      ["get via wrong project", () => sl.getShotList(otherOwnerId, otherOrgId, otherProjectId, l.id)],
      ["list", () => sl.listShotLists(otherOwnerId, otherOrgId, projectId)],
      ["targets", () => sl.listLinkTargets(otherOwnerId, otherOrgId, projectId)],
      ["create", () => sl.createShotList(otherOwnerId, otherOrgId, projectId, { title: "x" })],
      ["rename", () => sl.updateShotList(otherOwnerId, otherOrgId, otherProjectId, l.id, { title: "x" })],
      ["delete list", () => sl.deleteShotList(otherOwnerId, otherOrgId, otherProjectId, l.id)],
      ["add shot", () => sl.createShot(otherOwnerId, otherOrgId, otherProjectId, l.id, {})],
      ["edit shot", () => sl.updateShot(otherOwnerId, otherOrgId, otherProjectId, l.id, shotId, { status: "shot" })],
      ["delete shot", () => sl.deleteShot(otherOwnerId, otherOrgId, otherProjectId, l.id, shotId)],
      ["duplicate", () => sl.duplicateShot(otherOwnerId, otherOrgId, otherProjectId, l.id, shotId)],
      ["reorder", () => sl.reorderShots(otherOwnerId, otherOrgId, otherProjectId, l.id, { ids: [shotId] })],
      ["make frame", () => sl.createShotFrame(otherOwnerId, otherOrgId, otherProjectId, l.id, shotId, {})],
      ["export", () => exportShotList(otherOwnerId, otherOrgId, otherProjectId, l.id, "csv")],
      ["their shot in my list", () => sl.updateShot(ownerId, orgId, projectId, l.id, theirs.shots[0].id, { status: "shot" })],
    ];
    for (const [name, run] of calls) expect((await err(run())).code, name).toBe("not_found");
    expect((await sl.getShotList(ownerId, orgId, projectId, l.id)).shots[0].status).toBe("planned");
  });

  it("the database refuses bad values", async () => {
    const l = await mk();
    const bad = (col: string, v: string) => sequelize.query(`UPDATE shots SET ${col} = ${v} WHERE shot_list_id = '${l.id}'`);
    await expect(bad("status", "'done'")).rejects.toThrow();
    await expect(bad("priority", "'urgent'")).rejects.toThrow();
    await expect(bad("duration_seconds", "5000")).rejects.toThrow();
    await expect(bad("shooting_day", "0")).rejects.toThrow();
    await expect(bad("status", "'shot'")).resolves.toBeDefined();
  });
});
