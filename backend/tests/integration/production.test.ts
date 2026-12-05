import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import { Notification } from "@/server/database/models/collab";
import { getStorage } from "@/server/storage";
import { AppError } from "@/server/errors";
import { ROLES, roleHas, type Role } from "@/server/permissions/defaults";
import * as orgs from "@/modules/organizations/service";
import * as projects from "@/modules/projects/service";
import * as bd from "@/modules/breakdown/service";
import * as sc from "@/modules/schedule/service";
import * as media from "@/modules/media/service";
import * as people from "@/modules/people/service";
import * as loc from "@/modules/locations/service";
import * as files from "@/modules/files/service";
import * as tasks from "@/modules/tasks/service";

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

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
async function upload(userId: string, organizationId: string, purpose: "document" | "media", name: string, type: string, body: Buffer) {
  const t = await media.createUploadIntent(userId, organizationId, { purpose, fileName: name, contentType: type, size: body.length });
  const res = await fetch(t.url, { method: "PUT", headers: t.headers, body: new Uint8Array(body) });
  expect(res.ok).toBe(true);
  return media.confirmUpload(userId, organizationId, t.intentId);
}

let ownerId: string, orgId: string, projectId: string, producerId: string, crewId: string, viewerId: string, otherOwnerId: string, otherOrgId: string, otherProjectId: string;

beforeAll(async () => {
  await getStorage().ensureBucket();
});
beforeEach(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
  ownerId = (await mkUser("owner")).id;
  orgId = (await orgs.createOrganization(ownerId, { name: "Acme" })).id;
  projectId = (await projects.createProject(ownerId, orgId, { title: "Film", type: "short_film" })).id;
  producerId = (await mkUser("producer")).id;
  crewId = (await mkUser("crew")).id;
  viewerId = (await mkUser("viewer")).id;
  await addMember(orgId, producerId, "producer");
  await addMember(orgId, crewId, "crew_member");
  await addMember(orgId, viewerId, "client_viewer");
  otherOwnerId = (await mkUser("rival")).id;
  otherOrgId = (await orgs.createOrganization(otherOwnerId, { name: "Rival" })).id;
  otherProjectId = (await projects.createProject(otherOwnerId, otherOrgId, { title: "Theirs", type: "short_film" })).id;
});
afterAll(async () => {
  await sequelize.close();
});

describe("permissions", () => {
  it("lets producers edit, crew only read, and clients see none of it", () => {
    expect(roleHas("producer", "people:edit")).toBe(true);
    expect(roleHas("crew_member", "people:view")).toBe(true);
    expect(roleHas("crew_member", "people:edit")).toBe(false);
    expect(roleHas("crew_member", "location:edit")).toBe(false);
    for (const p of ["people:view", "location:view", "documents:view"] as const) expect(roleHas("client_viewer", p)).toBe(false);
    // every role keeps working: nobody gained an edit right without a view right
    for (const r of ROLES) {
      if (roleHas(r, "people:edit")) expect(roleHas(r, "people:view")).toBe(true);
      if (roleHas(r, "location:edit")) expect(roleHas(r, "location:view")).toBe(true);
    }
  });
});

describe("cast and crew", () => {
  it("creates, lists, edits and deletes people, scoped to the project and organization", async () => {
    const { id } = await people.createPerson(producerId, orgId, projectId, { kind: "crew", name: "Dana Lee", title: "Gaffer", department: "Lighting", email: "dana@example.com", phone: "+1 555 0100" });
    const { people: list, canEdit } = await people.listPeople(producerId, orgId, projectId);
    expect(canEdit).toBe(true);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: "Dana Lee", department: "Lighting", email: "dana@example.com" });
    await people.updatePerson(producerId, orgId, projectId, id, { title: "Best boy" });
    expect((await people.listPeople(producerId, orgId, projectId)).people[0].title).toBe("Best boy");
    // the rival cannot see or touch it
    expect((await err(people.listPeople(otherOwnerId, otherOrgId, projectId))).code).toBe("not_found");
    expect((await err(people.updatePerson(otherOwnerId, otherOrgId, otherProjectId, id, { title: "x" }))).code).toBe("not_found");
    expect((await err(people.deletePerson(otherOwnerId, otherOrgId, otherProjectId, id))).code).toBe("not_found");
    await people.deletePerson(producerId, orgId, projectId, id);
    expect((await people.listPeople(producerId, orgId, projectId)).people).toHaveLength(0);
  });

  it("validates input and refuses people who may not edit", async () => {
    expect((await err(people.createPerson(producerId, orgId, projectId, { kind: "crew", name: " " }))).fields).toHaveProperty("name");
    expect((await err(people.createPerson(producerId, orgId, projectId, { kind: "crew", name: "A", email: "nope" }))).fields).toHaveProperty("email");
    expect((await err(people.createPerson(producerId, orgId, projectId, { kind: "crew", name: "A", phone: "abc" }))).fields).toHaveProperty("phone");
    expect((await err(people.createPerson(producerId, orgId, projectId, { kind: "crew", name: "A", department: "Underwater" }))).fields).toHaveProperty("department");
    expect((await err(people.createPerson(producerId, orgId, projectId, { kind: "cast", name: "A", department: "Lighting" }))).fields).toHaveProperty("department");
    expect((await err(people.createPerson(crewId, orgId, projectId, { kind: "crew", name: "A" }))).code).toBe("forbidden");
    expect((await err(people.createPerson(viewerId, orgId, projectId, { kind: "crew", name: "A" }))).code).toBe("forbidden");
    expect((await err(people.listPeople(viewerId, orgId, projectId))).code).toBe("forbidden");
  });

  it("hides email, phone and the emergency contact from people without the right to see them", async () => {
    await people.createPerson(producerId, orgId, projectId, { kind: "cast", name: "Mara", title: "Lead", email: "mara@example.com", phone: "+1 555 0111", emergencyContact: "Tom 555 0112" });
    const seen = (await people.listPeople(crewId, orgId, projectId)).people[0];
    expect(seen).toMatchObject({ name: "Mara", email: null, phone: null, emergencyContact: null, sensitiveHidden: true });
    expect(JSON.stringify(seen)).not.toContain("mara@example.com");
    const all = (await people.listContacts(crewId, orgId))[0];
    expect(all.email).toBeNull();
    expect((await people.listContacts(producerId, orgId))[0].email).toBe("mara@example.com");
  });

  it("keeps one head per department and groups crew by department", async () => {
    const a = await people.createPerson(producerId, orgId, projectId, { kind: "crew", name: "Ann", department: "Camera", isHead: true });
    await people.createPerson(producerId, orgId, projectId, { kind: "crew", name: "Ben", department: "Camera" });
    const c = await people.createPerson(producerId, orgId, projectId, { kind: "crew", name: "Cy", department: "Camera", isHead: true });
    const depts = await people.listDepartments(crewId, orgId, projectId);
    expect(depts).toHaveLength(1);
    expect(depts[0].department).toBe("Camera");
    expect(depts[0].head?.id).toBe(c.id);
    expect(depts[0].crew.map((p) => p.name).sort()).toEqual(["Ann", "Ben"]);
    expect(a.id).not.toBe(c.id);
  });

  it("links a cast member to a breakdown cast element and shows that character's availability", async () => {
    const el = await bd.createElement(ownerId, orgId, projectId, { category: "cast", name: "BOB" });
    const prop = await bd.createElement(ownerId, orgId, projectId, { category: "props", name: "Spoon" });
    const { id } = await people.createPerson(producerId, orgId, projectId, { kind: "cast", name: "Robert Chen", title: "Bob", elementId: el.id });
    await sc.addUnavailability(ownerId, orgId, projectId, { elementId: el.id, from: "2026-05-04", to: "2026-05-06", note: "Other shoot" });
    const row = (await people.listPeople(producerId, orgId, projectId)).people[0];
    expect(row.elementName).toBe("BOB");
    expect(row.unavailable).toEqual([expect.objectContaining({ from: "2026-05-04", to: "2026-05-06", note: "Other shoot" })]);
    // one cast member per character; only cast elements; only this project's
    expect((await err(people.createPerson(producerId, orgId, projectId, { kind: "cast", name: "Twin", elementId: el.id }))).fields).toHaveProperty("elementId");
    expect((await err(people.createPerson(producerId, orgId, projectId, { kind: "cast", name: "X", elementId: prop.id }))).fields).toHaveProperty("elementId");
    expect((await err(people.createPerson(producerId, orgId, projectId, { kind: "crew", name: "Y", elementId: el.id }))).fields).toHaveProperty("elementId");
    const opts = await people.linkOptions(producerId, orgId, projectId);
    expect(opts.elements).toEqual([{ id: el.id, name: "BOB", taken: true }]);
    await people.updatePerson(producerId, orgId, projectId, id, { elementId: null });
    expect((await people.listPeople(producerId, orgId, projectId)).people[0].unavailable).toEqual([]);
  });

  it("links to organization members only, once each", async () => {
    const { id } = await people.createPerson(producerId, orgId, projectId, { kind: "crew", name: "Crew Member", userId: crewId });
    expect((await people.listPeople(producerId, orgId, projectId)).people[0].userName).toBe("crew");
    expect((await err(people.createPerson(producerId, orgId, projectId, { kind: "crew", name: "Twin", userId: crewId }))).fields).toHaveProperty("userId");
    expect((await err(people.updatePerson(producerId, orgId, projectId, id, { userId: otherOwnerId }))).fields).toHaveProperty("userId");
  });

  it("is read-only once the project is archived", async () => {
    await projects.archiveProject(ownerId, orgId, projectId);
    expect((await err(people.createPerson(producerId, orgId, projectId, { kind: "crew", name: "A" }))).code).toBe("conflict");
  });
});

describe("locations", () => {
  it("creates, edits and deletes with validation and tenancy", async () => {
    const { id } = await loc.createLocation(producerId, orgId, projectId, { name: "Old Mill", address: "1 Mill Lane", kind: "practical", permitStatus: "needed", contactName: "Owner", contactPhone: "+44 20 7946 0000", scenes: "Sc 3, 7" });
    const list = await loc.listLocations(crewId, orgId, projectId);
    expect(list.canEdit).toBe(false);
    expect(list.locations[0]).toMatchObject({ name: "Old Mill", permitStatus: "needed", contactName: null, contactPhone: null, sensitiveHidden: true });
    const full = await loc.listLocations(producerId, orgId, projectId);
    expect(full.locations[0].contactPhone).toBe("+44 20 7946 0000");
    await loc.updateLocation(producerId, orgId, projectId, id, { status: "booked" });
    expect((await loc.listLocations(producerId, orgId, projectId)).locations[0].status).toBe("booked");
    expect((await err(loc.createLocation(producerId, orgId, projectId, { name: "" }))).fields).toHaveProperty("name");
    expect((await err(loc.createLocation(producerId, orgId, projectId, { name: "A", status: "maybe" }))).fields).toHaveProperty("status");
    expect((await err(loc.createLocation(crewId, orgId, projectId, { name: "A" }))).code).toBe("forbidden");
    expect((await err(loc.updateLocation(otherOwnerId, otherOrgId, otherProjectId, id, { name: "Mine now" }))).code).toBe("not_found");
    expect((await err(loc.listLocations(otherOwnerId, otherOrgId, projectId))).code).toBe("not_found");
    await loc.deleteLocation(producerId, orgId, projectId, id);
    expect((await loc.listLocations(producerId, orgId, projectId)).locations).toHaveLength(0);
  });
});

describe("project tasks and My Tasks", () => {
  it("creates board tasks, notifies the assignee, and lists them under My Tasks", async () => {
    const t = await tasks.createProjectTask(producerId, orgId, projectId, { title: "Book the van", assigneeIds: [crewId], priority: "high", dueDate: "2026-05-01" });
    expect(t.scriptId).toBeNull();
    const n = await Notification.findAll({ where: { userId: crewId } });
    expect(n).toHaveLength(1);
    expect(n[0].link).toBe(`/projects/${projectId}/tasks`);
    const mine = await tasks.listMyTasks(crewId, orgId);
    expect(mine).toEqual([expect.objectContaining({ title: "Book the van", projectId, projectTitle: "Film" })]);
    expect(await tasks.listMyTasks(viewerId, orgId).catch(() => "no")).toBe("no");
    // the assignee can finish it; the producer is told
    await tasks.updateTask(crewId, orgId, t.id, { status: "done" });
    expect((await tasks.listMyTasks(crewId, orgId))[0].status).toBe("done");
    expect(await Notification.count({ where: { userId: producerId, kind: "task_done" } })).toBe(1);
    const board = await tasks.listProjectTasks(crewId, orgId, projectId);
    expect(board.tasks).toHaveLength(1);
    expect(board.canCreate).toBe(false);
  });

  it("orders open tasks by due date before finished ones, and keeps people apart", async () => {
    const a = await tasks.createProjectTask(producerId, orgId, projectId, { title: "Late", assigneeIds: [crewId], dueDate: "2026-06-01" });
    await tasks.createProjectTask(producerId, orgId, projectId, { title: "Early", assigneeIds: [crewId], dueDate: "2026-05-01" });
    await tasks.createProjectTask(producerId, orgId, projectId, { title: "Not mine", assigneeIds: [producerId] });
    await tasks.updateTask(crewId, orgId, a.id, { status: "done" });
    expect((await tasks.listMyTasks(crewId, orgId)).map((x) => x.title)).toEqual(["Early", "Late"]);
    expect(await tasks.listMyTasks(otherOwnerId, otherOrgId)).toEqual([]);
  });

  it("refuses tasks from people who cannot create them and assignees outside the organization", async () => {
    expect((await err(tasks.createProjectTask(crewId, orgId, projectId, { title: "x" }))).code).toBe("forbidden");
    expect((await err(tasks.createProjectTask(producerId, orgId, projectId, { title: "x", assigneeIds: [otherOwnerId] }))).fields).toHaveProperty("assigneeIds");
    expect((await err(tasks.createProjectTask(producerId, orgId, projectId, { title: "" }))).fields).toHaveProperty("title");
    expect((await err(tasks.listProjectTasks(otherOwnerId, otherOrgId, projectId))).code).toBe("not_found");
  });
});

describe("files, the media library and sharing", () => {
  it("adds an uploaded document, lists it, downloads it and removes it", async () => {
    const asset = await upload(producerId, orgId, "document", "contract.pdf", "application/pdf", PDF);
    const f = await files.addFile(producerId, orgId, projectId, { assetId: asset.id, kind: "document", title: "Location release", category: "release", tags: ["mill", "mill", "legal"] });
    expect(f).toMatchObject({ title: "Location release", category: "release", tags: ["mill", "legal"], fileName: "contract.pdf", canManage: true });
    const seen = await files.listFiles(crewId, orgId, projectId, "document");
    expect(seen.files).toHaveLength(1);
    expect(seen.files[0].canManage).toBe(false);
    expect((await files.listFiles(crewId, orgId, projectId, "media")).files).toHaveLength(0);
    const url = await files.fileDownloadUrl(crewId, orgId, projectId, f.id);
    const res = await fetch(url);
    expect(res.ok).toBe(true);
    expect(Buffer.from(await res.arrayBuffer()).equals(PDF)).toBe(true);
    expect((await err(files.deleteFile(crewId, orgId, projectId, f.id))).code).toBe("forbidden");
    await files.deleteFile(producerId, orgId, projectId, f.id);
    expect((await files.listFiles(producerId, orgId, projectId)).files).toHaveLength(0);
    expect((await err(fetch(url).then((r) => (r.ok ? Promise.reject(new Error("still there")) : Promise.reject(new AppError("not_found", "gone")))))).code).toBe("not_found");
  });

  it("checks the upload belongs to the caller, matches the kind, and is used once", async () => {
    const asset = await upload(producerId, orgId, "document", "a.pdf", "application/pdf", PDF);
    expect((await err(files.addFile(ownerId, orgId, projectId, { assetId: asset.id, kind: "document" }))).fields).toHaveProperty("assetId");
    expect((await err(files.addFile(producerId, orgId, projectId, { assetId: asset.id, kind: "media" }))).fields).toHaveProperty("assetId");
    expect((await err(files.addFile(producerId, orgId, projectId, { assetId: "nope", kind: "document" }))).fields).toHaveProperty("assetId");
    await files.addFile(producerId, orgId, projectId, { assetId: asset.id, kind: "document" });
    expect((await err(files.addFile(producerId, orgId, projectId, { assetId: asset.id, kind: "document" }))).code).toBe("conflict");
    expect((await err(files.addFile(crewId, orgId, projectId, { assetId: asset.id, kind: "document" }))).code).toBe("forbidden");
    // a rival cannot attach this organization's upload to their project
    expect((await err(files.addFile(otherOwnerId, otherOrgId, otherProjectId, { assetId: asset.id, kind: "document" }))).fields).toHaveProperty("assetId");
  });

  it("restricts a file to managers and keeps it out of everyone else's lists, downloads and links", async () => {
    const asset = await upload(producerId, orgId, "document", "budget.pdf", "application/pdf", PDF);
    const f = await files.addFile(producerId, orgId, projectId, { assetId: asset.id, kind: "document", visibility: "managers" });
    expect((await files.listFiles(crewId, orgId, projectId)).files).toHaveLength(0);
    expect((await files.listLibrary(crewId, orgId))).toHaveLength(0);
    expect((await files.listFiles(producerId, orgId, projectId)).files).toHaveLength(1);
    expect((await err(files.fileDownloadUrl(crewId, orgId, projectId, f.id))).code).toBe("not_found");
    expect((await err(files.updateFile(crewId, orgId, projectId, f.id, { title: "x" }))).code).toBe("not_found");
    expect((await err(files.createShareLink(producerId, orgId, projectId, f.id, { days: 3 }))).code).toBe("conflict");
  });

  it("shares a file by an expiring link that can be revoked, and never stores the token", async () => {
    const asset = await upload(producerId, orgId, "document", "call.pdf", "application/pdf", PDF);
    const f = await files.addFile(producerId, orgId, projectId, { assetId: asset.id, kind: "document" });
    const { token, expiresAt } = await files.createShareLink(producerId, orgId, projectId, f.id, { days: 2 });
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now() + 47 * 3600_000);
    const [rows] = (await sequelize.query("SELECT token_hash FROM file_share_links")) as [{ token_hash: string }[], unknown];
    expect(rows[0].token_hash).not.toBe(token);
    expect(JSON.stringify(rows)).not.toContain(token);
    const url = await files.resolveShareLink(token);
    expect(Buffer.from(await (await fetch(url)).arrayBuffer()).equals(PDF)).toBe(true);
    const links = await files.listShareLinks(producerId, orgId, projectId, f.id);
    expect(links).toHaveLength(1);
    expect(JSON.stringify(links)).not.toContain(token);
    expect((await err(files.createShareLink(producerId, orgId, projectId, f.id, { days: 31 }))).fields).toHaveProperty("days");
    expect((await err(files.createShareLink(crewId, orgId, projectId, f.id, { days: 3 }))).code).toBe("forbidden");
    await files.revokeShareLink(producerId, orgId, projectId, f.id, links[0].id);
    expect((await err(files.resolveShareLink(token))).code).toBe("not_found");
  });

  it("stops a link working when it expires, the file is removed, or the file is restricted", async () => {
    const asset = await upload(producerId, orgId, "document", "x.pdf", "application/pdf", PDF);
    const f = await files.addFile(producerId, orgId, projectId, { assetId: asset.id, kind: "document" });
    const a = await files.createShareLink(producerId, orgId, projectId, f.id, { days: 1 });
    await sequelize.query("UPDATE file_share_links SET expires_at = now() - interval '1 minute'");
    expect((await err(files.resolveShareLink(a.token))).code).toBe("not_found");
    const b = await files.createShareLink(producerId, orgId, projectId, f.id, { days: 1 });
    await files.updateFile(producerId, orgId, projectId, f.id, { visibility: "managers" });
    expect((await err(files.resolveShareLink(b.token))).code).toBe("not_found");
    await files.updateFile(producerId, orgId, projectId, f.id, { visibility: "team" });
    expect((await err(files.resolveShareLink(b.token))).code).toBe("not_found"); // revoked for good, not just hidden
    const c = await files.createShareLink(producerId, orgId, projectId, f.id, { days: 1 });
    await files.deleteFile(producerId, orgId, projectId, f.id);
    expect((await err(files.resolveShareLink(c.token))).code).toBe("not_found");
    expect((await err(files.resolveShareLink("short"))).code).toBe("not_found");
    expect((await err(files.resolveShareLink("x".repeat(43)))).code).toBe("not_found");
  });

  it("lists the whole organization's library by kind, never another organization's", async () => {
    const d = await upload(producerId, orgId, "document", "d.pdf", "application/pdf", PDF);
    const m = await upload(producerId, orgId, "media", "m.png", "image/png", Buffer.from("89504e470d0a1a0a", "hex"));
    await files.addFile(producerId, orgId, projectId, { assetId: d.id, kind: "document" });
    await files.addFile(producerId, orgId, projectId, { assetId: m.id, kind: "media", category: "reference" });
    expect((await files.listLibrary(crewId, orgId)).map((x) => x.kind).sort()).toEqual(["document", "media"]);
    expect((await files.listLibrary(crewId, orgId, "media")).map((x) => x.projectTitle)).toEqual(["Film"]);
    expect(await files.listLibrary(otherOwnerId, otherOrgId)).toEqual([]);
    expect((await err(files.listLibrary(viewerId, orgId))).code).toBe("forbidden");
  });
});
