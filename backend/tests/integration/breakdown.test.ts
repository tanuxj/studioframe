import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import { BreakdownElement, BreakdownItem } from "@/server/database/models/breakdown";
import { AppError } from "@/server/errors";
import { PERMISSIONS, ROLES, roleHas, type Role } from "@/server/permissions/defaults";
import * as orgs from "@/modules/organizations/service";
import * as projects from "@/modules/projects/service";
import * as scripts from "@/modules/scripts/service";
import * as bd from "@/modules/breakdown/service";
import { parseFountain } from "@/modules/scripts/screenplay/fountain";
import type { ScreenplayDoc } from "@/modules/scripts/screenplay/model";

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

const SCRIPT = `INT. KITCHEN - NIGHT

BOB opens the FRIDGE.

BOB
Hi.

EXT. YARD - DAY

A dog barks.
`;

let ownerId: string, orgId: string, projectId: string, scriptId: string, doc: ScreenplayDoc, otherOwnerId: string, otherOrgId: string;
const sceneIds = () => doc.blocks.filter((b) => b.type === "scene_heading").map((b) => b.id);

beforeEach(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
  ownerId = (await mkUser("owner")).id;
  orgId = (await orgs.createOrganization(ownerId, { name: "Acme" })).id;
  projectId = (await projects.createProject(ownerId, orgId, { title: "Film", type: "short_film" })).id;
  scriptId = (await scripts.createScript(ownerId, orgId, projectId, { kind: "screenplay", title: "Draft" })).id;
  doc = parseFountain(SCRIPT);
  await scripts.saveScript(ownerId, orgId, scriptId, { baseVersion: 1, content: doc });
  otherOwnerId = (await mkUser("other")).id;
  otherOrgId = (await orgs.createOrganization(otherOwnerId, { name: "Rival" })).id;
});
afterAll(() => sequelize.close());

describe("reading a breakdown", () => {
  it("lists the screenplay's scenes with zero items and a not-started status", async () => {
    const v = await bd.getBreakdown(ownerId, orgId, projectId, scriptId);
    expect(v.scenes.map((s) => [s.heading, s.status, s.itemCount])).toEqual([["INT. KITCHEN - NIGHT", "not_started", 0], ["EXT. YARD - DAY", "not_started", 0]]);
    expect(v.elements).toEqual([]);
    expect(v.impact).toEqual({ orphaned: [], changed: [] });
  });
  it("suggests items and stops suggesting what was accepted", async () => {
    const first = await bd.listSuggestions(ownerId, orgId, projectId, scriptId);
    expect(first.map((s) => `${s.category}:${s.name}`)).toEqual(expect.arrayContaining(["location:Kitchen", "cast:Bob", "props:Fridge", "location:Yard", "animal:Dog"]));
    const pick = first.filter((s) => s.category === "cast" || s.category === "location").map((s) => ({ sceneBlockId: s.sceneBlockId, category: s.category, name: s.name }));
    const r = await bd.acceptSuggestions(ownerId, orgId, projectId, scriptId, { items: pick });
    expect(r).toEqual({ added: pick.length, elementsCreated: pick.length });
    const again = await bd.acceptSuggestions(ownerId, orgId, projectId, scriptId, { items: pick });
    expect(again).toEqual({ added: 0, elementsCreated: 0 });
    const left = await bd.listSuggestions(ownerId, orgId, projectId, scriptId);
    expect(left.some((s) => s.category === "cast" || s.category === "location")).toBe(false);
    expect(left.some((s) => s.name === "Fridge")).toBe(true);
  });
});

describe("elements and scene items", () => {
  it("creates an element with the category's department, refuses duplicates, edits and deletes (taking its scene items along)", async () => {
    const e = await bd.createElement(ownerId, orgId, projectId, { category: "props", name: "Red umbrella" });
    expect(e).toMatchObject({ department: "Props", status: "needed", sceneCount: 0 });
    expect((await err(bd.createElement(ownerId, orgId, projectId, { category: "props", name: "  red  UMBRELLA " }))).code).toBe("conflict");
    // the same name in another category is a different element
    await bd.createElement(ownerId, orgId, projectId, { category: "costume", name: "Red umbrella" });
    const up = await bd.updateElement(ownerId, orgId, projectId, e.id, { status: "sourced", notes: "Rent from Props House", department: "Art" });
    expect(up).toMatchObject({ status: "sourced", department: "Art", notes: "Rent from Props House" });
    await bd.addItem(ownerId, orgId, projectId, scriptId, { sceneBlockId: sceneIds()[0], elementId: e.id, quantity: 2 });
    expect((await bd.getBreakdown(ownerId, orgId, projectId, scriptId)).scenes[0].itemCount).toBe(1);
    await bd.deleteElement(ownerId, orgId, projectId, e.id);
    expect(await BreakdownItem.count()).toBe(0);
  });
  it("validates input: bad category, department, name, quantity, unknown scene or element, duplicate placement", async () => {
    expect((await err(bd.createElement(ownerId, orgId, projectId, { category: "nope", name: "x" }))).code).toBe("validation");
    expect((await err(bd.createElement(ownerId, orgId, projectId, { category: "props", name: "  " }))).code).toBe("validation");
    expect((await err(bd.createElement(ownerId, orgId, projectId, { category: "props", name: "x", department: "Kitchen" }))).code).toBe("validation");
    const e = await bd.createElement(ownerId, orgId, projectId, { category: "props", name: "Lamp" });
    expect((await err(bd.addItem(ownerId, orgId, projectId, scriptId, { sceneBlockId: sceneIds()[0], elementId: e.id, quantity: 0 }))).code).toBe("validation");
    expect((await err(bd.addItem(ownerId, orgId, projectId, scriptId, { sceneBlockId: "ghost", elementId: e.id }))).code).toBe("validation");
    expect((await err(bd.addItem(ownerId, orgId, projectId, scriptId, { sceneBlockId: sceneIds()[0], elementId: "not-a-uuid" }))).code).toBe("not_found");
    const item = await bd.addItem(ownerId, orgId, projectId, scriptId, { sceneBlockId: sceneIds()[0], elementId: e.id });
    expect((await err(bd.addItem(ownerId, orgId, projectId, scriptId, { sceneBlockId: sceneIds()[0], elementId: e.id }))).code).toBe("conflict");
    expect(await bd.updateItem(ownerId, orgId, projectId, item.id, { quantity: 3, notes: "two spares" })).toMatchObject({ quantity: 3, notes: "two spares" });
    await bd.removeItem(ownerId, orgId, projectId, item.id);
    expect(await BreakdownItem.count()).toBe(0);
  });
  it("stores scene status and notes", async () => {
    expect(await bd.setSceneState(ownerId, orgId, projectId, scriptId, sceneIds()[1], { status: "done", notes: "Needs rain cover" })).toEqual({ status: "done", notes: "Needs rain cover" });
    const v = await bd.getBreakdown(ownerId, orgId, projectId, scriptId);
    expect(v.scenes[1]).toMatchObject({ status: "done", notes: "Needs rain cover" });
    expect((await err(bd.setSceneState(ownerId, orgId, projectId, scriptId, "ghost", { status: "done" }))).code).toBe("validation");
    expect((await err(bd.setSceneState(ownerId, orgId, projectId, scriptId, sceneIds()[0], { status: "finished" }))).code).toBe("validation");
  });
});

describe("script revision impact", () => {
  async function seeded() {
    const e = await bd.createElement(ownerId, orgId, projectId, { category: "props", name: "Fridge" });
    await bd.addItem(ownerId, orgId, projectId, scriptId, { sceneBlockId: sceneIds()[1], elementId: e.id });
    return e;
  }
  const save = async (next: ScreenplayDoc) => {
    const cur = await scripts.getScript(ownerId, orgId, scriptId);
    await scripts.saveScript(ownerId, orgId, scriptId, { baseVersion: cur.version, content: next });
    doc = next;
  };

  it("keeps items attached when the script is edited elsewhere, and flags an edited heading without changing anything", async () => {
    await seeded();
    const yard = sceneIds()[1];
    await save({ ...doc, blocks: doc.blocks.map((b) => (b.id === yard ? { ...b, text: "EXT. GARDEN - DAY" } : b)) });
    const v = await bd.getBreakdown(ownerId, orgId, projectId, scriptId);
    expect(v.scenes[1].itemCount).toBe(1);
    expect(v.impact.changed).toEqual([{ sceneBlockId: yard, was: "EXT. YARD - DAY", now: "EXT. GARDEN - DAY", itemCount: 1 }]);
    await bd.resolveImpact(ownerId, orgId, projectId, scriptId, { action: "confirm", sceneBlockId: yard });
    expect((await bd.getBreakdown(ownerId, orgId, projectId, scriptId)).impact).toEqual({ orphaned: [], changed: [] });
  });
  it("flags a deleted scene as orphaned, and lets the user move or discard its items", async () => {
    await seeded();
    const [kitchen, yard] = sceneIds();
    const yardIdx = doc.blocks.findIndex((b) => b.id === yard);
    await save({ ...doc, blocks: doc.blocks.slice(0, yardIdx) });
    let v = await bd.getBreakdown(ownerId, orgId, projectId, scriptId);
    expect(v.impact.orphaned).toEqual([{ sceneBlockId: yard, sceneHeading: "EXT. YARD - DAY", itemCount: 1 }]);
    expect(v.scenes).toHaveLength(1);
    expect((await err(bd.resolveImpact(ownerId, orgId, projectId, scriptId, { action: "move", sceneBlockId: yard, toSceneBlockId: "ghost" }))).code).toBe("validation");
    // a scene that still exists cannot be discarded or moved away from, even if it has items
    expect(await bd.resolveImpact(ownerId, orgId, projectId, scriptId, { action: "discard", sceneBlockId: kitchen })).toEqual({ affected: 0 });
    expect(await bd.resolveImpact(ownerId, orgId, projectId, scriptId, { action: "move", sceneBlockId: yard, toSceneBlockId: kitchen })).toEqual({ affected: 1 });
    v = await bd.getBreakdown(ownerId, orgId, projectId, scriptId);
    expect(v.impact.orphaned).toEqual([]);
    expect(v.scenes[0].itemCount).toBe(1);
  });
  it("discarding removes the orphaned items but keeps the element", async () => {
    await seeded();
    const yard = sceneIds()[1];
    await save({ ...doc, blocks: doc.blocks.slice(0, doc.blocks.findIndex((b) => b.id === yard)) });
    await bd.resolveImpact(ownerId, orgId, projectId, scriptId, { action: "discard", sceneBlockId: yard });
    expect(await BreakdownItem.count()).toBe(0);
    expect(await BreakdownElement.count()).toBe(1);
  });
  it("refuses to attach items to a scene that was deleted", async () => {
    const e = await bd.createElement(ownerId, orgId, projectId, { category: "props", name: "Lamp" });
    const yard = sceneIds()[1];
    await save({ ...doc, blocks: doc.blocks.slice(0, doc.blocks.findIndex((b) => b.id === yard)) });
    expect((await err(bd.addItem(ownerId, orgId, projectId, scriptId, { sceneBlockId: yard, elementId: e.id }))).code).toBe("validation");
  });
});

describe("archived projects and locked scripts", () => {
  it("archived projects are read-only for the breakdown; locked scripts are not", async () => {
    const e = await bd.createElement(ownerId, orgId, projectId, { category: "props", name: "Lamp" });
    await scripts.setScriptLocked(ownerId, orgId, scriptId, true);
    await bd.addItem(ownerId, orgId, projectId, scriptId, { sceneBlockId: sceneIds()[0], elementId: e.id });
    await projects.archiveProject(ownerId, orgId, projectId);
    expect((await err(bd.createElement(ownerId, orgId, projectId, { category: "props", name: "Chair" }))).code).toBe("conflict");
    expect((await err(bd.acceptSuggestions(ownerId, orgId, projectId, scriptId, { items: [{ sceneBlockId: sceneIds()[0], category: "props", name: "Chair" }] }))).code).toBe("conflict");
    expect((await bd.getBreakdown(ownerId, orgId, projectId, scriptId)).elements).toHaveLength(1);
  });
});

describe("tenancy", () => {
  it("another organization cannot see or touch this breakdown, whatever ids it guesses", async () => {
    const e = await bd.createElement(ownerId, orgId, projectId, { category: "props", name: "Lamp" });
    const item = await bd.addItem(ownerId, orgId, projectId, scriptId, { sceneBlockId: sceneIds()[0], elementId: e.id });
    const calls: (() => Promise<unknown>)[] = [
      () => bd.getBreakdown(otherOwnerId, orgId, projectId, scriptId),
      () => bd.listSuggestions(otherOwnerId, orgId, projectId, scriptId),
      () => bd.createElement(otherOwnerId, orgId, projectId, { category: "props", name: "x" }),
      () => bd.updateElement(otherOwnerId, orgId, projectId, e.id, { status: "confirmed" }),
      () => bd.deleteElement(otherOwnerId, orgId, projectId, e.id),
      () => bd.addItem(otherOwnerId, orgId, projectId, scriptId, { sceneBlockId: sceneIds()[0], elementId: e.id }),
      () => bd.removeItem(otherOwnerId, orgId, projectId, item.id),
    ];
    for (const c of calls) expect((await err(c())).code).toBe("not_found");
    // acting in their own org with our ids
    for (const c of [
      () => bd.getBreakdown(otherOwnerId, otherOrgId, projectId, scriptId),
      () => bd.updateElement(otherOwnerId, otherOrgId, projectId, e.id, { status: "confirmed" }),
      () => bd.removeItem(otherOwnerId, otherOrgId, projectId, item.id),
      () => bd.setSceneState(otherOwnerId, otherOrgId, projectId, scriptId, sceneIds()[0], { status: "done" }),
    ])
      expect((await err(c())).code).toBe("not_found");
    expect(await BreakdownItem.count()).toBe(1);
    expect((await BreakdownElement.findByPk(e.id))?.status).toBe("needed");
  });
  it("an element from one project cannot be attached in another project's script", async () => {
    const p2 = (await projects.createProject(ownerId, orgId, { title: "Other", type: "short_film" })).id;
    const s2 = (await scripts.createScript(ownerId, orgId, p2, { kind: "screenplay", title: "Draft 2" })).id;
    const e = await bd.createElement(ownerId, orgId, p2, { category: "props", name: "Lamp" });
    expect((await err(bd.addItem(ownerId, orgId, projectId, scriptId, { sceneBlockId: sceneIds()[0], elementId: e.id }))).code).toBe("not_found");
    expect((await err(bd.getBreakdown(ownerId, orgId, projectId, s2))).code).toBe("not_found");
  });
});

describe("catalogue: merge and bulk edit", () => {
  const mk = (name: string, category = "props") => bd.createElement(ownerId, orgId, projectId, { category, name });
  const place = (elementId: string, i: number, quantity?: number) => bd.addItem(ownerId, orgId, projectId, scriptId, { sceneBlockId: sceneIds()[i], elementId, quantity });

  it("merges a duplicate into another: items move, shared scenes add their quantities, the duplicate disappears", async () => {
    const a = await mk("Umbrella");
    const b = await mk("Red umbrella");
    await place(a.id, 0, 2);
    await place(a.id, 1);
    await place(b.id, 0, 3);
    const r = await bd.mergeElements(ownerId, orgId, projectId, { fromId: a.id, intoId: b.id });
    expect(r.moved).toBe(2);
    expect(await BreakdownElement.findByPk(a.id)).toBeNull();
    const items = await BreakdownItem.findAll({ where: { elementId: b.id }, order: [["sceneBlockId", "ASC"]] });
    expect(items).toHaveLength(2);
    expect(items.find((i) => i.sceneBlockId === sceneIds()[0])!.quantity).toBe(5);
    expect(r.merged.sceneCount).toBe(2);
  });
  it("only merges real, distinct elements of the same category", async () => {
    const a = await mk("Lamp");
    const c = await mk("Lamp", "set_dressing");
    expect((await err(bd.mergeElements(ownerId, orgId, projectId, { fromId: a.id, intoId: a.id }))).code).toBe("validation");
    expect((await err(bd.mergeElements(ownerId, orgId, projectId, { fromId: a.id, intoId: c.id }))).code).toBe("validation");
    expect((await err(bd.mergeElements(ownerId, orgId, projectId, { fromId: a.id, intoId: "nope" }))).code).toBe("not_found");
    expect(await BreakdownElement.findByPk(a.id)).not.toBeNull();
  });
  it("bulk-sets department and status, all or nothing", async () => {
    const a = await mk("Chair");
    const b = await mk("Table");
    expect(await bd.bulkUpdateElements(ownerId, orgId, projectId, { ids: [a.id, b.id], department: "Art", status: "sourced" })).toEqual({ updated: 2 });
    for (const id of [a.id, b.id]) expect(await BreakdownElement.findByPk(id)).toMatchObject({ department: "Art", status: "sourced" });
    const p2 = (await projects.createProject(ownerId, orgId, { title: "Other", type: "short_film" })).id;
    const foreign = await bd.createElement(ownerId, orgId, p2, { category: "props", name: "Vase" });
    expect((await err(bd.bulkUpdateElements(ownerId, orgId, projectId, { ids: [a.id, foreign.id], status: "confirmed" }))).code).toBe("not_found");
    expect((await BreakdownElement.findByPk(a.id))!.status).toBe("sourced");
    expect((await err(bd.bulkUpdateElements(ownerId, orgId, projectId, { ids: [a.id] }))).code).toBe("validation");
    expect((await err(bd.bulkUpdateElements(ownerId, orgId, projectId, { ids: [a.id], department: "Nope" }))).code).toBe("validation");
  });
  it("is refused for other organizations, view-only roles and archived projects", async () => {
    const a = await mk("Rug");
    const b = await mk("Mat");
    expect((await err(bd.mergeElements(otherOwnerId, otherOrgId, projectId, { fromId: a.id, intoId: b.id }))).code).toBe("not_found");
    expect((await err(bd.bulkUpdateElements(otherOwnerId, otherOrgId, projectId, { ids: [a.id], status: "sourced" }))).code).toBe("not_found");
    const v = await mkUser("viewer");
    await addMember(orgId, v.id, "client_viewer");
    expect((await err(bd.mergeElements(v.id, orgId, projectId, { fromId: a.id, intoId: b.id }))).code).toBe("forbidden");
    expect((await err(bd.bulkUpdateElements(v.id, orgId, projectId, { ids: [a.id], status: "sourced" }))).code).toBe("forbidden");
    await projects.archiveProject(ownerId, orgId, projectId);
    expect((await err(bd.mergeElements(ownerId, orgId, projectId, { fromId: a.id, intoId: b.id }))).code).toBe("conflict");
    expect((await err(bd.bulkUpdateElements(ownerId, orgId, projectId, { ids: [a.id], status: "sourced" }))).code).toBe("conflict");
  });
});

describe("permissions", () => {
  it("only the right roles can edit; client viewers cannot even view; everyone else views", async () => {
    expect(PERMISSIONS).toContain("breakdown:edit");
    const editors: Role[] = ["owner", "administrator", "producer", "production_manager", "director", "assistant_director", "department_head", "agency_producer"];
    for (const role of ROLES) {
      const u = await mkUser(`u-${role}`);
      await addMember(orgId, u.id, role);
      const canEdit = editors.includes(role);
      expect(roleHas(role, "breakdown:edit"), `${role} edit`).toBe(canEdit);
      expect(roleHas(role, "breakdown:view"), `${role} view`).toBe(role !== "client_viewer");
      const view = bd.getBreakdown(u.id, orgId, projectId, scriptId);
      if (role === "client_viewer") expect((await err(view)).code).toBe("forbidden");
      else await view;
      const create = bd.createElement(u.id, orgId, projectId, { category: "props", name: `by ${role}` });
      if (canEdit) await create;
      else expect((await err(create)).code).toBe("forbidden");
    }
  });
});
