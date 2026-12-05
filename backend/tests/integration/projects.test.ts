import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import { MediaAsset } from "@/server/database/models/media";
import { Project } from "@/server/database/models/project";
import { AuditEvent } from "@/server/database/models/audit-event";
import { getStorage } from "@/server/storage";
import { AppError } from "@/server/errors";
import { PERMISSIONS, ROLES, roleHas, type Role } from "@/server/permissions/defaults";
import * as orgs from "@/modules/organizations/service";
import * as media from "@/modules/media/service";
import * as projects from "@/modules/projects/service";
import { PROJECT_STATUSES, PROJECT_TYPES, defaultWorkspace } from "@/modules/projects/types";
import { describeAudit } from "@/modules/organizations/audit-format";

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

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a5f645400000000049454e44ae426082", "hex");
async function uploadCover(userId: string, orgId: string) {
  const t = await media.createUploadIntent(userId, orgId, { purpose: "project_cover", fileName: "c.png", contentType: "image/png", size: PNG.length });
  const r = await fetch(t.url, { method: "PUT", headers: t.headers, body: new Uint8Array(PNG) });
  expect(r.status).toBe(200);
  return media.confirmUpload(userId, orgId, t.intentId);
}

let ownerId: string, orgId: string, otherOwnerId: string, otherOrgId: string;
const base = { title: "Midnight Run", type: "short_film" };

beforeAll(async () => {
  await getStorage().ensureBucket();
});
beforeEach(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
  ownerId = (await mkUser("owner")).id;
  orgId = (await orgs.createOrganization(ownerId, { name: "Acme" })).id;
  otherOwnerId = (await mkUser("other")).id;
  otherOrgId = (await orgs.createOrganization(otherOwnerId, { name: "Rival" })).id;
});
afterAll(() => sequelize.close());

describe("schema and types", () => {
  it("the DB CHECK lists match the code lists", async () => {
    const [rows] = await sequelize.query("SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conrelid = 'projects'::regclass AND contype = 'c'");
    const defs = Object.fromEntries((rows as { conname: string; def: string }[]).map((r) => [r.conname, r.def]));
    for (const t of PROJECT_TYPES) expect(defs.projects_type_check).toContain(`'${t.key}'`);
    for (const s of PROJECT_STATUSES) expect(defs.projects_status_check).toContain(`'${s.key}'`);
    expect((defs.projects_type_check.match(/'[a-z_]+'::text/g) ?? []).length).toBe(PROJECT_TYPES.length);
    expect((defs.projects_status_check.match(/'[a-z_]+'::text/g) ?? []).length).toBe(PROJECT_STATUSES.length);
  });

  it("each type opens a sensible writing workspace", () => {
    expect(defaultWorkspace("feature_film")).toBe("screenplay");
    expect(defaultWorkspace("commercial")).toBe("av-scripts");
    expect(defaultWorkspace("corporate_explainer")).toBe("av-scripts");
    expect(defaultWorkspace("influencer_campaign")).toBe("short-form");
    expect(defaultWorkspace("short_form_social")).toBe("short-form");
  });
});

describe("create, read, update", () => {
  it("creates a project with details, blank optional fields stored as null, and audits it", async () => {
    const p = await projects.createProject(ownerId, orgId, { ...base, logline: "  A courier, a clock.  ", genre: "", startDate: "2027-01-10", endDate: "2027-01-12", clientBrand: "Acme" });
    expect(p).toMatchObject({ title: "Midnight Run", type: "short_film", status: "development", logline: "A courier, a clock.", genre: null, startDate: "2027-01-10", clientBrand: "Acme", archived: false });
    expect((await AuditEvent.findOne({ where: { targetId: p.id } }))?.action).toBe("project.created");
    expect((await projects.getProject(ownerId, orgId, p.id)).id).toBe(p.id);
  });

  it("validates input", async () => {
    for (const bad of [
      { ...base, title: "   " },
      { ...base, title: "x".repeat(121) },
      { ...base, type: "musical" },
      { ...base, status: "finished" },
      { ...base, startDate: "2027-02-30" },
      { ...base, startDate: "10/01/2027" },
      { ...base, startDate: "2027-03-01", endDate: "2027-02-01" },
      { ...base, logline: "x".repeat(281) },
      {},
    ]) expect((await err(projects.createProject(ownerId, orgId, bad))).code).toBe("validation");
    expect(await Project.count()).toBe(0);
  });

  it("updates, records which fields changed, and does nothing for a no-op save", async () => {
    const p = await projects.createProject(ownerId, orgId, base);
    const u = await projects.updateProject(ownerId, orgId, p.id, { ...base, status: "pre_production", logline: "New" });
    expect(u).toMatchObject({ status: "pre_production", logline: "New" });
    const ev = await AuditEvent.findOne({ where: { targetId: p.id, action: "project.updated" } });
    expect((ev!.metadata.fields as string[]).sort()).toEqual(["logline", "status"]);
    await projects.updateProject(ownerId, orgId, p.id, { ...base, status: "pre_production", logline: "New" });
    expect(await AuditEvent.count({ where: { targetId: p.id, action: "project.updated" } })).toBe(1);
    expect(describeAudit({ action: "project.updated", metadata: { fields: ["status"], status: { from: "development", to: "pre_production" } } })).toBe("changed the status from Development to Pre-production");
  });

  it("lists active and archived projects separately, newest activity first", async () => {
    const a = await projects.createProject(ownerId, orgId, { ...base, title: "A" });
    const b = await projects.createProject(ownerId, orgId, { ...base, title: "B" });
    await projects.updateProject(ownerId, orgId, a.id, { ...base, title: "A", genre: "Noir" });
    await projects.archiveProject(ownerId, orgId, b.id);
    expect((await projects.listProjects(ownerId, orgId)).map((p) => p.title)).toEqual(["A"]);
    expect((await projects.listProjects(ownerId, orgId, "archived")).map((p) => p.title)).toEqual(["B"]);
  });
});

describe("archive, restore, delete", () => {
  it("archived projects cannot be edited until restored", async () => {
    const p = await projects.createProject(ownerId, orgId, base);
    await projects.archiveProject(ownerId, orgId, p.id);
    expect((await err(projects.updateProject(ownerId, orgId, p.id, base))).code).toBe("conflict");
    expect((await projects.restoreProject(ownerId, orgId, p.id)).archived).toBe(false);
    await projects.updateProject(ownerId, orgId, p.id, { ...base, title: "Renamed" });
    const actions = (await projects.listProjectActivity(ownerId, orgId, p.id)).map((e) => e.action);
    expect(actions).toEqual(["project.updated", "project.restored", "project.archived", "project.created"]);
  });

  it("deleting needs the exact title, removes the project and its cover file", async () => {
    const p = await projects.createProject(ownerId, orgId, base);
    const cover = await uploadCover(ownerId, orgId);
    await projects.setProjectCover(ownerId, orgId, p.id, cover.id);
    const key = (await MediaAsset.findByPk(cover.id))!.objectKey;
    expect((await err(projects.deleteProject(ownerId, orgId, p.id, "nope"))).fields).toHaveProperty("confirm");
    expect(await Project.count()).toBe(1);
    await projects.deleteProject(ownerId, orgId, p.id, "Midnight Run");
    expect(await Project.count()).toBe(0);
    expect(await getStorage().headObject(key)).toBeNull();
    expect((await AuditEvent.findOne({ where: { action: "project.deleted" } }))?.metadata.title).toBe("Midnight Run");
  });
});

describe("cover image", () => {
  it("sets a cover, replaces it (old file removed), and clears it", async () => {
    const p = await projects.createProject(ownerId, orgId, base);
    const c1 = await uploadCover(ownerId, orgId);
    expect((await projects.setProjectCover(ownerId, orgId, p.id, c1.id)).coverAssetId).toBe(c1.id);
    const k1 = (await MediaAsset.findByPk(c1.id))!.objectKey;
    const c2 = await uploadCover(ownerId, orgId);
    await projects.setProjectCover(ownerId, orgId, p.id, c2.id);
    expect(await getStorage().headObject(k1)).toBeNull();
    expect((await MediaAsset.findByPk(c1.id))!.deletedAt).not.toBeNull();
    expect((await projects.setProjectCover(ownerId, orgId, p.id, null)).coverAssetId).toBeNull();
  });

  it("refuses another organization's asset, a non-cover asset, a deleted asset and junk ids", async () => {
    const p = await projects.createProject(ownerId, orgId, base);
    const foreign = await uploadCover(otherOwnerId, otherOrgId);
    expect((await err(projects.setProjectCover(ownerId, orgId, p.id, foreign.id))).code).toBe("validation");
    const t = await media.createUploadIntent(ownerId, orgId, { purpose: "media", fileName: "m.png", contentType: "image/png", size: PNG.length });
    await fetch(t.url, { method: "PUT", headers: t.headers, body: new Uint8Array(PNG) });
    const notCover = await media.confirmUpload(ownerId, orgId, t.intentId);
    expect((await err(projects.setProjectCover(ownerId, orgId, p.id, notCover.id))).code).toBe("validation");
    const gone = await uploadCover(ownerId, orgId);
    await media.deleteMedia(ownerId, orgId, gone.id);
    expect((await err(projects.setProjectCover(ownerId, orgId, p.id, gone.id))).code).toBe("validation");
    expect((await err(projects.setProjectCover(ownerId, orgId, p.id, "x"))).code).toBe("validation");
    expect((await Project.findByPk(p.id))!.coverAssetId).toBeNull();
  });
});

describe("permissions (role matrix)", () => {
  const roleFor = async (role: Role) => {
    if (role === "owner") return ownerId;
    const u = await mkUser(`r-${role}`);
    await addMember(orgId, u.id, role);
    return u.id;
  };

  it.each(ROLES.map((r) => [r]))("%s: each operation is allowed exactly when the role grants it", async (role) => {
    const seed = await projects.createProject(ownerId, orgId, { ...base, title: "Seed" });
    const uid = await roleFor(role);
    const ops: [string, () => Promise<unknown>][] = [
      ["project:create", () => projects.createProject(uid, orgId, { ...base, title: "Mine" })],
      ["project:view", () => projects.getProject(uid, orgId, seed.id)],
      ["project:update", () => projects.updateProject(uid, orgId, seed.id, { ...base, title: "Seed", genre: "x" })],
      ["project:archive", () => projects.archiveProject(uid, orgId, seed.id)],
      ["project:delete", () => projects.deleteProject(uid, orgId, seed.id, "Seed")],
    ];
    for (const [perm, run] of ops) {
      const allowed = roleHas(role, perm as (typeof PERMISSIONS)[number]);
      if (allowed) await run();
      else expect((await err(run())).code, `${role} must not ${perm}`).toBe("forbidden");
      if (perm === "project:archive" && allowed) await projects.restoreProject(ownerId, orgId, seed.id);
      if (perm === "project:delete" && allowed) await projects.createProject(ownerId, orgId, { ...base, title: "Seed" }).then((p) => (seed.id = p.id));
    }
  });
});

describe("tenancy", () => {
  it("another organization gets 404 for every operation, whether it uses the victim org id or its own", async () => {
    const p = await projects.createProject(ownerId, orgId, base);
    const calls: ((org: string) => Promise<unknown>)[] = [
      (o) => projects.getProject(otherOwnerId, o, p.id),
      (o) => projects.updateProject(otherOwnerId, o, p.id, base),
      (o) => projects.archiveProject(otherOwnerId, o, p.id),
      (o) => projects.restoreProject(otherOwnerId, o, p.id),
      (o) => projects.deleteProject(otherOwnerId, o, p.id, "Midnight Run"),
      (o) => projects.setProjectCover(otherOwnerId, o, p.id, null),
      (o) => projects.listProjectActivity(otherOwnerId, o, p.id),
    ];
    for (const c of calls) {
      expect((await err(c(orgId))).code).toBe("not_found"); // not a member of the victim org
      expect((await err(c(otherOrgId))).code).toBe("not_found"); // member of own org, but the project is not there
    }
    expect((await projects.listProjects(otherOwnerId, otherOrgId)).length).toBe(0);
    expect((await err(projects.listProjects(otherOwnerId, orgId))).code).toBe("not_found");
    expect(await Project.count()).toBe(1);
    expect((await Project.findByPk(p.id))!.title).toBe("Midnight Run");
  });

  it("malformed project ids are 404, not a database error", async () => {
    for (const id of ["x", "../etc", "' OR 1=1 --", "00000000-0000-0000-0000-000000000000"]) {
      expect((await err(projects.getProject(ownerId, orgId, id))).code).toBe("not_found");
    }
  });
});
