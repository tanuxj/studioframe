import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import { AppError } from "@/server/errors";
import { ROLES, roleHas, type Role } from "@/server/permissions/defaults";
import * as orgs from "@/modules/organizations/service";
import * as projects from "@/modules/projects/service";
import * as notes from "@/modules/scripts/character-notes";

const sequelize = getSequelize();
const mkUser = (name: string) => User.create({ email: `${name}@example.com`, name, passwordHash: "x", emailVerifiedAt: new Date() });
async function err(p: Promise<unknown>): Promise<AppError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    return e as AppError;
  }
  throw new Error("expected the call to be rejected");
}

let ownerId: string, orgId: string, projectId: string, rivalId: string, rivalOrg: string;
beforeEach(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
  ownerId = (await mkUser("owner")).id;
  orgId = (await orgs.createOrganization(ownerId, { name: "Acme" })).id;
  projectId = (await projects.createProject(ownerId, orgId, { title: "Film", type: "short_film" })).id;
  rivalId = (await mkUser("rival")).id;
  rivalOrg = (await orgs.createOrganization(rivalId, { name: "Rival" })).id;
});
afterAll(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
});

describe("character notes", () => {
  it("saves, updates and removes a note, matching the name however it is typed", async () => {
    expect(await notes.listCharacterNotes(ownerId, orgId, projectId)).toEqual({});
    expect(await notes.setCharacterNote(ownerId, orgId, projectId, { name: "Arjun", notes: "  Quiet. Never finishes a sentence.  " })).toEqual({ name: "ARJUN", notes: "Quiet. Never finishes a sentence." });
    await notes.setCharacterNote(ownerId, orgId, projectId, { name: "  arjun ", notes: "Quiet." });
    await notes.setCharacterNote(ownerId, orgId, projectId, { name: "Mrs  Rao", notes: "The landlady." });
    expect(await notes.listCharacterNotes(ownerId, orgId, projectId)).toEqual({ ARJUN: "Quiet.", "MRS RAO": "The landlady." });
    await notes.setCharacterNote(ownerId, orgId, projectId, { name: "ARJUN", notes: "   " });
    expect(await notes.listCharacterNotes(ownerId, orgId, projectId)).toEqual({ "MRS RAO": "The landlady." });
    expect(await notes.setCharacterNote(ownerId, orgId, projectId, { name: "NOBODY", notes: "" })).toEqual({ name: "NOBODY", notes: "" });
  });

  it("validates, refuses archived projects, needs script:edit to write, and stays inside its organization", async () => {
    expect((await err(notes.setCharacterNote(ownerId, orgId, projectId, { name: "", notes: "x" }))).code).toBe("validation");
    expect((await err(notes.setCharacterNote(ownerId, orgId, projectId, { name: "x".repeat(61), notes: "x" }))).code).toBe("validation");
    expect((await err(notes.setCharacterNote(ownerId, orgId, projectId, { name: "A", notes: "x".repeat(4001) }))).code).toBe("validation");
    for (const role of ROLES) {
      const u = await mkUser(`n-${role}`);
      await Membership.create({ organizationId: orgId, userId: u.id, role: role as Role });
      const w = notes.setCharacterNote(u.id, orgId, projectId, { name: `C-${role}`, notes: "hi" });
      if (roleHas(role, "script:edit")) await w;
      else expect((await err(w)).code, role).toBe("forbidden");
      const r = notes.listCharacterNotes(u.id, orgId, projectId);
      if (roleHas(role, "script:view")) await r;
      else expect((await err(r)).code, role).toBe("forbidden");
    }
    expect((await err(notes.listCharacterNotes(rivalId, rivalOrg, projectId))).code).toBe("not_found");
    expect((await err(notes.setCharacterNote(rivalId, rivalOrg, projectId, { name: "A", notes: "x" }))).code).toBe("not_found");
    await projects.archiveProject(ownerId, orgId, projectId);
    expect((await err(notes.setCharacterNote(ownerId, orgId, projectId, { name: "A", notes: "x" }))).code).toBe("conflict");
  });
});
