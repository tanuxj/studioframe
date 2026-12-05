import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import { AppError } from "@/server/errors";
import { ROLES, roleHas, type Role } from "@/server/permissions/defaults";
import * as orgs from "@/modules/organizations/service";
import * as projects from "@/modules/projects/service";
import * as scripts from "@/modules/scripts/service";
import * as fp from "@/modules/floorplans/service";
import { emptyPlan, type Element, type PlanDoc } from "@/modules/floorplans/model";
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
const cam: Element = { id: "c1", type: "camera", x: 300, y: 300, rot: 0, label: "A" };
const plan = (elements: Element[]): PlanDoc => ({ ...emptyPlan(), elements });

let ownerId: string, orgId: string, projectId: string, otherOwnerId: string, otherOrgId: string;
const mk = (title = "Kitchen") => fp.createFloorPlan(ownerId, orgId, projectId, { title });

beforeEach(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
  ownerId = (await mkUser("owner")).id;
  orgId = (await orgs.createOrganization(ownerId, { name: "Acme" })).id;
  projectId = (await projects.createProject(ownerId, orgId, { title: "Film", type: "short_film" })).id;
  otherOwnerId = (await mkUser("other")).id;
  otherOrgId = (await orgs.createOrganization(otherOwnerId, { name: "Rival" })).id;
});
afterAll(() => sequelize.close());

describe("plans", () => {
  it("creates, lists, renames and deletes", async () => {
    const f = await mk();
    expect(f).toMatchObject({ title: "Kitchen", version: 1, scene: null });
    expect((await fp.listFloorPlans(ownerId, orgId, projectId)).map((x) => [x.title, x.elementCount])).toEqual([["Kitchen", 0]]);
    await fp.updateFloorPlan(ownerId, orgId, projectId, f.id, { title: "Kitchen night" });
    expect((await fp.getFloorPlan(ownerId, orgId, projectId, f.id)).title).toBe("Kitchen night");
    expect((await err(fp.updateFloorPlan(ownerId, orgId, projectId, f.id, { title: " " }))).code).toBe("validation");
    await fp.deleteFloorPlan(ownerId, orgId, projectId, f.id);
    expect(await fp.listFloorPlans(ownerId, orgId, projectId)).toEqual([]);
  });
  it("saves versioned documents, refuses stale saves and invalid content", async () => {
    const f = await mk();
    expect((await fp.saveFloorPlan(ownerId, orgId, projectId, f.id, { baseVersion: 1, doc: plan([cam]) })).version).toBe(2);
    expect((await err(fp.saveFloorPlan(ownerId, orgId, projectId, f.id, { baseVersion: 1, doc: plan([]) }))).code).toBe("conflict");
    expect((await fp.saveFloorPlan(ownerId, orgId, projectId, f.id, { baseVersion: 2, doc: plan([cam]) })).version).toBe(2);
    expect((await err(fp.saveFloorPlan(ownerId, orgId, projectId, f.id, { baseVersion: 2, doc: { v: 1, elements: [{ id: "x", type: "bogus" }] } }))).code).toBe("validation");
    expect((await fp.getFloorPlan(ownerId, orgId, projectId, f.id)).doc.elements).toHaveLength(1);
  });
  it("links to a scene that exists and refuses one that does not", async () => {
    const script = await scripts.createScript(ownerId, orgId, projectId, { title: "Draft", kind: "screenplay" });
    await scripts.saveScript(ownerId, orgId, script.id, { baseVersion: script.version, content: parseFountain("INT. KITCHEN - NIGHT\n\nBob stirs the pot.") });
    const full = await scripts.getScript(ownerId, orgId, script.id);
    const blockId = (full.content as { blocks: { id: string; type: string }[] }).blocks.find((b) => b.type === "scene_heading")!.id;
    const f = await mk();
    expect((await fp.updateFloorPlan(ownerId, orgId, projectId, f.id, { scene: { scriptId: script.id, sceneBlockId: blockId } })).scene).toEqual({ scriptId: script.id, sceneBlockId: blockId });
    expect((await err(fp.updateFloorPlan(ownerId, orgId, projectId, f.id, { scene: { scriptId: script.id, sceneBlockId: "nope" } }))).code).toBe("validation");
    expect((await fp.updateFloorPlan(ownerId, orgId, projectId, f.id, { scene: null })).scene).toBeNull();
  });
  it("makes archived projects read-only", async () => {
    const f = await mk();
    await projects.archiveProject(ownerId, orgId, projectId);
    expect((await err(fp.saveFloorPlan(ownerId, orgId, projectId, f.id, { baseVersion: 1, doc: plan([cam]) }))).code).toBe("conflict");
    expect((await err(fp.createFloorPlan(ownerId, orgId, projectId, { title: "x" }))).code).toBe("conflict");
    expect((await fp.getFloorPlan(ownerId, orgId, projectId, f.id)).id).toBe(f.id);
  });
});

describe("tenancy", () => {
  it("hides plans from other organizations and from other projects", async () => {
    const f = await mk();
    expect((await err(fp.getFloorPlan(otherOwnerId, orgId, projectId, f.id))).code).toBe("not_found");
    const otherProject = (await projects.createProject(otherOwnerId, otherOrgId, { title: "X", type: "short_film" })).id;
    expect((await err(fp.getFloorPlan(otherOwnerId, otherOrgId, otherProject, f.id))).code).toBe("not_found");
    const second = (await projects.createProject(ownerId, orgId, { title: "Second", type: "short_film" })).id;
    expect((await err(fp.getFloorPlan(ownerId, orgId, second, f.id))).code).toBe("not_found");
    expect((await err(fp.saveFloorPlan(otherOwnerId, otherOrgId, otherProject, f.id, { baseVersion: 1, doc: emptyPlan() }))).code).toBe("not_found");
    expect((await err(fp.deleteFloorPlan(otherOwnerId, orgId, projectId, f.id))).code).toBe("not_found");
  });
});

describe("roles", () => {
  it.each(ROLES.filter((r) => r !== "owner"))("%s follows the permission table", async (role) => {
    const u = await mkUser(role);
    await addMember(orgId, u.id, role);
    const f = await mk();
    const view = roleHas(role, "floorplan:view");
    const edit = roleHas(role, "floorplan:edit");
    const code = async (p: Promise<unknown>) => ((await p.then(() => null, (e) => e)) as AppError | null)?.code ?? "ok";
    expect(await code(fp.listFloorPlans(u.id, orgId, projectId))).toBe(view ? "ok" : "forbidden");
    expect(await code(fp.getFloorPlan(u.id, orgId, projectId, f.id))).toBe(view ? "ok" : "forbidden");
    expect(await code(fp.createFloorPlan(u.id, orgId, projectId, { title: "Mine" }))).toBe(edit ? "ok" : "forbidden");
    expect(await code(fp.saveFloorPlan(u.id, orgId, projectId, f.id, { baseVersion: 1, doc: plan([cam]) }))).toBe(edit ? "ok" : "forbidden");
    expect(await code(fp.deleteFloorPlan(u.id, orgId, projectId, f.id))).toBe(edit ? "ok" : "forbidden");
  });
});
