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
import * as media from "@/modules/media/service";
import * as people from "@/modules/people/service";
import * as budget from "@/modules/budget/service";
import * as post from "@/modules/post/service";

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
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082", "hex");
async function upload(userId: string, organizationId: string, purpose: "document" | "media", name: string, type: string, body: Buffer) {
  const t = await media.createUploadIntent(userId, organizationId, { purpose, fileName: name, contentType: type, size: body.length });
  const res = await fetch(t.url, { method: "PUT", headers: t.headers, body: new Uint8Array(body) });
  expect(res.ok).toBe(true);
  return media.confirmUpload(userId, organizationId, t.intentId);
}

let ownerId: string, orgId: string, projectId: string, producerId: string, crewId: string, viewerId: string, agencyId: string, otherOwnerId: string, otherOrgId: string, otherProjectId: string;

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
  agencyId = (await mkUser("agency")).id;
  await addMember(orgId, producerId, "producer");
  await addMember(orgId, crewId, "crew_member");
  await addMember(orgId, viewerId, "client_viewer");
  await addMember(orgId, agencyId, "agency_producer");
  otherOwnerId = (await mkUser("rival")).id;
  otherOrgId = (await orgs.createOrganization(otherOwnerId, { name: "Rival" })).id;
  otherProjectId = (await projects.createProject(otherOwnerId, otherOrgId, { title: "Theirs", type: "short_film" })).id;
});
afterAll(async () => {
  await sequelize.close();
});

describe("permissions", () => {
  it("gives budget to producers, post review to clients, and no edit right without a view right", () => {
    expect(roleHas("producer", "budget:edit")).toBe(true);
    expect(roleHas("crew_member", "budget:view")).toBe(false);
    expect(roleHas("client_viewer", "budget:view")).toBe(false);
    expect(roleHas("client_viewer", "post:review")).toBe(true);
    expect(roleHas("client_viewer", "post:edit")).toBe(false);
    expect(roleHas("crew_member", "post:view")).toBe(true);
    expect(roleHas("crew_member", "post:edit")).toBe(false);
    for (const r of ROLES) {
      if (roleHas(r, "post:edit") || roleHas(r, "post:review")) expect(roleHas(r, "post:view")).toBe(true);
      if (roleHas(r, "budget:edit")) expect(roleHas(r, "budget:view")).toBe(true);
    }
  });
});

describe("budget", () => {
  it("builds categories and expenses and summarises planned against actual", async () => {
    const cam = await budget.createCategory(producerId, orgId, projectId, { name: "Camera", department: "Camera", plannedCents: 500_000 });
    const snd = await budget.createCategory(producerId, orgId, projectId, { name: "Sound", plannedCents: 100_000 });
    await budget.createExpense(producerId, orgId, projectId, { categoryId: cam.id, vendor: "Lens House", description: "Lens rental", amountCents: 120_050, spentOn: "2026-03-02" });
    await budget.createExpense(producerId, orgId, projectId, { categoryId: cam.id, vendor: "Lens House", description: "Filters", amountCents: 30_000, spentOn: "2026-03-03" });
    await budget.createExpense(producerId, orgId, projectId, { categoryId: snd.id, vendor: "Boom Co", description: "Mics", amountCents: 150_000, spentOn: "2026-03-04" });
    const b = await budget.getBudget(producerId, orgId, projectId);
    expect(b.canEdit).toBe(true);
    expect(b.currency).toBe("USD");
    expect(b.totals).toEqual({ plannedCents: 600_000, actualCents: 300_050, remainingCents: 299_950 });
    expect(b.categories.find((c) => c.name === "Camera")).toMatchObject({ actualCents: 150_050, remainingCents: 349_950, expenseCount: 2 });
    // Sound is over budget: remaining goes negative
    expect(b.categories.find((c) => c.name === "Sound")!.remainingCents).toBe(-50_000);
    expect(b.departments.map((d) => d.department)).toEqual(["Camera", "General"]);
    expect(b.vendors[0]).toMatchObject({ vendor: "Lens House", actualCents: 150_050, count: 2 });
    expect(b.expenses.map((e) => e.description)).toEqual(["Mics", "Filters", "Lens rental"]);
    expect((await budget.getBudget(producerId, orgId, projectId, { categoryId: snd.id })).expenses).toHaveLength(1);
  });

  it("validates amounts, dates, duplicates and categories", async () => {
    const c = await budget.createCategory(producerId, orgId, projectId, { name: "Props" });
    expect((await err(budget.createCategory(producerId, orgId, projectId, { name: "props" }))).fields).toHaveProperty("name");
    expect((await err(budget.createCategory(producerId, orgId, projectId, { name: "X", plannedCents: -1 }))).fields).toHaveProperty("plannedCents");
    expect((await err(budget.createExpense(producerId, orgId, projectId, { categoryId: c.id, description: "x", amountCents: 12.5, spentOn: "2026-01-01" }))).fields).toHaveProperty("amountCents");
    expect((await err(budget.createExpense(producerId, orgId, projectId, { categoryId: c.id, description: "x", amountCents: 100, spentOn: "2026-02-31" }))).fields).toHaveProperty("spentOn");
    expect((await err(budget.createExpense(producerId, orgId, projectId, { categoryId: c.id, description: " ", amountCents: 100, spentOn: "2026-01-01" }))).fields).toHaveProperty("description");
    expect((await err(budget.createExpense(producerId, orgId, projectId, { categoryId: "nope", description: "x", amountCents: 100, spentOn: "2026-01-01" }))).code).toBe("not_found");
    expect((await err(budget.setCurrency(producerId, orgId, projectId, { currency: "dollars" }))).fields).toHaveProperty("currency");
    await budget.setCurrency(producerId, orgId, projectId, { currency: "eur" });
    expect((await budget.getBudget(producerId, orgId, projectId)).currency).toBe("EUR");
  });

  it("only lets budget editors change it, and hides it from others", async () => {
    expect((await err(budget.createCategory(crewId, orgId, projectId, { name: "X" }))).code).toBe("forbidden");
    expect((await err(budget.getBudget(crewId, orgId, projectId))).code).toBe("forbidden");
    expect((await err(budget.getBudget(viewerId, orgId, projectId))).code).toBe("forbidden");
    // agency producers may see the budget but not change it
    expect((await budget.getBudget(agencyId, orgId, projectId)).canEdit).toBe(false);
    expect((await err(budget.createCategory(agencyId, orgId, projectId, { name: "X" }))).code).toBe("forbidden");
  });

  it("keeps the budget inside its organization", async () => {
    const c = await budget.createCategory(producerId, orgId, projectId, { name: "Camera" });
    const e = await budget.createExpense(producerId, orgId, projectId, { categoryId: c.id, description: "x", amountCents: 100, spentOn: "2026-01-01" });
    expect((await err(budget.getBudget(otherOwnerId, otherOrgId, projectId))).code).toBe("not_found");
    expect((await err(budget.updateCategory(otherOwnerId, otherOrgId, otherProjectId, c.id, { name: "Hacked" }))).code).toBe("not_found");
    expect((await err(budget.deleteExpense(otherOwnerId, otherOrgId, otherProjectId, e.id))).code).toBe("not_found");
    expect((await err(budget.createExpense(otherOwnerId, otherOrgId, otherProjectId, { categoryId: c.id, description: "x", amountCents: 1, spentOn: "2026-01-01" }))).code).toBe("not_found");
    // an expense cannot be moved into a category of another project
    const p2 = (await projects.createProject(ownerId, orgId, { title: "Second", type: "short_film" })).id;
    const c2 = await budget.createCategory(producerId, orgId, p2, { name: "Camera" });
    expect((await err(budget.updateExpense(producerId, orgId, projectId, e.id, { categoryId: c2.id }))).code).toBe("not_found");
  });

  it("refuses to delete a category with expenses, and edits and deletes expenses", async () => {
    const c = await budget.createCategory(producerId, orgId, projectId, { name: "Camera", plannedCents: 1000 });
    const e = await budget.createExpense(producerId, orgId, projectId, { categoryId: c.id, description: "Rental", amountCents: 400, spentOn: "2026-01-01" });
    expect((await err(budget.deleteCategory(producerId, orgId, projectId, c.id))).code).toBe("conflict");
    await budget.updateExpense(producerId, orgId, projectId, e.id, { amountCents: 450, vendor: "  ", notes: "late fee" });
    const x = (await budget.getBudget(producerId, orgId, projectId)).expenses[0];
    expect(x).toMatchObject({ amountCents: 450, vendor: null, notes: "late fee" });
    await budget.updateCategory(producerId, orgId, projectId, c.id, { plannedCents: 2000 });
    await budget.deleteExpense(producerId, orgId, projectId, e.id);
    await budget.deleteCategory(producerId, orgId, projectId, c.id);
    expect((await budget.getBudget(producerId, orgId, projectId)).categories).toHaveLength(0);
  });

  it("attaches a receipt the caller uploaded, serves it, and removes it with the expense", async () => {
    const c = await budget.createCategory(producerId, orgId, projectId, { name: "Camera" });
    const asset = await upload(producerId, orgId, "document", "receipt.pdf", "application/pdf", PDF);
    const e = await budget.createExpense(producerId, orgId, projectId, { categoryId: c.id, description: "Rental", amountCents: 400, spentOn: "2026-01-01", receiptAssetId: asset.id });
    const view = (await budget.getBudget(producerId, orgId, projectId)).expenses[0];
    expect(view.receipt).toMatchObject({ fileName: "receipt.pdf", contentType: "application/pdf" });
    const url = await budget.receiptUrl(producerId, orgId, projectId, e.id);
    expect((await fetch(url)).status).toBe(200);
    expect((await err(budget.receiptUrl(crewId, orgId, projectId, e.id))).code).toBe("forbidden");
    // used once, and only your own upload
    expect((await err(budget.createExpense(producerId, orgId, projectId, { categoryId: c.id, description: "Again", amountCents: 1, spentOn: "2026-01-01", receiptAssetId: asset.id }))).code).toBe("conflict");
    const theirs = await upload(ownerId, orgId, "document", "o.pdf", "application/pdf", PDF);
    expect((await err(budget.createExpense(producerId, orgId, projectId, { categoryId: c.id, description: "x", amountCents: 1, spentOn: "2026-01-01", receiptAssetId: theirs.id }))).fields).toHaveProperty("receiptAssetId");
    // swapping the receipt drops the old file
    const png = await upload(producerId, orgId, "media", "r.png", "image/png", PNG);
    await budget.updateExpense(producerId, orgId, projectId, e.id, { receiptAssetId: png.id });
    expect((await fetch(url)).status).not.toBe(200);
    await budget.deleteExpense(producerId, orgId, projectId, e.id);
    expect((await err(budget.receiptUrl(producerId, orgId, projectId, e.id))).code).toBe("not_found");
  });

  it("exports a CSV that cannot run formulas", async () => {
    const c = await budget.createCategory(producerId, orgId, projectId, { name: "Camera" });
    await budget.createExpense(producerId, orgId, projectId, { categoryId: c.id, vendor: "=HYPERLINK(\"x\")", description: "Lens, 50mm", amountCents: 1234, spentOn: "2026-01-05" });
    const csv = await budget.exportCsv(producerId, orgId, projectId);
    expect(csv.split("\r\n")[0]).toBe("Date,Category,Department,Vendor,Description,Amount,Currency,Notes");
    expect(csv).toContain('"Lens, 50mm",12.34,USD');
    expect(csv).toContain("'=HYPERLINK");
    expect((await err(budget.exportCsv(crewId, orgId, projectId))).code).toBe("forbidden");
  });

  it("is read-only once the project is archived", async () => {
    const c = await budget.createCategory(producerId, orgId, projectId, { name: "Camera" });
    await projects.archiveProject(ownerId, orgId, projectId);
    expect((await err(budget.createExpense(producerId, orgId, projectId, { categoryId: c.id, description: "x", amountCents: 1, spentOn: "2026-01-01" }))).code).toBe("conflict");
    expect((await budget.getBudget(producerId, orgId, projectId)).categories).toHaveLength(1);
  });
});

describe("post-production", () => {
  it("tracks items with assignee, due date and status", async () => {
    const { id: personId } = await people.createPerson(producerId, orgId, projectId, { kind: "crew", name: "Eli Ross", title: "Editor", department: "Production" });
    const { id } = await post.createItem(producerId, orgId, projectId, { kind: "editing", title: "Picture lock", assigneePersonId: personId, dueDate: "2020-01-01" });
    const list = await post.listItems(crewId, orgId, projectId);
    expect(list).toMatchObject({ canEdit: false, canReview: false });
    expect(list.items[0]).toMatchObject({ title: "Picture lock", status: "todo", assigneeName: "Eli Ross", overdue: true, latestVersion: null });
    await post.updateItem(producerId, orgId, projectId, id, { status: "in_progress", dueDate: "2999-01-01" });
    expect((await post.listItems(producerId, orgId, projectId)).items[0]).toMatchObject({ status: "in_progress", overdue: false });
    expect((await err(post.createItem(producerId, orgId, projectId, { kind: "editing", title: "x", assigneePersonId: "nope" }))).fields).toHaveProperty("assigneePersonId");
    expect((await err(post.createItem(producerId, orgId, projectId, { kind: "dance", title: "x" }))).fields).toHaveProperty("kind");
    expect((await err(post.createItem(crewId, orgId, projectId, { kind: "editing", title: "x" }))).code).toBe("forbidden");
    expect((await err(post.createItem(viewerId, orgId, projectId, { kind: "editing", title: "x" }))).code).toBe("forbidden");
    // someone in another organization sees nothing and changes nothing
    expect((await err(post.getItem(otherOwnerId, otherOrgId, projectId, id))).code).toBe("not_found");
    expect((await err(post.updateItem(otherOwnerId, otherOrgId, otherProjectId, id, { title: "x" }))).code).toBe("not_found");
    // a person from another project cannot be assigned
    const foreign = await people.createPerson(otherOwnerId, otherOrgId, otherProjectId, { kind: "crew", name: "Spy" });
    expect((await err(post.updateItem(producerId, orgId, projectId, id, { assigneePersonId: foreign.id }))).fields).toHaveProperty("assigneePersonId");
  });

  it("runs the review loop: version, comments with timecodes, changes, new version, approval, delivery", async () => {
    const { id } = await post.createItem(producerId, orgId, projectId, { kind: "editing", title: "Director cut", assigneePersonId: null });
    expect((await err(post.updateItem(producerId, orgId, projectId, id, { status: "in_review" }))).code).toBe("conflict");
    const asset = await upload(producerId, orgId, "media", "cut.png", "image/png", PNG);
    const v1 = await post.addVersion(producerId, orgId, projectId, id, { label: "Rough", assetId: asset.id, durationMs: 60_000 });
    expect(v1.version).toBe(1);
    expect((await post.getItem(producerId, orgId, projectId, id)).status).toBe("in_review");
    // the client reviews: timecode comment, past-the-end refused
    const c = await post.addComment(viewerId, orgId, projectId, id, v1.id, { body: "Cut earlier here", timecodeMs: 12_500 });
    expect(c).toMatchObject({ timecodeMs: 12_500, mine: true });
    expect((await err(post.addComment(viewerId, orgId, projectId, id, v1.id, { body: "x", timecodeMs: 90_000 }))).fields).toHaveProperty("timecodeMs");
    expect((await err(post.addComment(crewId, orgId, projectId, id, v1.id, { body: "x" }))).code).toBe("forbidden");
    await post.addComment(producerId, orgId, projectId, id, v1.id, { body: "General note" });
    let detail = await post.getItem(viewerId, orgId, projectId, id);
    expect(detail.versions[0].comments.map((x) => x.body)).toEqual(["Cut earlier here", "General note"]);
    expect(detail.openComments).toBe(2);
    // the editor may not approve their own work
    expect((await err(post.decide(crewId, orgId, projectId, id, v1.id, { decision: "approved" }))).code).toBe("forbidden");
    await post.decide(viewerId, orgId, projectId, id, v1.id, { decision: "changes_requested", note: "See comments" });
    detail = await post.getItem(producerId, orgId, projectId, id);
    expect(detail).toMatchObject({ status: "changes_requested", latestDecision: "changes_requested" });
    expect(detail.versions[0]).toMatchObject({ decision: "changes_requested", decidedByName: "viewer", decisionNote: "See comments" });
    expect(await Notification.count({ where: { userId: producerId, kind: "post_review" } })).toBe(1);
    // cannot hand-set a review outcome, or deliver before approval
    expect((await err(post.updateItem(producerId, orgId, projectId, id, { status: "approved" }))).fields).toHaveProperty("status");
    expect((await err(post.updateItem(producerId, orgId, projectId, id, { status: "delivered" }))).code).toBe("conflict");
    // resolve the note, upload v2; v1 can no longer be decided
    await post.setCommentResolved(producerId, orgId, projectId, id, c.id, true);
    const v2 = await post.addVersion(producerId, orgId, projectId, id, { label: "Fixed" });
    expect(v2.version).toBe(2);
    expect((await post.getItem(producerId, orgId, projectId, id)).status).toBe("in_review");
    expect((await err(post.decide(viewerId, orgId, projectId, id, v1.id, { decision: "approved" }))).code).toBe("conflict");
    await post.decide(viewerId, orgId, projectId, id, v2.id, { decision: "approved" });
    expect((await post.getItem(producerId, orgId, projectId, id)).status).toBe("approved");
    await post.updateItem(producerId, orgId, projectId, id, { status: "delivered" });
    expect((await post.getItem(producerId, orgId, projectId, id)).status).toBe("delivered");
  });

  it("asks for a reason when requesting changes with nothing to go on", async () => {
    const { id } = await post.createItem(producerId, orgId, projectId, { kind: "vfx", title: "Sky" });
    const v = await post.addVersion(producerId, orgId, projectId, id, {});
    expect((await err(post.decide(viewerId, orgId, projectId, id, v.id, { decision: "changes_requested" }))).fields).toHaveProperty("note");
    expect((await err(post.decide(viewerId, orgId, projectId, id, v.id, { decision: "maybe" }))).fields).toHaveProperty("decision");
  });

  it("serves a version file only to people who can view, and checks the upload", async () => {
    const { id } = await post.createItem(producerId, orgId, projectId, { kind: "editing", title: "Cut" });
    const asset = await upload(producerId, orgId, "media", "cut.png", "image/png", PNG);
    expect((await err(post.addVersion(ownerId, orgId, projectId, id, { assetId: asset.id }))).fields).toHaveProperty("assetId");
    const v = await post.addVersion(producerId, orgId, projectId, id, { assetId: asset.id });
    expect((await err(post.addVersion(producerId, orgId, projectId, id, { assetId: asset.id }))).code).toBe("conflict");
    const f = await post.versionFileUrl(crewId, orgId, projectId, id, v.id);
    expect(f.contentType).toBe("image/png");
    expect((await fetch(f.url)).status).toBe(200);
    expect((await err(post.versionFileUrl(otherOwnerId, otherOrgId, projectId, id, v.id))).code).toBe("not_found");
    expect((await err(post.versionFileUrl(producerId, orgId, projectId, id, "nope"))).code).toBe("not_found");
  });

  it("lets authors and editors manage comments, and deletes the item with its files", async () => {
    const { id } = await post.createItem(producerId, orgId, projectId, { kind: "subtitles", title: "English subs", spec: "SRT, UTF-8" });
    const asset = await upload(producerId, orgId, "media", "cut.png", "image/png", PNG);
    const v = await post.addVersion(producerId, orgId, projectId, id, { assetId: asset.id });
    const url = (await post.versionFileUrl(producerId, orgId, projectId, id, v.id)).url;
    const c = await post.addComment(viewerId, orgId, projectId, id, v.id, { body: "Typo" });
    expect((await err(post.deleteComment(crewId, orgId, projectId, id, c.id))).code).toBe("forbidden");
    await post.deleteComment(viewerId, orgId, projectId, id, c.id);
    const c2 = await post.addComment(viewerId, orgId, projectId, id, v.id, { body: "Again" });
    await post.deleteComment(producerId, orgId, projectId, id, c2.id);
    expect((await post.getItem(producerId, orgId, projectId, id)).spec).toBe("SRT, UTF-8");
    await post.deleteItem(producerId, orgId, projectId, id);
    expect((await err(post.getItem(producerId, orgId, projectId, id))).code).toBe("not_found");
    expect((await fetch(url)).status).not.toBe(200);
  });

  it("is read-only once the project is archived", async () => {
    const { id } = await post.createItem(producerId, orgId, projectId, { kind: "music", title: "Score" });
    await projects.archiveProject(ownerId, orgId, projectId);
    expect((await err(post.updateItem(producerId, orgId, projectId, id, { title: "x" }))).code).toBe("conflict");
    expect((await err(post.addVersion(producerId, orgId, projectId, id, {}))).code).toBe("conflict");
    expect((await post.listItems(producerId, orgId, projectId)).items).toHaveLength(1);
  });
});
