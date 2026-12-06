import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import { AppError } from "@/server/errors";
import * as orgs from "@/modules/organizations/service";
import * as projects from "@/modules/projects/service";
import * as scripts from "@/modules/scripts/service";
import * as sc from "@/modules/schedule/service";
import * as tasks from "@/modules/tasks/service";
import * as cal from "@/modules/calendar/service";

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

let ownerId: string, orgId: string, projectId: string, crewId: string, rivalId: string, rivalOrg: string;
beforeEach(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
  ownerId = (await mkUser("owner")).id;
  orgId = (await orgs.createOrganization(ownerId, { name: "Acme" })).id;
  projectId = (await projects.createProject(ownerId, orgId, { title: "Film", type: "short_film", startDate: "2026-05-02", endDate: "2026-06-30" })).id;
  crewId = (await mkUser("crew")).id;
  await Membership.create({ organizationId: orgId, userId: crewId, role: "crew_member" });
  rivalId = (await mkUser("rival")).id;
  rivalOrg = (await orgs.createOrganization(rivalId, { name: "Rival" })).id;
  const rp = (await projects.createProject(rivalId, rivalOrg, { title: "Theirs", type: "short_film" })).id;
  await scripts.createScript(rivalId, rivalOrg, rp, { title: "Draft", kind: "screenplay" });
  const rs = await sc.createSchedule(rivalId, rivalOrg, rp, { title: "Theirs" });
  await sc.createDay(rivalId, rivalOrg, rp, rs.id, { kind: "shoot", date: "2026-05-10" });
});
afterAll(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
});

describe("global calendar", () => {
  it("gathers shoot days, other days, task due dates and project dates, and nothing from another organization", async () => {
    await scripts.createScript(ownerId, orgId, projectId, { title: "Draft", kind: "screenplay" });
    const s = await sc.createSchedule(ownerId, orgId, projectId, { title: "Main" });
    await sc.createDay(ownerId, orgId, projectId, s.id, { kind: "shoot", date: "2026-05-10", callTime: "07:00" });
    await sc.createDay(ownerId, orgId, projectId, s.id, { kind: "meeting", date: "2026-05-12", title: "Kickoff" });
    await sc.createDay(ownerId, orgId, projectId, s.id, { kind: "shoot", date: "2026-07-20" });
    await tasks.createProjectTask(ownerId, orgId, projectId, { title: "Book the van", assigneeIds: [crewId], dueDate: "2026-05-11", priority: "high" });
    const r = await cal.listCalendar(crewId, orgId, { from: "2026-05-01", to: "2026-05-31" });
    const kinds = r.events.map((e) => `${e.date} ${e.type}`);
    expect(kinds).toEqual(["2026-05-02 project_start", "2026-05-10 shoot", "2026-05-11 task", "2026-05-12 day"]);
    const task = r.events.find((e) => e.type === "task")!;
    expect(task).toMatchObject({ mine: true, done: false, detail: "high priority", href: `/projects/${projectId}/tasks` });
    expect(r.events.find((e) => e.type === "shoot")!.detail).toContain("call 07:00");
    expect(r.events.some((e) => e.projectTitle === "Theirs")).toBe(false);
    expect((await cal.listCalendar(ownerId, orgId, { from: "2026-06-01", to: "2026-06-30" })).events.map((e) => e.type)).toEqual(["project_end"]);
  });

  it("leaves out archived projects", async () => {
    await projects.archiveProject(ownerId, orgId, projectId);
    expect((await cal.listCalendar(ownerId, orgId, { from: "2026-05-01", to: "2026-05-31" })).events).toEqual([]);
  });

  it("validates the range", async () => {
    expect((await err(cal.listCalendar(ownerId, orgId, { from: "nope", to: "2026-05-31" }))).code).toBe("validation");
    expect((await err(cal.listCalendar(ownerId, orgId, { from: "2026-05-31", to: "2026-05-01" }))).code).toBe("validation");
    expect((await err(cal.listCalendar(ownerId, orgId, { from: "2026-01-01", to: "2026-12-31" }))).code).toBe("validation");
  });
});
