import { z } from "zod";
import { Op } from "sequelize";
import { parse } from "@/server/validation";
import { AppError } from "@/server/errors";
import { authorize } from "@/server/permissions/authorize";
import { roleHas } from "@/server/permissions/defaults";
import { Project } from "@/server/database/models/project";
import { Schedule, ScheduleDay } from "@/server/database/models/schedule";
import { Task, TaskAssignee } from "@/server/database/models/collab";
import { dayKindLabel } from "../schedule/model";

export type CalendarEvent = {
  id: string;
  type: "shoot" | "day" | "task" | "project_start" | "project_end";
  date: string;
  title: string;
  projectId: string;
  projectTitle: string;
  /** Where in the app the event opens. */
  href: string;
  detail: string | null;
  /** Tasks only. */
  done?: boolean;
  mine?: boolean;
  taskId?: string;
  canReschedule?: boolean;
};

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the date format YYYY-MM-DD.").refine((v) => { const t = Date.parse(v + "T00:00:00Z"); return !Number.isNaN(t) && new Date(t).toISOString().startsWith(v); }, "That is not a real date.");
const querySchema = z.object({ from: isoDate, to: isoDate, projectId: z.string().uuid().optional() });
const MAX_RANGE_DAYS = 100;
const MAX_EVENTS = 3000;

/** Everything dated across the organization's active projects, between two dates (inclusive): shooting and other schedule days, task due dates, project start and end. */
export async function listCalendar(userId: string, organizationId: string, input: unknown): Promise<{ from: string; to: string; events: CalendarEvent[]; truncated: boolean }> {
  const q = parse(querySchema, input);
  const span = (Date.parse(q.to + "T00:00:00Z") - Date.parse(q.from + "T00:00:00Z")) / 86_400_000;
  if (span < 0) throw new AppError("validation", "The end date is before the start date.", { to: "Choose a date on or after the start." });
  if (span > MAX_RANGE_DAYS) throw new AppError("validation", "Ask for at most 100 days at a time.");
  const m = await authorize(userId, "project:view", organizationId);
  const canTasks = roleHas(m.role, "task:view");
  const canSchedule = roleHas(m.role, "schedule:view");

  const projects = await Project.findAll({ where: { organizationId, archivedAt: null, ...(q.projectId ? { id: q.projectId } : {}) }, limit: 1000 });
  const title = new Map(projects.map((p) => [p.id, p.title]));
  const ids = projects.map((p) => p.id);
  const events: CalendarEvent[] = [];
  if (ids.length === 0) return { from: q.from, to: q.to, events, truncated: false };
  const inRange = (d: string | null | undefined): d is string => !!d && d >= q.from && d <= q.to;

  for (const p of projects) {
    if (inRange(p.startDate)) events.push({ id: `ps-${p.id}`, type: "project_start", date: p.startDate, title: `${p.title} starts`, projectId: p.id, projectTitle: p.title, href: `/projects/${p.id}`, detail: null });
    if (inRange(p.endDate)) events.push({ id: `pe-${p.id}`, type: "project_end", date: p.endDate, title: `${p.title} wraps`, projectId: p.id, projectTitle: p.title, href: `/projects/${p.id}`, detail: null });
  }

  if (canSchedule) {
    const schedules = await Schedule.findAll({ where: { organizationId, projectId: { [Op.in]: ids } }, limit: 2000 });
    const scheduleProject = new Map(schedules.map((s) => [s.id, s]));
    if (schedules.length) {
      const days = await ScheduleDay.findAll({ where: { organizationId, scheduleId: { [Op.in]: schedules.map((s) => s.id) }, dayDate: { [Op.between]: [q.from, q.to] } }, order: [["dayDate", "ASC"], ["position", "ASC"]], limit: MAX_EVENTS });
      for (const d of days) {
        const s = scheduleProject.get(d.scheduleId)!;
        const kind = d.kind ?? "shoot";
        events.push({
          id: `day-${d.id}`,
          type: kind === "shoot" ? "shoot" : "day",
          date: d.dayDate!,
          title: d.title || dayKindLabel(kind),
          projectId: s.projectId,
          projectTitle: title.get(s.projectId) ?? "Project",
          href: `/projects/${s.projectId}/stripboard/${s.id}?view=calendar`,
          detail: [dayKindLabel(kind), d.callTime ? `call ${d.callTime}` : null].filter(Boolean).join(" · "),
        });
      }
    }
  }

  if (canTasks) {
    const tasks = await Task.findAll({ where: { organizationId, projectId: { [Op.in]: ids }, dueDate: { [Op.between]: [q.from, q.to] } }, order: [["dueDate", "ASC"]], limit: MAX_EVENTS });
    const mine = new Set((await TaskAssignee.findAll({ where: { organizationId, userId, taskId: { [Op.in]: tasks.map((t) => t.id) } } })).map((a) => a.taskId));
    for (const t of tasks) {
      events.push({ id: `task-${t.id}`, type: "task", date: t.dueDate!, title: t.title, projectId: t.projectId, projectTitle: title.get(t.projectId) ?? "Project", href: `/projects/${t.projectId}/tasks`, detail: t.priority === "normal" ? null : `${t.priority} priority`, done: t.status === "done", mine: mine.has(t.id), taskId: t.id, canReschedule: roleHas(m.role, "task:manage") || t.createdBy === userId });
    }
  }

  events.sort((a, b) => a.date.localeCompare(b.date) || a.type.localeCompare(b.type) || a.title.localeCompare(b.title));
  const truncated = events.length > MAX_EVENTS;
  return { from: q.from, to: q.to, events: events.slice(0, MAX_EVENTS), truncated };
}
