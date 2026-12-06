import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import { AppError } from "@/server/errors";
import type { Role } from "@/server/permissions/defaults";
import * as orgs from "@/modules/organizations/service";
import * as projects from "@/modules/projects/service";
import * as loc from "@/modules/locations/service";
import * as tasks from "@/modules/tasks/service";
import * as budget from "@/modules/budget/service";
import * as post from "@/modules/post/service";
import * as reports from "@/modules/reports/service";
import * as scripts from "@/modules/scripts/service";
import * as sc from "@/modules/schedule/service";
import { parseFountain } from "@/modules/scripts/screenplay/fountain";

const sequelize = getSequelize();
const mkUser = (name: string) => User.create({ email: `${name}@example.com`, name, passwordHash: "x", emailVerifiedAt: new Date() });
const addMember = (organizationId: string, userId: string, role: Role) => Membership.create({ organizationId, userId, role });

let ownerId: string, orgId: string, projectId: string, producerId: string, crewId: string, viewerId: string, otherOwnerId: string, otherOrgId: string;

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
});
afterAll(async () => {
  await sequelize.close();
});

async function seed() {
  const cat = await budget.createCategory(producerId, orgId, projectId, { name: "Camera", plannedCents: 100_000 });
  await budget.createExpense(producerId, orgId, projectId, { categoryId: cat.id, description: "Lens", amountCents: 130_000, spentOn: "2026-01-01" });
  const a = await post.createItem(producerId, orgId, projectId, { kind: "editing", title: "Cut", dueDate: "2020-01-01" });
  const v = await post.addVersion(producerId, orgId, projectId, a.id, {});
  await post.addComment(producerId, orgId, projectId, a.id, v.id, { body: "Trim" });
  await post.createItem(producerId, orgId, projectId, { kind: "music", title: "Score" });
  await loc.createLocation(producerId, orgId, projectId, { name: "Mill", permitStatus: "needed", status: "booked" });
  await tasks.createProjectTask(producerId, orgId, projectId, { title: "Late", assigneeIds: [crewId], dueDate: "2020-01-01" });
  await tasks.createProjectTask(producerId, orgId, projectId, { title: "Later", assigneeIds: [crewId], dueDate: "2999-01-01" });
}

const FOUNTAIN = ["INT. KITCHEN - DAY", "", "Bob eats.", "", "EXT. STREET - NIGHT", "", "Amy runs.", "", "INT. CAR - DAY", "", "They drive.", ""].join(String.fromCharCode(10));

describe("project report", () => {
  it("adds up every part of the production for a producer", async () => {
    await seed();
    const r = await reports.projectReport(producerId, orgId, projectId);
    expect(r.projectTitle).toBe("Film");
    expect(r.budget).toEqual({ currency: "USD", plannedCents: 100_000, actualCents: 130_000, remainingCents: -30_000, overCategories: [{ name: "Camera", overByCents: 30_000 }] });
    expect(r.post).toMatchObject({ total: 2, overdue: 1, awaitingReview: 1, openNotes: 1, byStatus: { in_review: 1, todo: 1 } });
    expect(r.tasks).toEqual({ todo: 2, inProgress: 0, done: 0, overdue: 1 });
    expect(r.team).toEqual({ people: 0, locations: 1, locationsBooked: 1, locationsNeedingPermit: 1 });
    expect(r.schedule).toEqual({ shootDays: 0, scenesScheduled: 0, scenesTotal: 0, publishedCallSheets: 0, draftCallSheets: 0 });
    expect(r.shooting).toEqual({ scenesShot: 0, scenesPartial: 0, scenesSkipped: 0, scenesLogged: 0 });
  });

  it("counts the scenes in the scheduled screenplay so progress has a total", async () => {
    const script = await scripts.createScript(ownerId, orgId, projectId, { title: "Draft", kind: "screenplay" });
    await scripts.saveScript(ownerId, orgId, script.id, { baseVersion: script.version, content: parseFountain(FOUNTAIN) });
    await sc.createSchedule(ownerId, orgId, projectId, { title: "Main" });
    expect((await reports.projectReport(ownerId, orgId, projectId)).schedule).toMatchObject({ scenesTotal: 3, scenesScheduled: 0 });
  });

  it("leaves out the parts a person may not see, instead of showing them empty", async () => {
    await seed();
    const crew = await reports.projectReport(crewId, orgId, projectId);
    expect(crew.budget).toBeNull();
    expect(crew.tasks).not.toBeNull();
    expect(crew.post).not.toBeNull();
    const client = await reports.projectReport(viewerId, orgId, projectId);
    expect(client).toMatchObject({ budget: null, tasks: null, schedule: null, shooting: null, team: null });
    expect(client.post).not.toBeNull();
  });

  it("stays inside the organization", async () => {
    await seed();
    await expect(reports.projectReport(otherOwnerId, otherOrgId, projectId)).rejects.toMatchObject({ code: "not_found" });
    await expect(reports.projectReport(otherOwnerId, orgId, projectId)).rejects.toBeInstanceOf(AppError);
    await expect(reports.projectReport(producerId, orgId, "nope")).rejects.toMatchObject({ code: "not_found" });
  });

  it("exports a CSV with only the visible sections, and defuses formulas", async () => {
    await seed();
    const csv = reports.reportCsv(await reports.projectReport(producerId, orgId, projectId));
    expect(csv.split("\r\n")[0]).toBe("Section,Measure,Value");
    expect(csv).toContain("Budget,Planned (USD),1000.00");
    expect(csv).toContain("Budget,Remaining (USD),-300.00");
    expect(csv).toContain("Budget,Over budget: Camera,300.00");
    expect(csv).toContain("Post-production,Overdue,1");
    const crewCsv = reports.reportCsv(await reports.projectReport(crewId, orgId, projectId));
    expect(crewCsv).not.toContain("Budget");
  });
});
