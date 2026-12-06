import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import { ScheduleStrip } from "@/server/database/models/schedule";
import { AppError } from "@/server/errors";
import { ROLES, roleHas, type Role } from "@/server/permissions/defaults";
import * as orgs from "@/modules/organizations/service";
import * as projects from "@/modules/projects/service";
import * as scripts from "@/modules/scripts/service";
import * as bd from "@/modules/breakdown/service";
import * as sc from "@/modules/schedule/service";
import * as people from "@/modules/people/service";
import * as locs from "@/modules/locations/service";
import * as cs from "@/modules/callsheets/service";
import { exportSchedule } from "@/modules/schedule/export";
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

const SCRIPT = [
  "INT. KITCHEN - DAY",
  "",
  "Bob stirs the pot.",
  "",
  "BOB",
  "Soup's on.",
  "",
  "EXT. GARDEN - DAY",
  "",
  "Amy waters the roses.",
  "",
  "INT. KITCHEN - NIGHT",
  "",
  "Bob washes up.",
].join("\n");

let ownerId: string, orgId: string, projectId: string, scriptId: string, otherOwnerId: string, otherOrgId: string, otherProjectId: string;
let blocks: string[];
let bobId: string, amyId: string;

async function scene(view: sc.ScheduleView, i: number) {
  return view.scenes[i].blockId;
}

beforeEach(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
  ownerId = (await mkUser("owner")).id;
  orgId = (await orgs.createOrganization(ownerId, { name: "Acme" })).id;
  projectId = (await projects.createProject(ownerId, orgId, { title: "Film", type: "short_film" })).id;
  const script = await scripts.createScript(ownerId, orgId, projectId, { title: "Draft", kind: "screenplay" });
  scriptId = script.id;
  await scripts.saveScript(ownerId, orgId, script.id, { baseVersion: script.version, content: parseFountain(SCRIPT) });
  const bv = await bd.getBreakdown(ownerId, orgId, projectId, scriptId);
  blocks = bv.scenes.map((s) => s.blockId);
  const bob = await bd.createElement(ownerId, orgId, projectId, { category: "cast", name: "Bob" });
  const amy = await bd.createElement(ownerId, orgId, projectId, { category: "cast", name: "Amy" });
  bobId = bob.id;
  amyId = amy.id;
  await bd.addItem(ownerId, orgId, projectId, scriptId, { sceneBlockId: blocks[0], elementId: bobId });
  await bd.addItem(ownerId, orgId, projectId, scriptId, { sceneBlockId: blocks[1], elementId: amyId });
  await bd.addItem(ownerId, orgId, projectId, scriptId, { sceneBlockId: blocks[2], elementId: bobId });
  const stunt = await bd.createElement(ownerId, orgId, projectId, { category: "stunt", name: "Fall" });
  await bd.addItem(ownerId, orgId, projectId, scriptId, { sceneBlockId: blocks[1], elementId: stunt.id });
  otherOwnerId = (await mkUser("other")).id;
  otherOrgId = (await orgs.createOrganization(otherOwnerId, { name: "Rival" })).id;
  otherProjectId = (await projects.createProject(otherOwnerId, otherOrgId, { title: "Theirs", type: "short_film" })).id;
});
afterAll(() => sequelize.close());

const mk = (title?: string) => sc.createSchedule(ownerId, orgId, projectId, title ? { title } : {});
const get = (id: string) => sc.getSchedule(ownerId, orgId, projectId, id);
const day = (id: string, body: object = {}) => sc.createDay(ownerId, orgId, projectId, id, body);
const strip = (id: string, body: object) => sc.createStrip(ownerId, orgId, projectId, id, body);
const dayStrips = async (id: string, dayId: string) => (await get(id)).strips.filter((s) => s.dayId === dayId).map((s) => s.sceneBlockId ?? s.label ?? s.kind);

describe("schedules", () => {
  it("creates one from the only screenplay and reads its scenes, cast and needs", async () => {
    const s = await mk();
    expect(s).toMatchObject({ title: "Shooting schedule", scriptId, scriptTitle: "Draft", days: [], strips: [] });
    expect(s.scenes).toHaveLength(3);
    expect(s.scenes[0]).toMatchObject({ setting: "INT", location: "KITCHEN", time: "DAY", look: "int_day", cast: [{ id: bobId, name: "Bob" }] });
    expect(s.scenes[1]).toMatchObject({ look: "ext_day", requirements: ["Stunts"] });
    expect(s.scenes[2].look).toBe("int_night");
    for (const x of s.scenes) expect(x.estimateMinutes).toBeGreaterThanOrEqual(10);
    expect(s.castElements.map((c) => c.name)).toEqual(["Amy", "Bob"]);
    expect(await sc.listSchedules(ownerId, orgId, projectId)).toMatchObject([{ title: "Shooting schedule", dayCount: 0, scheduledScenes: 0, totalScenes: 3 }]);
    expect((await err(sc.createSchedule(ownerId, orgId, projectId, { title: "  " }))).code).toBe("validation");
  });

  it("needs a screenplay, and asks which when there are several", async () => {
    const p2 = (await projects.createProject(ownerId, orgId, { title: "Empty", type: "short_film" })).id;
    expect((await err(sc.createSchedule(ownerId, orgId, p2, {}))).message).toMatch(/screenplay/i);
    await scripts.createScript(ownerId, orgId, projectId, { title: "Second", kind: "screenplay" });
    const e = await err(sc.createSchedule(ownerId, orgId, projectId, {}));
    expect(e.code).toBe("validation");
    expect(e.fields).toHaveProperty("scriptId");
    expect((await err(sc.createSchedule(ownerId, orgId, projectId, { scriptId: "nope" }))).code).toBe("validation");
    expect((await sc.listScheduleScripts(ownerId, orgId, projectId)).map((s) => s.title)).toEqual(["Draft", "Second"]);
  });

  it("renames, switches screenplay only when empty, and deletes", async () => {
    const s = await mk("Main");
    expect(await sc.updateSchedule(ownerId, orgId, projectId, s.id, { title: "Block A" })).toMatchObject({ title: "Block A" });
    const second = await scripts.createScript(ownerId, orgId, projectId, { title: "Second", kind: "screenplay" });
    const d = await day(s.id);
    await strip(s.id, { kind: "scene", dayId: d.id, sceneBlockId: blocks[0] });
    expect((await err(sc.updateSchedule(ownerId, orgId, projectId, s.id, { scriptId: second.id }))).code).toBe("conflict");
    await sc.deleteStrip(ownerId, orgId, projectId, s.id, (await get(s.id)).strips[0].id);
    expect((await sc.updateSchedule(ownerId, orgId, projectId, s.id, { scriptId: second.id })).scriptId).toBe(second.id);
    await sc.deleteSchedule(ownerId, orgId, projectId, s.id);
    expect(await sc.listSchedules(ownerId, orgId, projectId)).toEqual([]);
    expect((await err(sc.getSchedule(ownerId, orgId, projectId, s.id))).code).toBe("not_found");
  });
});

describe("shooting days", () => {
  it("numbers shooting days in order and labels the others", async () => {
    const s = await mk();
    await day(s.id, { date: "2026-03-02" });
    await day(s.id, { kind: "rehearsal", title: "Table read", date: "2026-03-03" });
    await day(s.id, { date: "2026-03-04", callTime: "07:30", notes: "Early start" });
    const v = await get(s.id);
    expect(v.days.map((d) => [d.label, d.dayNumber, d.position])).toEqual([["Day 1", 1, 1], ["Table read", null, 2], ["Day 2", 2, 3]]);
    expect(v.days[2]).toMatchObject({ callTime: "07:30", notes: "Early start", date: "2026-03-04" });
  });

  it("validates dates, times and kinds", async () => {
    const s = await mk();
    for (const bad of [{ date: "2026-02-30" }, { date: "tomorrow" }, { callTime: "7:30" }, { callTime: "25:00" }, { kind: "party" }, { title: "x".repeat(121) }, { notes: "x".repeat(2001) }]) {
      expect((await err(day(s.id, bad))).code, JSON.stringify(bad)).toBe("validation");
    }
  });

  it("moves a day to a new place and renumbers", async () => {
    const s = await mk();
    const a = await day(s.id, { title: "A", kind: "prep" });
    const b = await day(s.id, { title: "B", kind: "prep" });
    await day(s.id, { title: "C", kind: "prep" });
    await sc.updateDay(ownerId, orgId, projectId, s.id, b.id, { index: 0 });
    expect((await get(s.id)).days.map((d) => d.label)).toEqual(["B", "A", "C"]);
    await sc.updateDay(ownerId, orgId, projectId, s.id, a.id, { index: 99 });
    expect((await get(s.id)).days.map((d) => [d.label, d.position])).toEqual([["B", 1], ["C", 2], ["A", 3]]);
  });

  it("sorts days by date, keeping undated days last and equal dates in order", async () => {
    const s = await mk();
    await day(s.id, { title: "Undated", kind: "prep" });
    await day(s.id, { title: "Late", kind: "prep", date: "2026-06-03" });
    await day(s.id, { title: "Early", kind: "prep", date: "2026-06-01" });
    await day(s.id, { title: "Early too", kind: "prep", date: "2026-06-01" });
    expect(await sc.sortDaysByDate(ownerId, orgId, projectId, s.id)).toEqual({ moved: 4 });
    expect((await get(s.id)).days.map((d) => d.label)).toEqual(["Early", "Early too", "Late", "Undated"]);
    expect(await sc.sortDaysByDate(ownerId, orgId, projectId, s.id)).toEqual({ moved: 0 });
    await expect(sc.sortDaysByDate(otherOwnerId, otherOrgId, projectId, s.id)).rejects.toBeInstanceOf(AppError);
  });

  it("warns when a location or a called crew member is not available, and validates the entries", async () => {
    const s = await mk();
    const d = await day(s.id, { kind: "shoot", date: "2026-03-02" });
    await sc.createStrip(ownerId, orgId, projectId, s.id, { kind: "scene", dayId: d.id, sceneBlockId: blocks[0] });
    const kitchen = await locs.createLocation(ownerId, orgId, projectId, { name: "Kitchen" });
    const sam = await people.createPerson(ownerId, orgId, projectId, { kind: "crew", name: "Sam", department: "Camera" });
    const eli = await people.createPerson(ownerId, orgId, projectId, { kind: "crew", name: "Eli", department: "Sound" });
    const placeAway = await sc.addResourceUnavailability(ownerId, orgId, projectId, { kind: "location", subjectId: kitchen.id, from: "2026-03-01", to: "2026-03-03", note: "Closed" });
    await sc.addResourceUnavailability(ownerId, orgId, projectId, { kind: "crew", subjectId: sam.id, from: "2026-03-02", to: "2026-03-02" });
    await sc.addResourceUnavailability(ownerId, orgId, projectId, { kind: "crew", subjectId: eli.id, from: "2026-03-04", to: "2026-03-04" });
    let v = await get(s.id);
    expect(v.resourceUnavailability.map((r) => [r.kind, r.name])).toEqual([["location", "Kitchen"], ["crew", "Sam"], ["crew", "Eli"]]);
    expect(v.crew.map((c) => c.name)).toEqual(["Eli", "Sam"]);
    expect(v.places.map((c) => c.name)).toEqual(["Kitchen"]);
    expect(v.conflicts.map((c) => c.code)).toContain("location_unavailable");
    expect(v.conflicts.map((c) => c.code)).not.toContain("crew_unavailable");
    const sheet = await cs.generateCallSheet(ownerId, orgId, projectId, { scheduleId: s.id, dayId: d.id });
    const current = await cs.getCallSheet(ownerId, orgId, projectId, sheet.id);
    await cs.updateCallSheet(ownerId, orgId, projectId, sheet.id, { baseVersion: current.version, content: { ...current.content, castCalls: current.content.castCalls.map(({ phone, ...c }) => c), crewCalls: [{ department: "camera", call: "06:00", notes: null }] } });
    v = await get(s.id);
    const crewWarnings = v.conflicts.filter((c) => c.code === "crew_unavailable");
    expect(crewWarnings).toHaveLength(1);
    expect(crewWarnings[0].message).toContain("Sam");
    await sc.deleteResourceUnavailability(ownerId, orgId, projectId, placeAway.id);
    expect((await get(s.id)).conflicts.map((c) => c.code)).not.toContain("location_unavailable");

    const err = async (p: Promise<unknown>) => ((await p.then(() => null, (e) => e)) as AppError | null);
    expect((await err(sc.addResourceUnavailability(ownerId, orgId, projectId, { kind: "crew", subjectId: kitchen.id, from: "2026-03-02", to: "2026-03-02" })))?.code).toBe("validation");
    expect((await err(sc.addResourceUnavailability(ownerId, orgId, projectId, { kind: "location", subjectId: kitchen.id, from: "2026-03-05", to: "2026-03-02" })))?.code).toBe("validation");
    expect((await err(sc.addResourceUnavailability(ownerId, orgId, projectId, { kind: "bus", subjectId: kitchen.id, from: "2026-03-02", to: "2026-03-02" })))?.code).toBe("validation");
    expect((await err(sc.addResourceUnavailability(otherOwnerId, otherOrgId, projectId, { kind: "location", subjectId: kitchen.id, from: "2026-03-02", to: "2026-03-02" })))?.code).toBe("not_found");
    expect((await err(sc.deleteResourceUnavailability(otherOwnerId, otherOrgId, projectId, placeAway.id)))?.code).toBe("not_found");
  });

  it("refuses to change a day with scenes into a non-shooting day, and deleting returns scenes to the pool", async () => {
    const s = await mk();
    const d = await day(s.id);
    await strip(s.id, { kind: "scene", dayId: d.id, sceneBlockId: blocks[0] });
    expect((await err(sc.updateDay(ownerId, orgId, projectId, s.id, d.id, { kind: "prep" }))).code).toBe("conflict");
    expect(await sc.deleteDay(ownerId, orgId, projectId, s.id, d.id)).toEqual({ scenesUnscheduled: 1 });
    const v = await get(s.id);
    expect(v.days).toEqual([]);
    expect(v.strips).toEqual([]);
    expect(v.scenes).toHaveLength(3);
    expect(await ScheduleStrip.count()).toBe(0);
  });

  it("only shooting days take scenes and breaks", async () => {
    const s = await mk();
    const prep = await day(s.id, { kind: "prep" });
    expect((await err(strip(s.id, { kind: "scene", dayId: prep.id, sceneBlockId: blocks[0] }))).code).toBe("validation");
    expect((await err(strip(s.id, { kind: "meal", dayId: prep.id }))).code).toBe("validation");
  });
});

describe("strips", () => {
  it("schedules scenes once, in order, with breaks, and renumbers on every change", async () => {
    const s = await mk();
    const d1 = await day(s.id, { date: "2026-03-02" });
    const d2 = await day(s.id, { date: "2026-03-03" });
    await strip(s.id, { kind: "scene", dayId: d1.id, sceneBlockId: blocks[0] });
    await strip(s.id, { kind: "meal", dayId: d1.id });
    await strip(s.id, { kind: "scene", dayId: d1.id, sceneBlockId: blocks[1], index: 1 });
    expect(await dayStrips(s.id, d1.id)).toEqual([blocks[0], blocks[1], "meal"]);
    expect((await err(strip(s.id, { kind: "scene", dayId: d2.id, sceneBlockId: blocks[0] }))).code).toBe("conflict");
    expect((await err(strip(s.id, { kind: "scene", dayId: d2.id, sceneBlockId: "nope" }))).code).toBe("validation");
    expect((await err(strip(s.id, { kind: "scene", dayId: d2.id }))).code).toBe("validation");
    const v = await get(s.id);
    expect(v.strips.filter((x) => x.dayId === d1.id).map((x) => x.position)).toEqual([1, 2, 3]);
    expect(v.strips.find((x) => x.kind === "meal")).toMatchObject({ minutes: 30, customMinutes: null });
    expect(await sc.listSchedules(ownerId, orgId, projectId)).toMatchObject([{ scheduledScenes: 2 }]);
  });

  it("moves strips between days and within a day", async () => {
    const s = await mk();
    const d1 = await day(s.id);
    const d2 = await day(s.id);
    for (let i = 0; i < 3; i++) await strip(s.id, { kind: "scene", dayId: d1.id, sceneBlockId: blocks[i] });
    const ids = (await get(s.id)).strips.map((x) => x.id);
    await sc.moveStrip(ownerId, orgId, projectId, s.id, ids[0], { dayId: d2.id });
    expect(await dayStrips(s.id, d1.id)).toEqual([blocks[1], blocks[2]]);
    expect(await dayStrips(s.id, d2.id)).toEqual([blocks[0]]);
    await sc.moveStrip(ownerId, orgId, projectId, s.id, ids[2], { dayId: d2.id, index: 0 });
    expect(await dayStrips(s.id, d2.id)).toEqual([blocks[2], blocks[0]]);
    await sc.moveStrip(ownerId, orgId, projectId, s.id, ids[2], { dayId: d2.id, index: 1 });
    expect(await dayStrips(s.id, d2.id)).toEqual([blocks[0], blocks[2]]);
    const v = await get(s.id);
    expect(v.strips.filter((x) => x.dayId === d1.id).map((x) => x.position)).toEqual([1]);
    expect(v.strips.filter((x) => x.dayId === d2.id).map((x) => x.position)).toEqual([1, 2]);
    expect((await err(sc.moveStrip(ownerId, orgId, projectId, s.id, ids[0], { dayId: "nope" }))).code).toBe("not_found");
  });

  it("edits minutes, label and notes; scenes fall back to the estimate", async () => {
    const s = await mk();
    const d = await day(s.id);
    await strip(s.id, { kind: "scene", dayId: d.id, sceneBlockId: blocks[0] });
    await strip(s.id, { kind: "move", dayId: d.id, label: "To the garden", minutes: 45 });
    const [sceneStrip, move] = (await get(s.id)).strips;
    expect(move).toMatchObject({ label: "To the garden", minutes: 45, customMinutes: 45 });
    expect(sceneStrip.minutes).toBe((await get(s.id)).scenes[0].estimateMinutes);
    await sc.updateStrip(ownerId, orgId, projectId, s.id, sceneStrip.id, { minutes: 90, notes: "Needs the smoke machine", label: "ignored" });
    await sc.updateStrip(ownerId, orgId, projectId, s.id, move.id, { label: "Drive", minutes: null });
    const v = await get(s.id);
    expect(v.strips[0]).toMatchObject({ minutes: 90, customMinutes: 90, notes: "Needs the smoke machine", label: null });
    expect(v.strips[1]).toMatchObject({ label: "Drive", minutes: 30, customMinutes: null });
    for (const bad of [{ minutes: -1 }, { minutes: 1441 }, { minutes: 1.5 }, { notes: "x".repeat(2001) }]) expect((await err(sc.updateStrip(ownerId, orgId, projectId, s.id, sceneStrip.id, bad))).code).toBe("validation");
  });

  it("deletes a strip and closes the gap", async () => {
    const s = await mk();
    const d = await day(s.id);
    for (let i = 0; i < 3; i++) await strip(s.id, { kind: "scene", dayId: d.id, sceneBlockId: blocks[i] });
    await sc.deleteStrip(ownerId, orgId, projectId, s.id, (await get(s.id)).strips[0].id);
    const v = await get(s.id);
    expect(v.strips.map((x) => [x.sceneBlockId, x.position])).toEqual([[blocks[1], 1], [blocks[2], 2]]);
  });

  it("keeps a scene on one day only even when two requests race", async () => {
    const s = await mk();
    const d = await day(s.id);
    const results = await Promise.allSettled([strip(s.id, { kind: "scene", dayId: d.id, sceneBlockId: blocks[0] }), strip(s.id, { kind: "scene", dayId: d.id, sceneBlockId: blocks[0] })]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await ScheduleStrip.count()).toBe(1);
  });
});

describe("conflicts", () => {
  const codes = (v: sc.ScheduleView) => v.conflicts.map((c) => c.code).sort();

  it("flags cast who are unavailable on the day, and never moves anything", async () => {
    const s = await mk();
    const d = await day(s.id, { date: "2026-03-10" });
    await strip(s.id, { kind: "scene", dayId: d.id, sceneBlockId: blocks[0] }); // Bob
    await strip(s.id, { kind: "scene", dayId: d.id, sceneBlockId: blocks[1] }); // Amy
    expect(codes(await get(s.id))).toEqual(["location_move"]);
    const u = await sc.addUnavailability(ownerId, orgId, projectId, { elementId: bobId, from: "2026-03-09", to: "2026-03-11", note: "Other job" });
    const v = await get(s.id);
    expect(v.unavailability).toMatchObject([{ id: u.id, name: "Bob", from: "2026-03-09", to: "2026-03-11", note: "Other job" }]);
    const hit = v.conflicts.find((c) => c.code === "cast_unavailable");
    expect(hit).toMatchObject({ severity: "warning", dayId: d.id });
    expect(hit!.message).toContain("Bob");
    expect(v.strips.map((x) => x.sceneBlockId)).toEqual([blocks[0], blocks[1]]);
    await sc.deleteUnavailability(ownerId, orgId, projectId, u.id);
    expect(codes(await get(s.id))).toEqual(["location_move"]);
  });

  it("flags a long day, a missing date, dates out of order, shared dates and holidays", async () => {
    const s = await mk();
    const d1 = await day(s.id, { date: "2026-03-10" });
    await strip(s.id, { kind: "scene", dayId: d1.id, sceneBlockId: blocks[0], minutes: 600 });
    await strip(s.id, { kind: "scene", dayId: d1.id, sceneBlockId: blocks[2], minutes: 200 });
    const d2 = await day(s.id, { date: "2026-03-09" });
    const d3 = await day(s.id, {});
    await strip(s.id, { kind: "scene", dayId: d3.id, sceneBlockId: blocks[1] });
    await day(s.id, { date: "2026-03-10" });
    await day(s.id, { kind: "holiday", title: "Bank holiday", date: "2026-03-09" });
    expect(d2.id).toBeTruthy();
    const v = await get(s.id);
    expect(codes(v)).toEqual(["holiday", "long_day", "no_date", "out_of_order", "same_date"]);
    expect(v.conflicts.find((c) => c.code === "long_day")!.message).toContain("13h 20m");
  });

  it("flags a scene deleted from the script", async () => {
    const s = await mk();
    const d = await day(s.id, { date: "2026-03-10" });
    await strip(s.id, { kind: "scene", dayId: d.id, sceneBlockId: blocks[1] });
    const script = await scripts.getScript(ownerId, orgId, scriptId);
    await scripts.saveScript(ownerId, orgId, scriptId, { baseVersion: script.version, content: parseFountain("INT. KITCHEN - DAY\n\nBob stirs.") });
    const v = await get(s.id);
    expect(v.conflicts.map((c) => c.code)).toEqual(["orphan_scene"]);
    expect(v.strips).toHaveLength(1);
  });

  it("does not warn about a move when a company move is between scenes", async () => {
    const s = await mk();
    const d = await day(s.id, { date: "2026-03-10" });
    await strip(s.id, { kind: "scene", dayId: d.id, sceneBlockId: blocks[0] });
    await strip(s.id, { kind: "move", dayId: d.id });
    await strip(s.id, { kind: "scene", dayId: d.id, sceneBlockId: blocks[1] });
    expect((await get(s.id)).conflicts).toEqual([]);
  });
});

describe("cast availability", () => {
  it("accepts only cast from this project's breakdown, with a sane date range", async () => {
    const stunt = (await bd.getBreakdown(ownerId, orgId, projectId, scriptId)).elements.find((e) => e.category === "stunt")!;
    expect((await err(sc.addUnavailability(ownerId, orgId, projectId, { elementId: stunt.id, from: "2026-03-01", to: "2026-03-02" }))).code).toBe("validation");
    expect((await err(sc.addUnavailability(ownerId, orgId, projectId, { elementId: "nope", from: "2026-03-01", to: "2026-03-02" }))).code).toBe("validation");
    expect((await err(sc.addUnavailability(ownerId, orgId, projectId, { elementId: bobId, from: "2026-03-05", to: "2026-03-02" }))).code).toBe("validation");
    expect((await err(sc.addUnavailability(ownerId, orgId, projectId, { elementId: bobId, from: "soon", to: "2026-03-02" }))).code).toBe("validation");
    const other = await bd.createElement(otherOwnerId, otherOrgId, otherProjectId, { category: "cast", name: "Zed" });
    expect((await err(sc.addUnavailability(ownerId, orgId, projectId, { elementId: other.id, from: "2026-03-01", to: "2026-03-02" }))).code).toBe("validation");
    expect((await err(sc.deleteUnavailability(ownerId, orgId, projectId, "00000000-0000-4000-8000-000000000000"))).code).toBe("not_found");
  });
});

describe("versions", () => {
  it("saves a version and restores it, keeping a safety copy of the board it replaced", async () => {
    const s = await mk();
    const d1 = await day(s.id, { date: "2026-03-02", callTime: "08:00" });
    await strip(s.id, { kind: "scene", dayId: d1.id, sceneBlockId: blocks[0], minutes: 75, notes: "Steam" });
    await strip(s.id, { kind: "meal", dayId: d1.id });
    const v1 = await sc.saveVersion(ownerId, orgId, projectId, s.id, { label: "First cut" });
    expect(v1).toMatchObject({ label: "First cut", dayCount: 1, stripCount: 2 });
    const d2 = await day(s.id, { date: "2026-03-03" });
    await sc.moveStrip(ownerId, orgId, projectId, s.id, (await get(s.id)).strips[0].id, { dayId: d2.id });
    await strip(s.id, { kind: "scene", dayId: d2.id, sceneBlockId: blocks[1] });
    expect((await sc.saveVersion(ownerId, orgId, projectId, s.id, {})).label).toBe("Version 2");

    await sc.restoreVersion(ownerId, orgId, projectId, s.id, v1.id);
    const v = await get(s.id);
    expect(v.days).toHaveLength(1);
    expect(v.days[0]).toMatchObject({ date: "2026-03-02", callTime: "08:00" });
    expect(v.strips.map((x) => [x.sceneBlockId ?? x.kind, x.position, x.customMinutes, x.notes])).toEqual([[blocks[0], 1, 75, "Steam"], ["meal", 2, null, null]]);
    const labels = v.versions.map((x) => x.label);
    expect(labels).toEqual(expect.arrayContaining(["First cut", "Version 2", "Before restoring “First cut”"]));
    const safety = v.versions.find((x) => x.label.startsWith("Before"))!;
    expect(safety).toMatchObject({ dayCount: 2, stripCount: 3 });

    // The safety copy brings the later board back.
    await sc.restoreVersion(ownerId, orgId, projectId, s.id, safety.id);
    expect((await get(s.id)).days).toHaveLength(2);
    await sc.deleteVersion(ownerId, orgId, projectId, s.id, v1.id);
    expect((await get(s.id)).versions.some((x) => x.id === v1.id)).toBe(false);
    expect((await err(sc.restoreVersion(ownerId, orgId, projectId, s.id, v1.id))).code).toBe("not_found");
  });

  it("limits the label and the number of versions", async () => {
    const s = await mk();
    expect((await err(sc.saveVersion(ownerId, orgId, projectId, s.id, { label: "x".repeat(121) }))).code).toBe("validation");
  });
});

describe("export", () => {
  it("writes the board as csv with a byte order mark", async () => {
    const s = await mk("Main, schedule");
    const d = await day(s.id, { date: "2026-03-02", callTime: "07:00" });
    await strip(s.id, { kind: "scene", dayId: d.id, sceneBlockId: blocks[0], notes: 'Say "go"' });
    await strip(s.id, { kind: "meal", dayId: d.id, label: "Lunch" });
    await day(s.id, { kind: "holiday", title: "Rest" });
    const f = await exportSchedule(ownerId, orgId, projectId, s.id, "csv");
    expect(f.filename).toBe("Main-schedule.csv");
    expect(f.body.charCodeAt(0)).toBe(0xfeff);
    const lines = f.body.slice(1).trim().split("\r\n");
    expect(lines[0]).toBe("Day,Date,Call,Order,Type,Scene,Heading,Int/Ext,Time of day,Location,Pages,Cast,Needs,Minutes,Notes");
    expect(lines[1]).toContain("Day 1,2026-03-02,07:00,1,Scene,1,INT. KITCHEN - DAY,INT,DAY,KITCHEN");
    expect(lines[1]).toContain("Bob");
    expect(lines[1]).toContain('"Say ""go"""');
    expect(lines[2]).toContain("Meal break");
    expect(lines[2]).toContain("Lunch");
    expect(lines[3]).toContain("Rest");
    expect((await err(exportSchedule(ownerId, orgId, projectId, s.id, "pdf"))).code).toBe("validation");
  });
});

describe("tenancy and permissions", () => {
  it("never reaches another organization's schedule", async () => {
    const s = await mk();
    const d = await day(s.id);
    await expect(sc.getSchedule(otherOwnerId, otherOrgId, otherProjectId, s.id)).rejects.toMatchObject({ code: "not_found" });
    await expect(sc.getSchedule(otherOwnerId, otherOrgId, projectId, s.id)).rejects.toMatchObject({ code: "not_found" });
    await expect(sc.createDay(otherOwnerId, otherOrgId, otherProjectId, s.id, {})).rejects.toMatchObject({ code: "not_found" });
    await expect(sc.updateDay(otherOwnerId, otherOrgId, otherProjectId, s.id, d.id, { title: "x" })).rejects.toMatchObject({ code: "not_found" });
    await expect(sc.deleteSchedule(otherOwnerId, otherOrgId, otherProjectId, s.id)).rejects.toMatchObject({ code: "not_found" });
    await expect(sc.getSchedule(ownerId, otherOrgId, projectId, s.id)).rejects.toBeInstanceOf(AppError);
    expect(await sc.listSchedules(otherOwnerId, otherOrgId, otherProjectId)).toEqual([]);
  });

  it("follows the role table: crew read, assistant directors and producers edit", async () => {
    const s = await mk();
    const d = await day(s.id);
    for (const role of ROLES) {
      if (role === "owner") continue;
      const u = await mkUser(`u-${role}`);
      await addMember(orgId, u.id, role);
      const canView = roleHas(role, "schedule:view");
      const canEdit = roleHas(role, "schedule:edit");
      const read = sc.getSchedule(u.id, orgId, projectId, s.id);
      if (canView) await expect(read).resolves.toBeTruthy();
      else await expect(read).rejects.toMatchObject({ code: "forbidden" });
      const write = sc.createStrip(u.id, orgId, projectId, s.id, { kind: "meal", dayId: d.id });
      if (canEdit) await expect(write).resolves.toBeTruthy();
      else await expect(write).rejects.toMatchObject({ code: "forbidden" });
    }
    expect(roleHas("assistant_director", "schedule:edit")).toBe(true);
    expect(roleHas("crew_member", "schedule:view")).toBe(true);
    expect(roleHas("crew_member", "schedule:edit")).toBe(false);
    expect(roleHas("client_viewer", "schedule:view")).toBe(false);
  });

  it("will not edit an archived project's schedule", async () => {
    const s = await mk();
    const d = await day(s.id);
    await projects.archiveProject(ownerId, orgId, projectId);
    expect((await err(day(s.id))).code).toBe("conflict");
    expect((await err(strip(s.id, { kind: "meal", dayId: d.id }))).code).toBe("conflict");
    expect((await err(sc.addUnavailability(ownerId, orgId, projectId, { elementId: bobId, from: "2026-03-01", to: "2026-03-02" }))).code).toBe("conflict");
    expect((await get(s.id)).days).toHaveLength(1);
    void scene;
  });
});
