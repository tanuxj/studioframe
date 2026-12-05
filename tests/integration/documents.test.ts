import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import { Script, ScriptRevision } from "@/server/database/models/script";
import { AppError } from "@/server/errors";
import { ROLES, roleHas, type Role } from "@/server/permissions/defaults";
import * as orgs from "@/modules/organizations/service";
import * as projects from "@/modules/projects/service";
import * as scripts from "@/modules/scripts/service";
import * as comments from "@/modules/comments/service";
import * as tasks from "@/modules/tasks/service";
import { exportScript } from "@/modules/scripts/exports";
import { DOC_TYPE_KEYS, emptyDocument } from "@/modules/scripts/document/model";
import { scriptPath } from "@/modules/scripts/anchors";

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

let ownerId: string, orgId: string, projectId: string, otherOwnerId: string, otherOrgId: string;
const mkDoc = (extra: Record<string, unknown> = {}) => scripts.createScript(ownerId, orgId, projectId, { kind: "document", title: "Treatment", docType: "treatment", ...extra });

beforeEach(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
  ownerId = (await mkUser("owner")).id;
  orgId = (await orgs.createOrganization(ownerId, { name: "Acme" })).id;
  projectId = (await projects.createProject(ownerId, orgId, { title: "Film", type: "short_film" })).id;
  otherOwnerId = (await mkUser("other")).id;
  otherOrgId = (await orgs.createOrganization(otherOwnerId, { name: "Rival" })).id;
});
afterAll(() => sequelize.close());

describe("development documents", () => {
  it("creates every type from its outline, listed with its type", async () => {
    for (const k of DOC_TYPE_KEYS) {
      const d = await mkDoc({ title: `Doc ${k}`, docType: k });
      expect(d).toMatchObject({ kind: "document", version: 1, docType: k, content: emptyDocument(k) });
    }
    const list = await scripts.listScripts(ownerId, orgId, projectId);
    expect(list.filter((s) => s.kind === "document").map((s) => s.docType).sort()).toEqual([...DOC_TYPE_KEYS].sort());
    // other kinds carry no document type
    const sp = await scripts.createScript(ownerId, orgId, projectId, { kind: "screenplay", title: "S" });
    expect((await scripts.listScripts(ownerId, orgId, projectId)).find((s) => s.id === sp.id)).not.toHaveProperty("docType");
  });

  it("defaults to plain notes and refuses a bad or misplaced type", async () => {
    expect((await scripts.createScript(ownerId, orgId, projectId, { kind: "document", title: "Misc" })).content).toEqual({ docType: "notes", body: "" });
    expect((await err(mkDoc({ docType: "poem" }))).code).toBe("validation");
    expect((await err(scripts.createScript(ownerId, orgId, projectId, { kind: "screenplay", title: "S", docType: "logline" }))).code).toBe("validation");
    expect((await err(scripts.createScript(ownerId, orgId, projectId, { kind: "document", title: "x", template: "listicle" }))).code).toBe("validation");
  });

  it("saves, versions and restores like a script, and refuses malformed content", async () => {
    const d = await mkDoc();
    const saved = await scripts.saveScript(ownerId, orgId, d.id, { baseVersion: 1, content: { docType: "treatment", body: "Opening image: a kettle." }, manual: true, label: "First pass" });
    expect(saved).toMatchObject({ version: 2 });
    await scripts.saveScript(ownerId, orgId, d.id, { baseVersion: 2, content: { docType: "treatment", body: "Rewritten." } });
    const revs = await scripts.listRevisions(ownerId, orgId, d.id);
    const first = revs.find((r) => r.label === "First pass")!;
    await scripts.restoreRevision(ownerId, orgId, d.id, first.id);
    expect(((await scripts.getScript(ownerId, orgId, d.id)).content as { body: string }).body).toBe("Opening image: a kettle.");
    for (const bad of [{ docType: "poem", body: "x" }, { docType: "treatment" }, { docType: "treatment", body: "x".repeat(200_001) }, { body: "x" }, "text", null]) {
      expect((await err(scripts.saveScript(ownerId, orgId, d.id, { baseVersion: 4, content: bad }))).code, JSON.stringify(bad)?.slice(0, 50)).toBe("validation");
    }
  });

  it("refuses a stale save and keeps the loser in history", async () => {
    const d = await mkDoc();
    await scripts.saveScript(ownerId, orgId, d.id, { baseVersion: 1, content: { docType: "treatment", body: "A" } });
    expect((await err(scripts.saveScript(ownerId, orgId, d.id, { baseVersion: 1, content: { docType: "treatment", body: "B" } }))).code).toBe("conflict");
    expect(await ScriptRevision.count({ where: { scriptId: d.id, kind: "conflict" } })).toBe(1);
  });

  it("can be copied, locked and deleted, and the lock stops edits", async () => {
    const d = await mkDoc();
    const copy = await scripts.duplicateScript(ownerId, orgId, d.id, { title: "Treatment v2" });
    expect(copy).toMatchObject({ kind: "document", title: "Treatment v2", docType: "treatment" });
    await scripts.setScriptLocked(ownerId, orgId, d.id, true);
    expect((await err(scripts.saveScript(ownerId, orgId, d.id, { baseVersion: 1, content: { docType: "treatment", body: "x" } }))).code).toBe("conflict");
    await scripts.setScriptLocked(ownerId, orgId, d.id, false);
    await scripts.deleteScript(ownerId, orgId, copy.id);
    expect(await Script.count({ where: { projectId, kind: "document" } })).toBe(1);
  });

  it("exports as a plain text file with its title and type on top", async () => {
    const d = await mkDoc({ title: "Night Drive: Pitch" , docType: "pitch" });
    await scripts.saveScript(ownerId, orgId, d.id, { baseVersion: 1, content: { docType: "pitch", body: "The idea\r\nA drive.\r\n\r\n\r\n" } });
    const f = await exportScript(ownerId, orgId, d.id, "txt");
    expect(f).toMatchObject({ filename: "Night-Drive-Pitch.txt", contentType: "text/plain; charset=utf-8" });
    expect(f.body).toBe("Night Drive: Pitch\nPitch document\n\nThe idea\nA drive.\n");
    expect((await err(exportScript(ownerId, orgId, d.id, "csv"))).code).toBe("validation");
    expect((await err(exportScript(ownerId, orgId, d.id, "fdx"))).code).toBe("validation");
  });

  it("takes comments and tasks on the whole document, but nothing pinned inside it", async () => {
    const d = await mkDoc();
    const c = await comments.createComment(ownerId, orgId, d.id, { body: "Needs a stronger ending." });
    expect(c).toMatchObject({ anchorId: null, excerpt: null });
    expect((await err(comments.createComment(ownerId, orgId, d.id, { body: "x", anchorId: "para-1" }))).code).toBe("validation");
    const t = await tasks.createTask(ownerId, orgId, d.id, { title: "Rewrite the ending" });
    expect(t).toMatchObject({ anchorId: null, scriptId: d.id });
    expect(scriptPath(projectId, "document", d.id)).toBe(`/projects/${projectId}/development/${d.id}`);
  });

  it("follows the script permissions: edit to create, view to read, other organizations see nothing", async () => {
    const d = await mkDoc();
    for (const role of ROLES) {
      const u = await mkUser(`r-${role}`);
      await addMember(orgId, u.id, role);
      const make = scripts.createScript(u.id, orgId, projectId, { kind: "document", title: `by ${role}`, docType: "notes" });
      if (roleHas(role, "script:edit")) await make;
      else expect((await err(make)).code, role).toBe("forbidden");
      const read = scripts.getScript(u.id, orgId, d.id);
      if (roleHas(role, "script:view")) await read;
      else expect((await err(read)).code, role).toBe("forbidden");
    }
    expect((await err(scripts.getScript(otherOwnerId, otherOrgId, d.id))).code).toBe("not_found");
    expect((await err(scripts.getScript(otherOwnerId, orgId, d.id))).code).toBe("not_found");
    expect((await err(scripts.createScript(otherOwnerId, otherOrgId, projectId, { kind: "document", title: "x" }))).code).toBe("not_found");
    await projects.archiveProject(ownerId, orgId, projectId);
    expect((await err(mkDoc())).code).toBe("conflict");
    expect((await err(scripts.saveScript(ownerId, orgId, d.id, { baseVersion: 1, content: { docType: "treatment", body: "x" } }))).code).toBe("conflict");
  });

  it("the database refuses an unknown kind", async () => {
    await expect(sequelize.query(`INSERT INTO scripts (organization_id, project_id, kind, title, content) VALUES ('${orgId}', '${projectId}', 'poem', 'x', '{}')`)).rejects.toThrow();
    await expect(sequelize.query(`INSERT INTO scripts (organization_id, project_id, kind, title, content) VALUES ('${orgId}', '${projectId}', 'document', 'ok', '{}')`)).resolves.toBeDefined();
  });
});
