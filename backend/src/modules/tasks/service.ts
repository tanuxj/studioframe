import { z } from "zod";
import { Op, type Transaction } from "sequelize";
import { AppError } from "@/server/errors";
import { parse } from "@/server/validation";
import { getSequelize } from "@/server/database/connection";
import { recordAudit } from "@/server/audit/audit";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { roleHas, type Role } from "@/server/permissions/defaults";
import { Project } from "@/server/database/models/project";
import { Script } from "@/server/database/models/script";
import { Membership } from "@/server/database/models/organization";
import { Task, TaskAssignee } from "@/server/database/models/collab";
import { User } from "@/server/database/models/user";
import { DEPARTMENTS } from "../breakdown/categories";
import { resolveAnchor, scriptPath } from "../scripts/anchors";
import { notifyUsers } from "../notifications/service";

export const TASK_STATUSES = ["todo", "in_progress", "done"] as const;
export const TASK_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type TaskView = {
  id: string;
  scriptId: string | null;
  anchorId: string | null;
  groupId: string | null;
  excerpt: string | null;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  department: string | null;
  dueDate: string | null;
  assignees: { userId: string; name: string }[];
  createdById: string | null;
  createdByName: string | null;
  completedAt: Date | null;
  createdAt: Date;
  /** What the caller may do with it: change everything, or only the status and the people on it. */
  access: "full" | "assignee" | "none";
};
export type Assignable = { userId: string; name: string; role: Role };

const MAX_PER_SCRIPT = 1000;
const MAX_ASSIGNEES = 10;
const title = z.string({ error: "Enter a title." }).trim().min(1, "Enter a title.").max(200, "Use at most 200 characters.");
const description = z.string().trim().max(4000, "Use at most 4000 characters.");
const dueDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the date format YYYY-MM-DD.").refine((v) => !Number.isNaN(Date.parse(v + "T00:00:00Z")) && new Date(v + "T00:00:00Z").toISOString().startsWith(v), "That is not a real date.");
const department = z.enum(DEPARTMENTS as unknown as [string, ...string[]], { error: "Choose a department from the list." });
const assignees = z.array(z.string()).max(MAX_ASSIGNEES, `Assign at most ${MAX_ASSIGNEES} people.`);
const createSchema = z.object({
  title,
  description: description.optional(),
  assigneeIds: assignees.optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  dueDate: dueDate.nullish(),
  department: department.nullish(),
  anchorId: z.string().min(1).max(64).nullish(),
});
const updateSchema = z.object({
  title: title.optional(),
  description: description.nullable().optional(),
  assigneeIds: assignees.optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  status: z.enum(TASK_STATUSES).optional(),
  dueDate: dueDate.nullable().optional(),
  department: department.nullable().optional(),
});

const notFound = (what = "Task") => new AppError("not_found", `${what} not found.`);

async function scriptFor(organizationId: string, scriptId: string, t?: Transaction): Promise<Script> {
  if (!isUuid(scriptId)) throw notFound("Script");
  const s = await Script.findOne({ where: { id: scriptId, organizationId }, transaction: t });
  if (!s) throw notFound("Script");
  return s;
}
async function writableProject(organizationId: string, projectId: string, t: Transaction): Promise<Project> {
  const p = await Project.findOne({ where: { id: projectId, organizationId }, transaction: t });
  if (!p) throw notFound("Project");
  if (p.archivedAt) throw new AppError("conflict", "This project is archived, so its tasks are read-only.");
  return p;
}
async function taskFor(organizationId: string, taskId: string, t: Transaction): Promise<Task> {
  if (!isUuid(taskId)) throw notFound();
  const task = await Task.findOne({ where: { id: taskId, organizationId }, transaction: t });
  if (!task) throw notFound();
  return task;
}

/** People who can take a task: organization members whose role can see tasks. Anyone else is refused, not skipped. */
async function checkAssignees(organizationId: string, ids: string[], t: Transaction): Promise<string[]> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return [];
  if (!unique.every(isUuid)) throw new AppError("validation", "You can only assign people in this organization.", { assigneeIds: "You can only assign people in this organization." });
  const members = await Membership.findAll({ where: { organizationId, userId: { [Op.in]: unique } }, transaction: t });
  if (members.length !== unique.length || members.some((m) => !roleHas(m.role, "task:view"))) throw new AppError("validation", "You can only assign people who can work on tasks.", { assigneeIds: "You can only assign people who can work on tasks." });
  return unique;
}

async function viewsOf(organizationId: string, userId: string, role: Role, rows: Task[]): Promise<TaskView[]> {
  if (rows.length === 0) return [];
  const links = await TaskAssignee.findAll({ where: { organizationId, taskId: { [Op.in]: rows.map((r) => r.id) } } });
  const ids = [...new Set([...links.map((l) => l.userId), ...rows.map((r) => r.createdBy).filter((x): x is string => !!x)])];
  const who = new Map((await User.findAll({ where: { id: { [Op.in]: ids } } })).map((u) => [u.id, u.name]));
  return rows.map((r) => {
    const mine = links.filter((l) => l.taskId === r.id);
    const full = roleHas(role, "task:manage") || r.createdBy === userId;
    return {
      id: r.id,
      scriptId: r.scriptId,
      anchorId: r.anchorId,
      groupId: r.groupId,
      excerpt: r.excerpt,
      title: r.title,
      description: r.description,
      status: r.status,
      priority: r.priority,
      department: r.department,
      dueDate: r.dueDate,
      assignees: mine.map((l) => ({ userId: l.userId, name: who.get(l.userId) ?? "Former member" })),
      createdById: r.createdBy,
      createdByName: r.createdBy ? (who.get(r.createdBy) ?? null) : null,
      completedAt: r.completedAt,
      createdAt: r.createdAt,
      access: full ? "full" : mine.some((l) => l.userId === userId) ? "assignee" : "none",
    };
  });
}

// ------------------------------------------------------------------ read

export async function listScriptTasks(userId: string, organizationId: string, scriptId: string): Promise<TaskView[]> {
  const m = await authorize(userId, "task:view", organizationId);
  await scriptFor(organizationId, scriptId);
  const rows = await Task.findAll({ where: { organizationId, scriptId }, order: [["createdAt", "ASC"], ["id", "ASC"]], limit: MAX_PER_SCRIPT });
  return viewsOf(organizationId, userId, m.role, rows);
}

/** Who a task can be given to: names and roles only, never emails. */
const MAX_PER_PROJECT = 2000;
export type MyTaskView = TaskView & { projectId: string; projectTitle: string };
const projectCreateSchema = createSchema.omit({ anchorId: true });

async function projectOf(organizationId: string, projectId: string, t?: Transaction): Promise<Project> {
  if (!isUuid(projectId)) throw notFound("Project");
  const p = await Project.findOne({ where: { id: projectId, organizationId }, transaction: t });
  if (!p) throw notFound("Project");
  return p;
}

/** The project's whole task board: tasks made from a script and tasks made on the board itself. */
export async function listProjectTasks(userId: string, organizationId: string, projectId: string): Promise<{ tasks: TaskView[]; canCreate: boolean }> {
  const m = await authorize(userId, "task:view", organizationId);
  await projectOf(organizationId, projectId);
  const rows = await Task.findAll({ where: { organizationId, projectId }, order: [["createdAt", "ASC"], ["id", "ASC"]], limit: MAX_PER_PROJECT });
  return { tasks: await viewsOf(organizationId, userId, m.role, rows), canCreate: roleHas(m.role, "task:create") };
}

/** A task made on the board, not tied to a part of a script. */
export async function createProjectTask(userId: string, organizationId: string, projectId: string, input: unknown): Promise<TaskView> {
  const m = await authorize(userId, "task:create", organizationId);
  const data = parse(projectCreateSchema, input);
  const id = await getSequelize().transaction(async (t) => {
    await writableProject(organizationId, projectId, t);
    if ((await Task.count({ where: { organizationId, projectId }, transaction: t })) >= MAX_PER_PROJECT) throw new AppError("validation", "This project has the maximum number of tasks.");
    const people = await checkAssignees(organizationId, data.assigneeIds ?? [], t);
    const task = await Task.create(
      { organizationId, projectId, scriptId: null, anchorId: null, groupId: null, excerpt: null, title: data.title, description: data.description || null, priority: data.priority ?? "normal", department: data.department ?? null, dueDate: data.dueDate ?? null, createdBy: userId },
      { transaction: t },
    );
    if (people.length) await TaskAssignee.bulkCreate(people.map((p) => ({ taskId: task.id, userId: p, organizationId, assignedBy: userId })), { transaction: t });
    await notifyUsers(t, { organizationId, recipientIds: people, actorId: userId, kind: "task_assigned", title: `New task: ${task.title}`, link: `/projects/${projectId}/tasks` });
    await recordAudit({ organizationId, actorUserId: userId, action: "task.created", targetType: "project", targetId: projectId, metadata: { taskId: task.id, title: task.title, assignees: people.length } }, t);
    return task.id;
  });
  const rows = await Task.findAll({ where: { organizationId, id } });
  return (await viewsOf(organizationId, userId, m.role, rows))[0];
}

/** My Tasks: everything assigned to the caller across the organization's projects, open ones first. */
export async function listMyTasks(userId: string, organizationId: string): Promise<MyTaskView[]> {
  const m = await authorize(userId, "task:view", organizationId);
  const links = await TaskAssignee.findAll({ where: { organizationId, userId }, limit: 2000 });
  if (links.length === 0) return [];
  const rows = await Task.findAll({ where: { organizationId, id: { [Op.in]: links.map((l) => l.taskId) } }, limit: 2000 });
  const titles = new Map((await Project.findAll({ where: { organizationId, id: { [Op.in]: [...new Set(rows.map((r) => r.projectId))] } } })).map((p) => [p.id, p.title]));
  const views = await viewsOf(organizationId, userId, m.role, rows);
  const projectOfTask = new Map(rows.map((r) => [r.id, r.projectId]));
  return views
    .map((v) => ({ ...v, projectId: projectOfTask.get(v.id)!, projectTitle: titles.get(projectOfTask.get(v.id)!) ?? "Project" }))
    .sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.createdAt.getTime() - b.createdAt.getTime());
}

export async function listAssignable(userId: string, organizationId: string): Promise<Assignable[]> {
  await authorize(userId, "task:view", organizationId);
  const rows = await Membership.findAll({ where: { organizationId }, include: [{ model: User, as: "user", required: true }], order: [["createdAt", "ASC"]] });
  return rows.filter((m) => roleHas(m.role, "task:view")).map((m) => ({ userId: m.userId, name: (m.get("user") as User).name, role: m.role }));
}

// ------------------------------------------------------------------ write

export async function createTask(userId: string, organizationId: string, scriptId: string, input: unknown): Promise<TaskView> {
  await authorize(userId, "task:create", organizationId);
  const data = parse(createSchema, input);
  const id = await getSequelize().transaction(async (t) => {
    const script = await scriptFor(organizationId, scriptId, t);
    await writableProject(organizationId, script.projectId, t);
    if ((await Task.count({ where: { organizationId, scriptId }, transaction: t })) >= MAX_PER_SCRIPT) throw new AppError("validation", "This script has the maximum number of tasks.");
    let anchor: { anchorId: string | null; groupId: string | null; excerpt: string | null } = { anchorId: null, groupId: null, excerpt: null };
    if (data.anchorId) {
      const found = resolveAnchor(script.kind, script.content, data.anchorId);
      if (!found) throw new AppError("validation", "That part of the script is no longer there.");
      anchor = { anchorId: found.anchorId, groupId: found.groupId, excerpt: found.excerpt };
    }
    const people = await checkAssignees(organizationId, data.assigneeIds ?? [], t);
    const task = await Task.create(
      { organizationId, projectId: script.projectId, scriptId: script.id, ...anchor, title: data.title, description: data.description || null, priority: data.priority ?? "normal", department: data.department ?? null, dueDate: data.dueDate ?? null, createdBy: userId },
      { transaction: t },
    );
    if (people.length) await TaskAssignee.bulkCreate(people.map((p) => ({ taskId: task.id, userId: p, organizationId, assignedBy: userId })), { transaction: t });
    await notifyUsers(t, { organizationId, recipientIds: people, actorId: userId, kind: "task_assigned", title: `New task: ${task.title}`, body: anchor.excerpt ? `On “${anchor.excerpt.slice(0, 120)}” in ${script.title}` : `In ${script.title}`, link: scriptPath(script.projectId, script.kind, script.id) });
    await recordAudit({ organizationId, actorUserId: userId, action: "task.created", targetType: "project", targetId: script.projectId, metadata: { taskId: task.id, title: task.title, assignees: people.length } }, t);
    return task.id;
  });
  return (await listScriptTasks(userId, organizationId, scriptId)).find((x) => x.id === id)!;
}

/**
 * Anyone who can manage tasks, and whoever made the task, can change all of it. Someone it is assigned to can change its
 * status and who is on it (so crew can finish or hand on their own work), nothing else. Everyone else can only read it.
 */
export async function updateTask(userId: string, organizationId: string, taskId: string, input: unknown): Promise<TaskView> {
  const m = await authorize(userId, "task:view", organizationId);
  const data = parse(updateSchema, input);
  await getSequelize().transaction(async (t) => {
    const task = await taskFor(organizationId, taskId, t);
    await writableProject(organizationId, task.projectId, t);
    const current = (await TaskAssignee.findAll({ where: { organizationId, taskId: task.id }, transaction: t })).map((a) => a.userId);
    const full = roleHas(m.role, "task:manage") || task.createdBy === userId;
    const assigned = current.includes(userId);
    if (!full && !assigned) throw new AppError("forbidden", "You can only change tasks you made or are assigned to.");
    const onlyOwn = data.status !== undefined || data.assigneeIds !== undefined;
    const touchesMore = data.title !== undefined || data.description !== undefined || data.priority !== undefined || data.dueDate !== undefined || data.department !== undefined;
    if (!full && touchesMore) throw new AppError("forbidden", "You can change the status and who is assigned, not the rest.");
    if (!onlyOwn && !touchesMore) throw new AppError("validation", "Nothing to change.");
    if (data.title !== undefined) task.title = data.title;
    if (data.description !== undefined) task.description = data.description || null;
    if (data.priority !== undefined) task.priority = data.priority;
    if (data.dueDate !== undefined) task.dueDate = data.dueDate;
    if (data.department !== undefined) task.department = data.department;
    const script = task.scriptId ? await Script.findOne({ where: { id: task.scriptId, organizationId }, transaction: t }) : null;
    const link = script ? scriptPath(script.projectId, script.kind, script.id) : `/projects/${task.projectId}/tasks`;
    if (data.status !== undefined && data.status !== task.status) {
      const done = data.status === "done";
      task.status = data.status;
      task.completedAt = done ? new Date() : null;
      task.completedBy = done ? userId : null;
      if (done) {
        await notifyUsers(t, { organizationId, recipientIds: task.createdBy ? [task.createdBy] : [], actorId: userId, kind: "task_done", title: `Done: ${task.title}`, link });
        await recordAudit({ organizationId, actorUserId: userId, action: "task.completed", targetType: "project", targetId: task.projectId, metadata: { taskId: task.id, title: task.title } }, t);
      }
    }
    if (data.assigneeIds !== undefined) {
      const next = await checkAssignees(organizationId, data.assigneeIds, t);
      const added = next.filter((x) => !current.includes(x));
      const removed = current.filter((x) => !next.includes(x));
      if (removed.length) await TaskAssignee.destroy({ where: { organizationId, taskId: task.id, userId: { [Op.in]: removed } }, transaction: t });
      if (added.length) await TaskAssignee.bulkCreate(added.map((p) => ({ taskId: task.id, userId: p, organizationId, assignedBy: userId })), { transaction: t });
      await notifyUsers(t, { organizationId, recipientIds: added, actorId: userId, kind: "task_assigned", title: `New task: ${task.title}`, body: task.excerpt ? `On “${task.excerpt.slice(0, 120)}”` : null, link });
    }
    await task.save({ transaction: t });
  });
  const rows = await Task.findAll({ where: { organizationId, id: taskId } });
  return (await viewsOf(organizationId, userId, m.role, rows))[0];
}

export async function deleteTask(userId: string, organizationId: string, taskId: string): Promise<void> {
  const m = await authorize(userId, "task:view", organizationId);
  await getSequelize().transaction(async (t) => {
    const task = await taskFor(organizationId, taskId, t);
    await writableProject(organizationId, task.projectId, t);
    if (!roleHas(m.role, "task:manage") && task.createdBy !== userId) throw new AppError("forbidden", "You can only delete tasks you made.");
    await task.destroy({ transaction: t });
    await recordAudit({ organizationId, actorUserId: userId, action: "task.deleted", targetType: "project", targetId: task.projectId, metadata: { title: task.title } }, t);
  });
}
