import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import { MediaAsset } from "@/server/database/models/media";
import { AppError } from "@/server/errors";
import { ROLES, roleHas, type Role } from "@/server/permissions/defaults";
import * as orgs from "@/modules/organizations/service";
import * as projects from "@/modules/projects/service";
import * as mb from "@/modules/moodboards/service";
import { emptyBoard, type BoardDoc, type Item } from "@/modules/moodboards/model";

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
const note = (id: string): Item => ({ id, type: "note", x: 10, y: 10, w: 200, h: 120, z: 1, text: "mood", color: "#fff4c2" });
const withItems = (items: Item[]): BoardDoc => ({ ...emptyBoard(), items });

let ownerId: string, orgId: string, projectId: string, otherOwnerId: string, otherOrgId: string;
const mk = (title = "Look book") => mb.createMoodboard(ownerId, orgId, projectId, { title });

beforeEach(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
  ownerId = (await mkUser("owner")).id;
  orgId = (await orgs.createOrganization(ownerId, { name: "Acme" })).id;
  projectId = (await projects.createProject(ownerId, orgId, { title: "Film", type: "short_film" })).id;
  otherOwnerId = (await mkUser("other")).id;
  otherOrgId = (await orgs.createOrganization(otherOwnerId, { name: "Rival" })).id;
});
afterAll(() => sequelize.close());

describe("boards", () => {
  it("creates an empty board, lists it, renames and deletes it", async () => {
    const b = await mk();
    expect(b).toMatchObject({ title: "Look book", visibility: "project", version: 1, canShare: true });
    expect(b.doc.items).toEqual([]);
    expect((await mb.listMoodboards(ownerId, orgId, projectId)).map((x) => [x.title, x.itemCount])).toEqual([["Look book", 0]]);
    await mb.updateMoodboard(ownerId, orgId, projectId, b.id, { title: "Lookbook v2" });
    expect((await mb.getMoodboard(ownerId, orgId, projectId, b.id)).title).toBe("Lookbook v2");
    expect((await err(mb.updateMoodboard(ownerId, orgId, projectId, b.id, { title: " " }))).code).toBe("validation");
    await mb.deleteMoodboard(ownerId, orgId, projectId, b.id);
    expect(await mb.listMoodboards(ownerId, orgId, projectId)).toEqual([]);
  });
  it("saves versioned documents and refuses stale saves", async () => {
    const b = await mk();
    const r1 = await mb.saveMoodboard(ownerId, orgId, projectId, b.id, { baseVersion: 1, doc: withItems([note("a")]) });
    expect(r1.version).toBe(2);
    expect((await err(mb.saveMoodboard(ownerId, orgId, projectId, b.id, { baseVersion: 1, doc: withItems([]) }))).code).toBe("conflict");
    expect((await mb.saveMoodboard(ownerId, orgId, projectId, b.id, { baseVersion: 2, doc: withItems([note("a")]) })).version).toBe(2);
    expect((await mb.getMoodboard(ownerId, orgId, projectId, b.id)).doc.items).toHaveLength(1);
    expect((await err(mb.saveMoodboard(ownerId, orgId, projectId, b.id, { baseVersion: 2, doc: { v: 1, items: [{ id: "x", type: "bogus" }] } }))).code).toBe("validation");
  });
  it("only accepts live image media of the same organization", async () => {
    const b = await mk();
    const img = (assetId: string): Item => ({ id: "im", type: "image", assetId, x: 0, y: 0, w: 100, h: 100, z: 1, caption: "" });
    const mkAsset = (organizationId: string, contentType: string, deletedAt: Date | null = null) => MediaAsset.create({ organizationId, uploadedBy: ownerId, purpose: "media", objectKey: `org/${organizationId}/${Math.random()}`, fileName: "ref", contentType, sizeBytes: 10, deletedAt });
    const good = await mkAsset(orgId, "image/png");
    const foreign = await mkAsset(otherOrgId, "image/png");
    const pdf = await mkAsset(orgId, "application/pdf");
    const gone = await mkAsset(orgId, "image/png", new Date());
    expect((await mb.saveMoodboard(ownerId, orgId, projectId, b.id, { baseVersion: 1, doc: withItems([img(good.id)]) })).version).toBe(2);
    for (const bad of [foreign.id, pdf.id, gone.id, "not-a-uuid"]) expect((await err(mb.saveMoodboard(ownerId, orgId, projectId, b.id, { baseVersion: 2, doc: withItems([img(bad)]) }))).code).toBe("validation");
  });
  it("makes archived projects read-only", async () => {
    const b = await mk();
    await projects.archiveProject(ownerId, orgId, projectId);
    expect((await err(mb.saveMoodboard(ownerId, orgId, projectId, b.id, { baseVersion: 1, doc: withItems([note("a")]) }))).code).toBe("conflict");
    expect((await err(mb.createMoodboard(ownerId, orgId, projectId, { title: "x" }))).code).toBe("conflict");
    expect((await mb.getMoodboard(ownerId, orgId, projectId, b.id)).id).toBe(b.id);
  });
});

describe("tenancy", () => {
  it("hides boards from other organizations and from other projects", async () => {
    const b = await mk();
    expect((await err(mb.getMoodboard(otherOwnerId, orgId, projectId, b.id))).code).toBe("not_found");
    const otherProject = (await projects.createProject(otherOwnerId, otherOrgId, { title: "X", type: "short_film" })).id;
    expect((await err(mb.getMoodboard(otherOwnerId, otherOrgId, otherProject, b.id))).code).toBe("not_found");
    const secondProject = (await projects.createProject(ownerId, orgId, { title: "Second", type: "short_film" })).id;
    expect((await err(mb.getMoodboard(ownerId, orgId, secondProject, b.id))).code).toBe("not_found");
    expect((await err(mb.saveMoodboard(otherOwnerId, otherOrgId, otherProject, b.id, { baseVersion: 1, doc: emptyBoard() }))).code).toBe("not_found");
    expect((await err(mb.deleteMoodboard(otherOwnerId, orgId, projectId, b.id))).code).toBe("not_found");
  });
});

describe("sharing", () => {
  it("shows project-wide boards to everyone and selected boards only to the chosen people", async () => {
    const writer = await mkUser("writer");
    const crew = await mkUser("crew");
    const client = await mkUser("client");
    await addMember(orgId, writer.id, "screenwriter");
    await addMember(orgId, crew.id, "crew_member");
    await addMember(orgId, client.id, "client_viewer");
    const b = await mk();
    for (const u of [writer.id, crew.id, client.id]) expect((await mb.getMoodboard(u, orgId, projectId, b.id)).id).toBe(b.id);

    const shared = await mb.setMoodboardSharing(ownerId, orgId, projectId, b.id, { visibility: "selected", userIds: [crew.id] });
    expect(shared).toEqual({ visibility: "selected", sharedWith: [crew.id] });
    expect((await mb.getMoodboard(crew.id, orgId, projectId, b.id)).id).toBe(b.id);
    expect((await err(mb.getMoodboard(writer.id, orgId, projectId, b.id))).code).toBe("not_found");
    expect((await err(mb.getMoodboard(client.id, orgId, projectId, b.id))).code).toBe("not_found");
    expect(await mb.listMoodboards(writer.id, orgId, projectId)).toEqual([]);
    expect(await mb.listMoodboards(crew.id, orgId, projectId)).toHaveLength(1);
    expect(await mb.listMoodboards(ownerId, orgId, projectId)).toHaveLength(1);
    // The person who may not see it cannot edit it either, even with edit rights.
    expect((await err(mb.saveMoodboard(writer.id, orgId, projectId, b.id, { baseVersion: 1, doc: emptyBoard() }))).code).toBe("not_found");
    // A chosen viewer without edit rights can look but not change.
    expect((await err(mb.saveMoodboard(crew.id, orgId, projectId, b.id, { baseVersion: 1, doc: emptyBoard() }))).code).toBe("forbidden");
    expect((await mb.getMoodboard(crew.id, orgId, projectId, b.id)).sharedWith).toEqual([]);

    await mb.setMoodboardSharing(ownerId, orgId, projectId, b.id, { visibility: "project", userIds: [crew.id] });
    expect((await mb.getMoodboard(writer.id, orgId, projectId, b.id)).id).toBe(b.id);
    expect((await mb.getMoodboard(ownerId, orgId, projectId, b.id)).sharedWith).toEqual([]);
  });
  it("only lets owners, admins and senior roles change sharing, and only to members of this organization", async () => {
    const writer = await mkUser("writer");
    const producer = await mkUser("prod");
    await addMember(orgId, writer.id, "screenwriter");
    await addMember(orgId, producer.id, "producer");
    const b = await mk();
    expect((await err(mb.setMoodboardSharing(writer.id, orgId, projectId, b.id, { visibility: "selected", userIds: [] }))).code).toBe("forbidden");
    expect((await mb.setMoodboardSharing(producer.id, orgId, projectId, b.id, { visibility: "selected", userIds: [writer.id] })).sharedWith).toEqual([writer.id]);
    expect((await err(mb.setMoodboardSharing(ownerId, orgId, projectId, b.id, { visibility: "selected", userIds: [otherOwnerId] }))).code).toBe("validation");
    expect((await err(mb.setMoodboardSharing(ownerId, orgId, projectId, b.id, { visibility: "selected", userIds: ["nope"] }))).code).toBe("validation");
    expect((await err(mb.setMoodboardSharing(ownerId, orgId, projectId, b.id, { visibility: "everyone", userIds: [] }))).code).toBe("validation");
  });
});

describe("roles", () => {
  it.each(ROLES.filter((r) => r !== "owner"))("%s follows the permission table", async (role) => {
    const u = await mkUser(role);
    await addMember(orgId, u.id, role);
    const b = await mk();
    const view = roleHas(role, "moodboard:view");
    const edit = roleHas(role, "moodboard:edit");
    const code = async (p: Promise<unknown>) => ((await p.then(() => null, (e) => e)) as AppError | null)?.code ?? "ok";
    expect(await code(mb.listMoodboards(u.id, orgId, projectId))).toBe(view ? "ok" : "forbidden");
    expect(await code(mb.getMoodboard(u.id, orgId, projectId, b.id))).toBe(view ? "ok" : "forbidden");
    expect(await code(mb.createMoodboard(u.id, orgId, projectId, { title: "Mine" }))).toBe(edit ? "ok" : "forbidden");
    expect(await code(mb.saveMoodboard(u.id, orgId, projectId, b.id, { baseVersion: 1, doc: withItems([note("n")]) }))).toBe(edit ? "ok" : "forbidden");
    expect(await code(mb.setMoodboardSharing(u.id, orgId, projectId, b.id, { visibility: "project", userIds: [] }))).toBe(roleHas(role, "moodboard:share") ? "ok" : "forbidden");
  });
});
