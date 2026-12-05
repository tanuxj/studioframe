import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import { Notification } from "@/server/database/models/collab";
import { AppError } from "@/server/errors";
import { roleHas, ROLES, type Role } from "@/server/permissions/defaults";
import * as orgs from "@/modules/organizations/service";
import * as projects from "@/modules/projects/service";
import * as scripts from "@/modules/scripts/service";
import * as bd from "@/modules/breakdown/service";
import * as sc from "@/modules/schedule/service";
import * as people from "@/modules/people/service";
import * as loc from "@/modules/locations/service";
import * as cs from "@/modules/callsheets/service";
import { renderCallSheetPdf } from "@/modules/callsheets/pdf";
import { addMinutes, clock, contentSchema, emptyContent } from "@/modules/callsheets/model";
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

const SCRIPT = ["INT. KITCHEN - DAY", "", "Bob stirs the pot.", "", "BOB", "Soup's on.", "", "EXT. GARDEN - DAY", "", "Amy waters the roses.", "", "INT. KITCHEN - NIGHT", "", "Bob washes up."].join("\n");

let ownerId: string, orgId: string, projectId: string, producerId: string, crewId: string, viewerId: string, adId: string;
let scheduleId: string, dayId: string, day2Id: string, blocks: string[], bobEl: string, amyEl: string, bobPerson: string, amyPerson: string, crewPerson: string, otherOwnerId: string, otherOrgId: string, otherProjectId: string;

beforeEach(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
  ownerId = (await mkUser("owner")).id;
  orgId = (await orgs.createOrganization(ownerId, { name: "Acme" })).id;
  projectId = (await projects.createProject(ownerId, orgId, { title: "The Long Night", type: "short_film" })).id;
  producerId = (await mkUser("producer")).id;
  crewId = (await mkUser("crew")).id;
  viewerId = (await mkUser("viewer")).id;
  adId = (await mkUser("ad")).id;
  await addMember(orgId, producerId, "producer");
  await addMember(orgId, crewId, "crew_member");
  await addMember(orgId, viewerId, "client_viewer");
  await addMember(orgId, adId, "assistant_director");
  const script = await scripts.createScript(ownerId, orgId, projectId, { title: "Draft", kind: "screenplay" });
  await scripts.saveScript(ownerId, orgId, script.id, { baseVersion: script.version, content: parseFountain(SCRIPT) });
  blocks = (await bd.getBreakdown(ownerId, orgId, projectId, script.id)).scenes.map((s) => s.blockId);
  bobEl = (await bd.createElement(ownerId, orgId, projectId, { category: "cast", name: "Bob" })).id;
  amyEl = (await bd.createElement(ownerId, orgId, projectId, { category: "cast", name: "Amy" })).id;
  await bd.addItem(ownerId, orgId, projectId, script.id, { sceneBlockId: blocks[0], elementId: bobEl });
  await bd.addItem(ownerId, orgId, projectId, script.id, { sceneBlockId: blocks[1], elementId: amyEl });
  await bd.addItem(ownerId, orgId, projectId, script.id, { sceneBlockId: blocks[2], elementId: bobEl });
  bobPerson = (await people.createPerson(producerId, orgId, projectId, { kind: "cast", name: "Robert Chen", title: "Bob", elementId: bobEl, phone: "+1 555 0101" })).id;
  amyPerson = (await people.createPerson(producerId, orgId, projectId, { kind: "cast", name: "Amelia Ford", title: "Amy", elementId: amyEl, userId: crewId })).id;
  crewPerson = (await people.createPerson(producerId, orgId, projectId, { kind: "crew", name: "Dana Lee", title: "Gaffer", department: "Lighting", userId: adId })).id;
  await loc.createLocation(producerId, orgId, projectId, { name: "Kitchen", address: "12 Mill Road", parkingNotes: "Use the lane", permitStatus: "needed" });
  const s = await sc.createSchedule(ownerId, orgId, projectId, {});
  scheduleId = s.id;
  dayId = (await sc.createDay(ownerId, orgId, projectId, s.id, { date: "2026-05-04", callTime: "07:00" })).id;
  day2Id = (await sc.createDay(ownerId, orgId, projectId, s.id, { date: "2026-05-05", callTime: "08:00" })).id;
  await sc.createStrip(ownerId, orgId, projectId, s.id, { kind: "scene", dayId, sceneBlockId: blocks[0], minutes: 60 });
  await sc.createStrip(ownerId, orgId, projectId, s.id, { kind: "meal", dayId, minutes: 30 });
  await sc.createStrip(ownerId, orgId, projectId, s.id, { kind: "scene", dayId, sceneBlockId: blocks[1], minutes: 90 });
  otherOwnerId = (await mkUser("rival")).id;
  otherOrgId = (await orgs.createOrganization(otherOwnerId, { name: "Rival" })).id;
  otherProjectId = (await projects.createProject(otherOwnerId, otherOrgId, { title: "Theirs", type: "short_film" })).id;
});
afterAll(() => sequelize.close());

const gen = (d = dayId) => cs.generateCallSheet(producerId, orgId, projectId, { scheduleId, dayId: d });
const get = (id: string, u = producerId) => cs.getCallSheet(u, orgId, projectId, id);

describe("model", () => {
  it("adds minutes to a clock time and formats it", () => {
    expect(addMinutes("07:00", 90)).toBe("08:30");
    expect(addMinutes("23:30", 60)).toBe("00:30");
    expect(addMinutes("00:10", -20)).toBe("23:50");
    expect(clock("07:05")).toBe("7:05 AM");
    expect(clock("00:00")).toBe("12:00 AM");
    expect(clock("12:30")).toBe("12:30 PM");
    expect(clock(null)).toBe("—");
  });
  it("accepts an empty sheet and refuses bad times", () => {
    expect(contentSchema.safeParse(emptyContent()).success).toBe(true);
    expect(contentSchema.safeParse({ ...emptyContent(), shootingCall: "25:00" }).success).toBe(false);
    expect(contentSchema.safeParse({ ...emptyContent(), v: 2 }).success).toBe(false);
  });
  it("gives the new permissions to the right roles", () => {
    expect(roleHas("crew_member", "callsheet:view")).toBe(true);
    expect(roleHas("client_viewer", "callsheet:view")).toBe(false);
    expect(roleHas("crew_member", "callsheet:edit")).toBe(false);
    expect(roleHas("assistant_director", "callsheet:edit")).toBe(true);
    expect(roleHas("director", "onset:update")).toBe(true);
    expect(roleHas("crew_member", "onset:update")).toBe(false);
    for (const r of ROLES) if (roleHas(r, "callsheet:edit") || roleHas(r, "callsheet:publish")) expect(roleHas(r, "callsheet:view")).toBe(true);
  });
});

describe("generating from the schedule", () => {
  it("builds the day: times, scenes in order, breaks, cast with their people, departments and locations", async () => {
    const { id } = await gen();
    const v = await get(id);
    expect(v).toMatchObject({ title: "Call sheet · Day 1", shootDate: "2026-05-04", dayNumber: 1, generalCall: "07:00", status: "draft", version: 1 });
    expect(v.content.scenes.map((s) => [s.number ?? s.heading.slice(0, 12), s.time])).toEqual([["INT. KITCHEN", "07:00"], ["EXT. GARDEN ", "08:30"]]);
    expect(v.content.scenes[0].cast).toEqual(["Bob"]);
    expect(v.content.breaks).toEqual([expect.objectContaining({ kind: "meal", time: "08:00", minutes: 30 })]);
    expect(v.content.wrapEstimate).toBe("10:00");
    expect(v.content.castCalls.map((c) => [c.name, c.character, c.call]).sort()).toEqual([["Amelia Ford", "Amy", "07:00"], ["Robert Chen", "Bob", "07:00"]]);
    expect(v.content.crewCalls).toEqual([expect.objectContaining({ department: "Lighting", call: "07:00" })]);
    expect(v.content.locations[0]).toMatchObject({ name: "Kitchen", address: "12 Mill Road", parking: "Use the lane" });
    expect(v.content.locations[0].notes).toMatch(/permit/i);
    expect(v.outdated.is).toBe(false);
  });

  it("allows one sheet per day, only shooting days, and only for people who can edit", async () => {
    await gen();
    expect((await err(gen())).code).toBe("conflict");
    const rehearsal = (await sc.createDay(ownerId, orgId, projectId, scheduleId, { kind: "rehearsal", date: "2026-05-06" })).id;
    expect((await err(gen(rehearsal))).fields).toHaveProperty("dayId");
    expect((await err(cs.generateCallSheet(crewId, orgId, projectId, { scheduleId, dayId: day2Id }))).code).toBe("forbidden");
    expect((await err(cs.generateCallSheet(producerId, orgId, projectId, { scheduleId, dayId: "nope" }))).code).toBe("not_found");
    expect((await err(cs.generateCallSheet(otherOwnerId, otherOrgId, otherProjectId, { scheduleId, dayId }))).code).toBe("not_found");
  });
});

describe("editing", () => {
  it("saves with a version check and validates the content", async () => {
    const { id } = await gen();
    const v = await get(id);
    const content = { ...v.content, weather: "Rain after 3pm", productionNotes: "Bring umbrellas", castCalls: v.content.castCalls.map(({ phone, ...c }) => ({ ...c, call: "06:30" })) };
    expect(await cs.updateCallSheet(producerId, orgId, projectId, id, { baseVersion: 1, title: "Day 1", content })).toEqual({ version: 2 });
    const after = await get(id);
    expect(after).toMatchObject({ title: "Day 1", version: 2 });
    expect(after.content.weather).toBe("Rain after 3pm");
    expect(after.content.castCalls.every((c) => c.call === "06:30")).toBe(true);
    expect((await err(cs.updateCallSheet(producerId, orgId, projectId, id, { baseVersion: 1, title: "Stale" }))).code).toBe("conflict");
    expect((await err(cs.updateCallSheet(producerId, orgId, projectId, id, { baseVersion: 2, content: { ...content, shootingCall: "99:99" } }))).code).toBe("validation");
    expect((await err(cs.updateCallSheet(producerId, orgId, projectId, id, { baseVersion: 2, generalCall: "7am" }))).fields).toHaveProperty("generalCall");
    expect((await err(cs.updateCallSheet(crewId, orgId, projectId, id, { baseVersion: 2, title: "x" }))).code).toBe("forbidden");
  });

  it("refuses cast calls and attachments that are not from this project", async () => {
    const { id } = await gen();
    const v = await get(id);
    const base = { ...v.content, castCalls: v.content.castCalls.map(({ phone, ...c }) => c) };
    const stranger = (await people.createPerson(otherOwnerId, otherOrgId, otherProjectId, { kind: "cast", name: "Spy" })).id;
    expect((await err(cs.updateCallSheet(producerId, orgId, projectId, id, { baseVersion: 1, content: { ...base, castCalls: [{ personId: stranger, name: "Spy", character: null, call: null, ready: null, notes: null }] } }))).code).toBe("validation");
    expect((await err(cs.updateCallSheet(producerId, orgId, projectId, id, { baseVersion: 1, content: { ...base, attachments: ["3f3a6c0e-0000-4000-8000-000000000000"] } }))).code).toBe("validation");
  });

  it("flags a sheet when the schedule changes and refreshes it without losing typed notes", async () => {
    const { id } = await gen();
    const v = await get(id);
    await cs.updateCallSheet(producerId, orgId, projectId, id, { baseVersion: 1, content: { ...v.content, castCalls: v.content.castCalls.map(({ phone, ...c }) => c), scenes: v.content.scenes.map((s, i) => ({ ...s, notes: i === 0 ? "Practical lights only" : s.notes })), productionNotes: "Parking is tight" } });
    expect((await get(id)).outdated.is).toBe(false);
    // the schedule changes: a third scene is added to the day
    await sc.createStrip(ownerId, orgId, projectId, scheduleId, { kind: "scene", dayId, sceneBlockId: blocks[2], minutes: 45 });
    const stale = await get(id);
    expect(stale.outdated).toEqual({ is: true, reason: expect.stringMatching(/schedule/i) });
    expect(stale.content.scenes).toHaveLength(2); // not silently rewritten
    expect((await cs.listCallSheets(producerId, orgId, projectId)).sheets[0].outdated).toBe(true);
    await cs.refreshFromSchedule(producerId, orgId, projectId, id);
    const fresh = await get(id);
    expect(fresh.outdated.is).toBe(false);
    expect(fresh.content.scenes).toHaveLength(3);
    expect(fresh.content.scenes[0].notes).toBe("Practical lights only");
    expect(fresh.content.productionNotes).toBe("Parking is tight");
    expect(fresh.version).toBe(3);
  });

  it("says so when the day is removed from the schedule", async () => {
    const { id } = await gen(day2Id);
    await sc.deleteDay(ownerId, orgId, projectId, scheduleId, day2Id);
    expect((await get(id)).outdated.reason).toMatch(/removed/i);
    expect((await err(cs.refreshFromSchedule(producerId, orgId, projectId, id))).code).toBe("conflict");
  });
});

describe("publishing, versions and drafts", () => {
  it("keeps drafts to the people who make them and needs a date and call time to publish", async () => {
    const { id } = await gen();
    expect((await err(get(id, crewId))).code).toBe("not_found");
    expect((await cs.listCallSheets(crewId, orgId, projectId)).sheets).toEqual([]);
    expect((await cs.listCallSheets(producerId, orgId, projectId)).sheets).toHaveLength(1);
    await cs.updateCallSheet(producerId, orgId, projectId, id, { baseVersion: 1, shootDate: null });
    expect((await err(cs.publishCallSheet(producerId, orgId, projectId, id))).fields).toHaveProperty("shootDate");
    await cs.updateCallSheet(producerId, orgId, projectId, id, { baseVersion: 2, shootDate: "2026-05-04", generalCall: null });
    expect((await err(cs.publishCallSheet(producerId, orgId, projectId, id))).fields).toHaveProperty("generalCall");
    await cs.updateCallSheet(producerId, orgId, projectId, id, { baseVersion: 3, generalCall: "07:00" });
    expect((await err(cs.publishCallSheet(crewId, orgId, projectId, id))).code).toBe("forbidden");
    await cs.publishCallSheet(producerId, orgId, projectId, id);
    expect((await get(id, crewId)).status).toBe("published");
    expect((await cs.listCallSheets(crewId, orgId, projectId)).sheets).toHaveLength(1);
    expect((await err(get(id, viewerId))).code).toBe("forbidden");
    expect((await err(cs.getCallSheet(otherOwnerId, otherOrgId, projectId, id))).code).toBe("not_found");
    await cs.unpublishCallSheet(producerId, orgId, projectId, id);
    expect((await err(get(id, crewId))).code).toBe("not_found");
  });

  it("records a version on publish and restores one, saving the current state first", async () => {
    const { id } = await gen();
    await cs.publishCallSheet(producerId, orgId, projectId, id, { note: "First issue" });
    const v1 = await get(id);
    expect(v1.versions).toEqual([expect.objectContaining({ note: "First issue", version: 1 })]);
    await cs.updateCallSheet(producerId, orgId, projectId, id, { baseVersion: 1, title: "Renamed" });
    await cs.restoreCallSheetVersion(producerId, orgId, projectId, id, v1.versions[0].id);
    const back = await get(id);
    expect(back.title).toBe("Call sheet · Day 1");
    expect(back.versions.map((x) => x.note)).toEqual(expect.arrayContaining(["First issue", "Before restoring version 1"]));
    expect((await err(cs.restoreCallSheetVersion(producerId, orgId, projectId, id, "nope"))).code).toBe("not_found");
    expect((await err(cs.restoreCallSheetVersion(crewId, orgId, projectId, id, v1.versions[0].id))).code).toBe("forbidden");
  });

  it("deletes drafts, and published sheets only for people who can publish", async () => {
    const a = await gen();
    await cs.deleteCallSheet(adId, orgId, projectId, a.id);
    expect((await cs.listCallSheets(producerId, orgId, projectId)).sheets).toEqual([]);
    const b = await gen();
    await cs.publishCallSheet(producerId, orgId, projectId, b.id);
    const editorOnly = (await mkUser("editor")).id;
    await addMember(orgId, editorOnly, "administrator");
    await cs.deleteCallSheet(editorOnly, orgId, projectId, b.id);
    expect((await err(cs.deleteCallSheet(crewId, orgId, projectId, b.id))).code).toBe("forbidden");
  });

  it("is read-only once the project is archived", async () => {
    const { id } = await gen();
    await projects.archiveProject(ownerId, orgId, projectId);
    expect((await err(cs.updateCallSheet(producerId, orgId, projectId, id, { baseVersion: 1, title: "x" }))).code).toBe("conflict");
    expect((await get(id)).id).toBe(id);
  });
});

describe("distribution and acknowledgement", () => {
  async function published() {
    const { id } = await gen();
    await cs.publishCallSheet(producerId, orgId, projectId, id);
    return id;
  }

  it("notifies members, tracks viewing and confirmation, and shows who is behind", async () => {
    const id = await published();
    expect((await err(cs.distributeCallSheet(producerId, orgId, projectId, await (async () => (await gen(day2Id)).id)(), { personIds: [crewPerson] }))).code).toBe("conflict"); // a draft cannot be sent
    expect(await cs.distributeCallSheet(producerId, orgId, projectId, id, { personIds: [crewPerson, amyPerson, bobPerson] })).toEqual({ sent: 3, members: 2, needLink: 1 });
    expect(await Notification.count({ where: { userId: adId, kind: "call_sheet" } })).toBe(1);
    expect(await Notification.count({ where: { userId: crewId, kind: "call_sheet" } })).toBe(1);
    let v = await get(id);
    expect(v.recipients.map((r) => [r.name, r.status, r.isMember]).sort()).toEqual([["Amelia Ford", "sent", true], ["Dana Lee", "sent", true], ["Robert Chen", "sent", false]]);
    // a member opening the sheet marks it viewed; confirming marks it acknowledged
    expect((await get(id, adId)).mine).toEqual({ status: "viewed" });
    await cs.acknowledgeCallSheet(adId, orgId, projectId, id);
    expect((await get(id)).recipients.find((r) => r.name === "Dana Lee")).toMatchObject({ status: "acknowledged", behind: false });
    expect((await err(cs.acknowledgeCallSheet(ownerId, orgId, projectId, id))).code).toBe("conflict"); // not a recipient
    // a change after sending shows who holds the old version; sending again resets them
    await cs.updateCallSheet(producerId, orgId, projectId, id, { baseVersion: 1, title: "Updated" });
    v = await get(id);
    expect(v.recipients.every((r) => r.behind)).toBe(true);
    await cs.distributeCallSheet(producerId, orgId, projectId, id, { personIds: [crewPerson] });
    v = await get(id);
    expect(v.recipients.find((r) => r.name === "Dana Lee")).toMatchObject({ status: "sent", behind: false });
  });

  it("checks who may send and to whom", async () => {
    const id = await published();
    expect((await err(cs.distributeCallSheet(adId, orgId, projectId, id, { personIds: [] }))).code).toBe("validation");
    expect((await err(cs.distributeCallSheet(crewId, orgId, projectId, id, { personIds: [crewPerson] }))).code).toBe("forbidden");
    const stranger = (await people.createPerson(otherOwnerId, otherOrgId, otherProjectId, { kind: "crew", name: "Spy" })).id;
    expect((await err(cs.distributeCallSheet(producerId, orgId, projectId, id, { personIds: [stranger] }))).fields).toHaveProperty("personIds");
    await people.updatePerson(producerId, orgId, projectId, crewPerson, { status: "inactive" });
    expect((await err(cs.distributeCallSheet(producerId, orgId, projectId, id, { personIds: [crewPerson] }))).fields).toHaveProperty("personIds");
  });

  it("gives people outside the organization a private link: read-only, no phone numbers, confirmable, replaceable", async () => {
    const id = await published();
    await cs.distributeCallSheet(producerId, orgId, projectId, id, { personIds: [bobPerson, crewPerson] });
    expect((await err(cs.createRecipientLink(producerId, orgId, projectId, id, crewPerson))).code).toBe("conflict"); // a member uses the app
    const { token } = await cs.createRecipientLink(producerId, orgId, projectId, id, bobPerson);
    const [rows] = (await sequelize.query("SELECT token_hash FROM call_sheet_recipients WHERE token_hash IS NOT NULL")) as [{ token_hash: string }[], unknown];
    expect(JSON.stringify(rows)).not.toContain(token);
    const shared = await cs.getSharedCallSheet(token);
    expect(shared).toMatchObject({ id, canEdit: false, canPublish: false, recipients: [], versions: [], mine: { status: "viewed" } });
    expect(JSON.stringify(shared)).not.toContain("+1 555 0101");
    expect((await get(id)).recipients.find((r) => r.name === "Robert Chen")).toMatchObject({ status: "viewed", hasLink: true });
    await cs.acknowledgeShared(token);
    expect((await get(id)).recipients.find((r) => r.name === "Robert Chen")?.status).toBe("acknowledged");
    // a new link replaces the old one
    const second = (await cs.createRecipientLink(producerId, orgId, projectId, id, bobPerson)).token;
    expect((await err(cs.getSharedCallSheet(token))).code).toBe("not_found");
    expect((await cs.getSharedCallSheet(second)).id).toBe(id);
    // unpublishing closes every link; so do bad tokens
    await cs.unpublishCallSheet(producerId, orgId, projectId, id);
    expect((await err(cs.getSharedCallSheet(second))).code).toBe("not_found");
    expect((await err(cs.acknowledgeShared("short"))).code).toBe("not_found");
    expect((await err(cs.acknowledgeShared("x".repeat(43)))).code).toBe("not_found");
  });
});

describe("sensitive contact information", () => {
  it("shows cast phone numbers only to roles that may see them, on screen and in the PDF", async () => {
    const { id } = await gen();
    await cs.publishCallSheet(producerId, orgId, projectId, id);
    const full = await get(id);
    expect(full.content.castCalls.find((c) => c.name === "Robert Chen")?.phone).toBe("+1 555 0101");
    expect(full.sensitiveHidden).toBe(false);
    const crew = await get(id, crewId);
    expect(crew.content.castCalls.every((c) => c.phone === null)).toBe(true);
    expect(crew.sensitiveHidden).toBe(true);
    expect(JSON.stringify(crew)).not.toContain("+1 555 0101");
    const pdfFull = (await renderCallSheetPdf(full)).toString("latin1");
    const pdfCrew = (await renderCallSheetPdf(crew)).toString("latin1");
    expect(pdfFull.length).toBeGreaterThan(0);
    expect(pdfCrew).not.toContain("555 0101");
  });
});

describe("PDF", () => {
  it("renders a valid multi-page-capable PDF with the production title and the schedule", async () => {
    const { id } = await gen();
    const v = await get(id);
    const buf = await renderCallSheetPdf(v);
    expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(buf.subarray(-6).toString()).toContain("%%EOF");
    expect(buf.length).toBeGreaterThan(1500);
    // many scenes make a longer file without error
    const many = { ...v, content: { ...v.content, scenes: Array.from({ length: 55 }, (_, i) => ({ ...v.content.scenes[0], number: String(i + 1), heading: `INT. ROOM ${i + 1} - DAY` })) } };
    const long = await renderCallSheetPdf(many);
    expect(long.length).toBeGreaterThan(buf.length);
    expect(long.toString("latin1").match(/\/Type \/Page\b/g)!.length).toBeGreaterThan(1);
  });
});

describe("on set", () => {
  async function live(date = "2026-05-04") {
    const { id } = await gen();
    await cs.updateCallSheet(producerId, orgId, projectId, id, { baseVersion: 1, shootDate: date });
    await cs.publishCallSheet(producerId, orgId, projectId, id);
    return id;
  }

  it("picks today's sheet, else the next, else the latest, and lets a chosen one win", async () => {
    const a = await live("2026-05-04");
    const b = (await gen(day2Id)).id;
    await cs.publishCallSheet(producerId, orgId, projectId, b);
    const pick = async (today: string, sheet?: string) => (await cs.getOnSet(crewId, orgId, projectId, sheet, today)).current?.id;
    expect(await pick("2026-05-05")).toBe(b);
    expect(await pick("2026-05-01")).toBe(a);
    expect(await pick("2026-06-01")).toBe(b);
    expect(await pick("2026-05-05", a)).toBe(a);
    expect((await cs.getOnSet(crewId, orgId, projectId, undefined, "2026-05-04")).sheets.map((s) => s.id)).toEqual([a, b]);
    expect((await cs.getOnSet(viewerId, orgId, projectId).catch((e) => e)).code).toBe("forbidden");
  });

  it("is empty when nothing is published", async () => {
    await gen();
    expect(await cs.getOnSet(crewId, orgId, projectId)).toMatchObject({ sheets: [], current: null, progress: {}, canUpdate: false });
  });

  it("tracks scene progress and wrap notes for the people allowed to", async () => {
    const id = await live();
    const scene = (await get(id)).content.scenes[0].blockId!;
    await cs.setSceneProgress(adId, orgId, projectId, id, scene, { status: "partial", note: "Lost light" });
    await cs.setSceneProgress(adId, orgId, projectId, id, scene, { status: "shot" });
    let os = await cs.getOnSet(crewId, orgId, projectId, id);
    expect(os.progress[scene]).toEqual({ status: "shot", note: null });
    expect(os.canUpdate).toBe(false);
    expect((await cs.getOnSet(adId, orgId, projectId, id)).canUpdate).toBe(true);
    expect((await err(cs.setSceneProgress(crewId, orgId, projectId, id, scene, { status: "shot" }))).code).toBe("forbidden");
    expect((await err(cs.setSceneProgress(adId, orgId, projectId, id, scene, { status: "done" }))).code).toBe("validation");
    expect((await err(cs.setSceneProgress(adId, orgId, projectId, id, "not-a-scene", { status: "shot" }))).code).toBe("not_found");
    await cs.setWrapNotes(adId, orgId, projectId, id, { notes: "Wrapped 10 minutes early." });
    os = await cs.getOnSet(crewId, orgId, projectId, id);
    expect(os.current?.wrapNotes).toBe("Wrapped 10 minutes early.");
    await cs.unpublishCallSheet(producerId, orgId, projectId, id);
    expect((await err(cs.setSceneProgress(adId, orgId, projectId, id, scene, { status: "shot" }))).code).toBe("conflict");
  });
});
