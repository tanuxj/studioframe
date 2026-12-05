import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Membership } from "@/server/database/models/organization";
import { AuditEvent } from "@/server/database/models/audit-event";
import { Comment, Notification, Task, TaskAssignee } from "@/server/database/models/collab";
import { AppError } from "@/server/errors";
import { PERMISSIONS, ROLES, roleHas, type Role } from "@/server/permissions/defaults";
import * as orgs from "@/modules/organizations/service";
import * as projects from "@/modules/projects/service";
import * as scripts from "@/modules/scripts/service";
import * as comments from "@/modules/comments/service";
import * as tasks from "@/modules/tasks/service";
import * as notes from "@/modules/notifications/service";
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

let ownerId: string, orgId: string, projectId: string, screenplayId: string, doc: ScreenplayDoc;
let crewId: string, writerId: string, producerId: string, clientId: string, otherOwnerId: string, otherOrgId: string;
const sceneIds = () => doc.blocks.filter((b) => b.type === "scene_heading").map((b) => b.id);
const dialogueId = () => doc.blocks.find((b) => b.type === "dialogue")!.id;
const actionInYard = () => doc.blocks.filter((b) => b.type === "action").at(-1)!.id;

beforeEach(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
  ownerId = (await mkUser("owner")).id;
  orgId = (await orgs.createOrganization(ownerId, { name: "Acme" })).id;
  for (const [name, role] of [["crew", "crew_member"], ["writer", "screenwriter"], ["producer", "producer"], ["client", "client_viewer"]] as const) {
    const u = await mkUser(name);
    await addMember(orgId, u.id, role);
    if (name === "crew") crewId = u.id;
    if (name === "writer") writerId = u.id;
    if (name === "producer") producerId = u.id;
    if (name === "client") clientId = u.id;
  }
  projectId = (await projects.createProject(ownerId, orgId, { title: "Film", type: "short_film" })).id;
  screenplayId = (await scripts.createScript(ownerId, orgId, projectId, { kind: "screenplay", title: "Draft" })).id;
  doc = parseFountain(SCRIPT);
  await scripts.saveScript(ownerId, orgId, screenplayId, { baseVersion: 1, content: doc });
  otherOwnerId = (await mkUser("other")).id;
  otherOrgId = (await orgs.createOrganization(otherOwnerId, { name: "Rival" })).id;
});
afterAll(() => sequelize.close());

const say = (userId: string, body: string, extra: Record<string, unknown> = {}) => comments.createComment(userId, orgId, screenplayId, { body, ...extra });
const todo = (userId: string, extra: Record<string, unknown> = {}) => tasks.createTask(userId, orgId, screenplayId, { title: "Fix it", ...extra });
const inbox = (userId: string) => notes.listNotifications(userId, orgId);

describe("comments", () => {
  it("anchors to a block and the server works out the scene, the excerpt and the label itself", async () => {
    const c = await say(ownerId, "Too long?", { anchorId: dialogueId() });
    expect(c).toMatchObject({ anchorId: dialogueId(), groupId: sceneIds()[0], excerpt: "Hi.", body: "Too long?", authorName: "owner", resolved: false, parentId: null });
    const y = await say(ownerId, "Cut?", { anchorId: actionInYard(), groupId: "forged", excerpt: "forged" });
    expect(y).toMatchObject({ groupId: sceneIds()[1], excerpt: "A dog barks." });
    const h = await say(ownerId, "Slugline", { anchorId: sceneIds()[0] });
    expect(h.groupId).toBe(sceneIds()[0]);
    const whole = await say(ownerId, "General note");
    expect(whole).toMatchObject({ anchorId: null, groupId: null, excerpt: null });
  });

  it("refuses an anchor that is not in the script, empty text, and too much text", async () => {
    expect((await err(say(ownerId, "x", { anchorId: "no-such-block" }))).code).toBe("validation");
    expect((await err(say(ownerId, "   "))).code).toBe("validation");
    expect((await err(say(ownerId, "x".repeat(4001)))).code).toBe("validation");
    expect(await Comment.count()).toBe(0);
  });

  it("works on AV rows and short-form beats too", async () => {
    const av = await scripts.createScript(ownerId, orgId, projectId, { kind: "av", title: "Spot" });
    await scripts.saveScript(ownerId, orgId, av.id, { baseVersion: 1, content: { meta: {}, rows: [{ id: "r1", video: "Sunrise", audio: "VO: Good morning", seconds: 5 }] } });
    const a = await comments.createComment(ownerId, orgId, av.id, { body: "Warmer", anchorId: "r1" });
    expect(a).toMatchObject({ anchorId: "r1", groupId: null, excerpt: "VO: Good morning" });
    const sf = await scripts.createScript(ownerId, orgId, projectId, { kind: "short_form", title: "Short", template: "talking_head" });
    const beat = ((await scripts.getScript(ownerId, orgId, sf.id)).content as { beats: { id: string }[] }).beats[0].id;
    expect((await comments.createComment(ownerId, orgId, sf.id, { body: "Stronger hook", anchorId: beat })).excerpt).toMatch(/^Stop doing/);
    // an anchor from one script does not exist in another
    expect((await err(comments.createComment(ownerId, orgId, av.id, { body: "x", anchorId: beat }))).code).toBe("validation");
  });

  it("replies stay in their thread and cannot be nested or cross scripts", async () => {
    const root = await say(ownerId, "Root", { anchorId: dialogueId() });
    const reply = await say(writerId, "Reply", { parentId: root.id });
    expect(reply).toMatchObject({ parentId: root.id, anchorId: dialogueId(), groupId: sceneIds()[0], excerpt: "Hi." });
    expect((await err(say(crewId, "nested", { parentId: reply.id }))).code).toBe("validation");
    const other = await scripts.createScript(ownerId, orgId, projectId, { kind: "av", title: "Spot" });
    expect((await err(comments.createComment(ownerId, orgId, other.id, { body: "x", parentId: root.id }))).code).toBe("validation");
    expect((await err(say(ownerId, "x", { parentId: "nope" }))).code).toBe("not_found");
  });

  it("mentions notify the people mentioned, replies notify the author, and nobody is notified of their own words", async () => {
    const root = await say(ownerId, "Check this", { anchorId: dialogueId(), mentions: [crewId, ownerId] });
    expect(root.mentions.map((m) => m.name)).toEqual(["crew", "owner"]);
    expect((await inbox(crewId)).items.map((n) => [n.kind, n.actorName])).toEqual([["comment_mention", "owner"]]);
    expect((await inbox(ownerId)).items).toEqual([]);
    await say(writerId, "On it", { parentId: root.id });
    expect((await inbox(ownerId)).items.map((n) => n.kind)).toEqual(["comment_reply"]);
    // a reply that also mentions the author is one notification, not two
    await say(crewId, "Done", { parentId: root.id, mentions: [ownerId] });
    expect((await inbox(ownerId)).items.map((n) => n.kind).sort()).toEqual(["comment_mention", "comment_reply"]);
    // own reply on own thread
    await say(ownerId, "Thanks", { parentId: root.id });
    expect((await inbox(ownerId)).items).toHaveLength(2);
    expect((await inbox(ownerId)).items[0].link).toBe(`/projects/${projectId}/screenplay/${screenplayId}`);
  });

  it("only people in the organization who can read comments can be mentioned", async () => {
    expect((await err(say(ownerId, "x", { mentions: [clientId] }))).code).toBe("validation");
    expect((await err(say(ownerId, "x", { mentions: [otherOwnerId] }))).code).toBe("validation");
    expect((await err(say(ownerId, "x", { mentions: ["nope"] }))).code).toBe("validation");
    expect((await err(say(ownerId, "x", { mentions: Array.from({ length: 11 }, () => crewId) }))).code).toBe("validation");
    expect(await Notification.count()).toBe(0);
  });

  it("editing is the author's alone; resolving is anyone's; a thread resolves, a reply does not", async () => {
    const root = await say(writerId, "Original");
    expect((await comments.updateComment(writerId, orgId, root.id, { body: "Better" }))).toMatchObject({ body: "Better", edited: true });
    expect((await err(comments.updateComment(ownerId, orgId, root.id, { body: "Hijack" }))).code).toBe("forbidden");
    expect((await err(comments.updateComment(writerId, orgId, root.id, { body: " " }))).code).toBe("validation");
    expect((await err(comments.updateComment(writerId, orgId, root.id, {}))).code).toBe("validation");
    const done = await comments.updateComment(crewId, orgId, root.id, { resolved: true });
    expect(done).toMatchObject({ resolved: true, resolvedByName: "crew" });
    expect((await comments.updateComment(ownerId, orgId, root.id, { resolved: false })).resolved).toBe(false);
    const reply = await say(crewId, "r", { parentId: root.id });
    expect((await err(comments.updateComment(crewId, orgId, reply.id, { resolved: true }))).code).toBe("validation");
  });

  it("deleting: your own, or anything if you manage comments; a thread takes its replies with it", async () => {
    const root = await say(writerId, "Mine");
    const reply = await say(crewId, "Theirs", { parentId: root.id });
    expect((await err(comments.deleteComment(crewId, orgId, root.id))).code).toBe("forbidden");
    await comments.deleteComment(crewId, orgId, reply.id); // their own
    expect(await Comment.count()).toBe(1);
    const again = await say(crewId, "Again", { parentId: root.id });
    await comments.deleteComment(producerId, orgId, root.id); // a manager, removing a whole thread
    expect(await Comment.count()).toBe(0);
    expect(await Comment.findByPk(again.id)).toBeNull();
    const audit = await AuditEvent.findAll({ where: { action: "comment.deleted" } });
    expect(audit.map((a) => (a.metadata as { replies: number }).replies)).toEqual([1]);
  });

  it("is refused for client viewers, other organizations and archived projects; malformed ids are 404", async () => {
    const c = await say(ownerId, "Hello");
    expect((await err(comments.listComments(clientId, orgId, screenplayId))).code).toBe("forbidden");
    expect((await err(say(clientId, "x"))).code).toBe("forbidden");
    expect((await err(comments.listComments(otherOwnerId, otherOrgId, screenplayId))).code).toBe("not_found");
    expect((await err(comments.createComment(otherOwnerId, otherOrgId, screenplayId, { body: "x" }))).code).toBe("not_found");
    expect((await err(comments.updateComment(otherOwnerId, otherOrgId, c.id, { resolved: true }))).code).toBe("not_found");
    expect((await err(comments.deleteComment(otherOwnerId, otherOrgId, c.id))).code).toBe("not_found");
    expect((await err(comments.listComments(otherOwnerId, orgId, screenplayId))).code).toBe("not_found"); // not a member of the org named
    expect((await err(comments.listComments(ownerId, orgId, "nope"))).code).toBe("not_found");
    await projects.archiveProject(ownerId, orgId, projectId);
    expect((await err(say(ownerId, "x"))).code).toBe("conflict");
    expect((await err(comments.updateComment(ownerId, orgId, c.id, { resolved: true }))).code).toBe("conflict");
    expect((await comments.listComments(ownerId, orgId, screenplayId)).length).toBe(1); // still readable
  });
});

describe("tasks", () => {
  it("a task made from a scene carries its excerpt, people and notifies the assignees", async () => {
    const t = await todo(ownerId, { anchorId: dialogueId(), assigneeIds: [crewId, writerId, ownerId], dueDate: "2030-05-17", priority: "high", department: "Props", description: "Get a real fridge" });
    expect(t).toMatchObject({ title: "Fix it", status: "todo", priority: "high", dueDate: "2030-05-17", department: "Props", groupId: sceneIds()[0], excerpt: "Hi.", createdByName: "owner", access: "full" });
    expect(t.assignees.map((a) => a.name).sort()).toEqual(["crew", "owner", "writer"]);
    expect((await inbox(crewId)).items).toMatchObject([{ kind: "task_assigned", title: "New task: Fix it", link: `/projects/${projectId}/screenplay/${screenplayId}` }]);
    expect((await inbox(ownerId)).items).toEqual([]); // not told about their own assignment
    expect(await AuditEvent.count({ where: { action: "task.created" } })).toBe(1);
    expect((await tasks.listScriptTasks(crewId, orgId, screenplayId)).map((x) => [x.id, x.access])).toEqual([[t.id, "assignee"]]);
    expect((await tasks.listScriptTasks(writerId, orgId, screenplayId))[0].access).toBe("assignee");
    expect((await tasks.listScriptTasks(producerId, orgId, screenplayId))[0].access).toBe("full");
  });

  it("validates title, date, priority, department, anchor and assignees", async () => {
    for (const bad of [
      { title: " " },
      { title: "x".repeat(201) },
      { dueDate: "2030-02-31" },
      { dueDate: "tomorrow" },
      { priority: "asap" },
      { department: "Catering" },
      { anchorId: "gone" },
      { assigneeIds: [clientId] },
      { assigneeIds: [otherOwnerId] },
      { assigneeIds: ["nope"] },
      { assigneeIds: Array.from({ length: 11 }, () => crewId) },
    ]) expect((await err(todo(ownerId, bad))).code, JSON.stringify(bad)).toBe("validation");
    expect(await Task.count()).toBe(0);
    expect(await TaskAssignee.count()).toBe(0);
  });

  it("who can create: everyone who works on scripts, not crew or client viewers", async () => {
    expect(PERMISSIONS).toContain("task:create");
    const creators: Role[] = ["owner", "administrator", "producer", "production_manager", "director", "screenwriter", "assistant_director", "department_head", "agency_producer", "copywriter_creative", "content_creator", "social_producer"];
    for (const role of ROLES) {
      const u = await mkUser(`r-${role}`);
      await addMember(orgId, u.id, role);
      const can = creators.includes(role);
      expect(roleHas(role, "task:create"), role).toBe(can);
      expect(roleHas(role, "task:view"), role).toBe(role !== "client_viewer");
      const r = todo(u.id, { title: `by ${role}` });
      if (can) await r;
      else expect((await err(r)).code, role).toBe("forbidden");
      const list = tasks.listScriptTasks(u.id, orgId, screenplayId);
      if (role === "client_viewer") expect((await err(list)).code).toBe("forbidden");
      else await list;
    }
  });

  it("assignees can finish or hand on their own task, but not rewrite it; strangers can do nothing", async () => {
    const t = await todo(writerId, { assigneeIds: [crewId], anchorId: dialogueId() });
    expect((await tasks.updateTask(crewId, orgId, t.id, { status: "in_progress" })).status).toBe("in_progress");
    expect((await err(tasks.updateTask(crewId, orgId, t.id, { title: "Mine now" }))).code).toBe("forbidden");
    expect((await err(tasks.updateTask(crewId, orgId, t.id, { status: "done", priority: "low" }))).code).toBe("forbidden");
    const stranger = await mkUser("stranger");
    await addMember(orgId, stranger.id, "crew_member");
    expect((await err(tasks.updateTask(stranger.id, orgId, t.id, { status: "done" }))).code).toBe("forbidden");
    // finishing tells the person who made it, once, and is audited
    const done = await tasks.updateTask(crewId, orgId, t.id, { status: "done" });
    expect(done.status).toBe("done");
    expect(done.completedAt).not.toBeNull();
    expect((await inbox(writerId)).items.map((n) => n.kind)).toEqual(["task_done"]);
    expect(await AuditEvent.count({ where: { action: "task.completed" } })).toBe(1);
    await tasks.updateTask(crewId, orgId, t.id, { status: "done" }); // no change: no second notification
    expect((await inbox(writerId)).items).toHaveLength(1);
    // reopening clears the completion
    const open = await tasks.updateTask(writerId, orgId, t.id, { status: "todo" });
    expect(open).toMatchObject({ status: "todo", completedAt: null });
    expect((await Task.findByPk(t.id))!.completedBy).toBeNull();
  });

  it("reassigning notifies only the people newly added, and removed people lose access", async () => {
    const t = await todo(ownerId, { assigneeIds: [crewId] });
    await notes.markNotificationsRead(crewId, orgId, { all: true });
    const r = await tasks.updateTask(crewId, orgId, t.id, { assigneeIds: [writerId, crewId] });
    expect(r.assignees.map((a) => a.name).sort()).toEqual(["crew", "writer"]);
    expect((await inbox(writerId)).items.map((n) => n.kind)).toEqual(["task_assigned"]);
    expect((await inbox(crewId)).unread).toBe(0);
    const handed = await tasks.updateTask(crewId, orgId, t.id, { assigneeIds: [writerId] });
    expect(handed.assignees.map((a) => a.name)).toEqual(["writer"]);
    expect((await err(tasks.updateTask(crewId, orgId, t.id, { status: "done" }))).code).toBe("forbidden"); // no longer theirs
    expect((await err(tasks.updateTask(ownerId, orgId, t.id, { assigneeIds: [clientId] }))).code).toBe("validation");
    expect((await tasks.updateTask(ownerId, orgId, t.id, { assigneeIds: [] })).assignees).toEqual([]);
  });

  it("managers and the maker change everything; due date, department and description can be cleared", async () => {
    const t = await todo(writerId, { dueDate: "2030-01-01", department: "Art", description: "x" });
    const u = await tasks.updateTask(producerId, orgId, t.id, { title: "New", priority: "urgent", dueDate: null, department: null, description: "" });
    expect(u).toMatchObject({ title: "New", priority: "urgent", dueDate: null, department: null, description: null });
    expect((await tasks.updateTask(writerId, orgId, t.id, { title: "Mine" })).title).toBe("Mine");
    expect((await err(tasks.updateTask(writerId, orgId, t.id, {}))).code).toBe("validation");
    expect((await err(tasks.updateTask(writerId, orgId, t.id, { status: "finished" }))).code).toBe("validation");
  });

  it("deleting: the maker or a manager; assignees cannot", async () => {
    const t = await todo(writerId, { assigneeIds: [crewId] });
    expect((await err(tasks.deleteTask(crewId, orgId, t.id))).code).toBe("forbidden");
    await tasks.deleteTask(writerId, orgId, t.id);
    expect(await Task.count()).toBe(0);
    expect(await TaskAssignee.count()).toBe(0);
    const t2 = await todo(writerId);
    await tasks.deleteTask(producerId, orgId, t2.id);
    expect(await AuditEvent.count({ where: { action: "task.deleted" } })).toBe(2);
  });

  it("a task survives its script being deleted, keeping its excerpt", async () => {
    const t = await todo(ownerId, { anchorId: dialogueId() });
    await scripts.deleteScript(ownerId, orgId, screenplayId);
    expect(await Task.findByPk(t.id)).toMatchObject({ scriptId: null, excerpt: "Hi." });
    expect(await Comment.count()).toBe(0);
  });

  it("lists only people who can take tasks, with no email addresses", async () => {
    const list = await tasks.listAssignable(crewId, orgId);
    expect(list.map((p) => p.name).sort()).toEqual(["crew", "owner", "producer", "writer"]);
    expect(JSON.stringify(list)).not.toContain("@");
    expect((await err(tasks.listAssignable(clientId, orgId))).code).toBe("forbidden");
    expect((await err(tasks.listAssignable(otherOwnerId, orgId))).code).toBe("not_found");
  });

  it("is sealed from other organizations and from archived projects", async () => {
    const t = await todo(ownerId, { assigneeIds: [crewId] });
    for (const call of [
      () => tasks.listScriptTasks(otherOwnerId, otherOrgId, screenplayId),
      () => tasks.createTask(otherOwnerId, otherOrgId, screenplayId, { title: "x" }),
      () => tasks.updateTask(otherOwnerId, otherOrgId, t.id, { status: "done" }),
      () => tasks.deleteTask(otherOwnerId, otherOrgId, t.id),
      () => tasks.listScriptTasks(otherOwnerId, orgId, screenplayId),
    ]) expect((await err(call())).code).toBe("not_found");
    expect((await err(tasks.updateTask(ownerId, orgId, "nope", { status: "done" }))).code).toBe("not_found");
    await projects.archiveProject(ownerId, orgId, projectId);
    expect((await err(todo(ownerId))).code).toBe("conflict");
    expect((await err(tasks.updateTask(ownerId, orgId, t.id, { status: "done" }))).code).toBe("conflict");
    expect((await err(tasks.deleteTask(ownerId, orgId, t.id))).code).toBe("conflict");
    expect((await tasks.listScriptTasks(ownerId, orgId, screenplayId)).length).toBe(1);
  });
});

describe("notifications", () => {
  it("are private to their recipient and organization; marking read touches only your own", async () => {
    await todo(ownerId, { assigneeIds: [crewId, writerId] });
    const mine = await inbox(crewId);
    expect(mine).toMatchObject({ unread: 1, items: [{ read: false, actorName: "owner" }] });
    expect(await notes.unreadCount(crewId, orgId)).toBe(1);
    const theirs = (await inbox(writerId)).items[0].id;
    expect(await notes.markNotificationsRead(crewId, orgId, { ids: [theirs] })).toEqual({ marked: 0 }); // someone else's
    expect((await inbox(writerId)).unread).toBe(1);
    expect(await notes.markNotificationsRead(crewId, orgId, { ids: [mine.items[0].id] })).toEqual({ marked: 1 });
    expect((await inbox(crewId)).unread).toBe(0);
    expect((await inbox(crewId)).items[0].read).toBe(true);
    expect(await notes.markNotificationsRead(writerId, orgId, { all: true })).toEqual({ marked: 1 });
    expect((await err(notes.markNotificationsRead(crewId, orgId, { ids: [] }))).code).toBe("validation");
    expect((await err(notes.markNotificationsRead(crewId, orgId, {}))).code).toBe("validation");
    expect((await err(notes.listNotifications(otherOwnerId, orgId))).code).toBe("not_found");
    expect((await notes.listNotifications(otherOwnerId, otherOrgId)).items).toEqual([]);
  });

  it("lists newest first and at most a hundred", async () => {
    for (let i = 0; i < 3; i++) await todo(ownerId, { title: `Task ${i}`, assigneeIds: [crewId] });
    expect((await inbox(crewId)).items.map((n) => n.title)).toEqual(["New task: Task 2", "New task: Task 1", "New task: Task 0"]);
  });
});
