import { QueryTypes } from "sequelize";
import { AppError } from "@/server/errors";
import { getSequelize } from "@/server/database/connection";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { roleHas } from "@/server/permissions/defaults";
import { Project } from "@/server/database/models/project";

/**
 * One page that says where the production stands. Each section is only included when the caller may see that part
 * of the project; a section the caller cannot see is left out (null), never shown empty.
 */
export type ProjectReport = {
  projectTitle: string;
  generatedAt: Date;
  schedule: { shootDays: number; scenesScheduled: number; scenesTotal: number; publishedCallSheets: number; draftCallSheets: number } | null;
  shooting: { scenesShot: number; scenesPartial: number; scenesSkipped: number; scenesLogged: number } | null;
  tasks: { todo: number; inProgress: number; done: number; overdue: number } | null;
  budget: { currency: string; plannedCents: number; actualCents: number; remainingCents: number; overCategories: { name: string; overByCents: number }[] } | null;
  post: { total: number; byStatus: Record<string, number>; overdue: number; awaitingReview: number; openNotes: number } | null;
  team: { people: number; locations: number; locationsBooked: number; locationsNeedingPermit: number } | null;
};

const n = (v: unknown) => Number(v ?? 0);

export async function projectReport(userId: string, organizationId: string, projectId: string): Promise<ProjectReport> {
  const m = await authorize(userId, "project:view", organizationId);
  if (!isUuid(projectId)) throw new AppError("not_found", "Project not found.");
  const project = await Project.findOne({ where: { id: projectId, organizationId } });
  if (!project) throw new AppError("not_found", "Project not found.");
  const q = <T extends object>(sql: string) => getSequelize().query<T>(sql, { replacements: { org: organizationId, project: projectId, today: new Date().toISOString().slice(0, 10) }, type: QueryTypes.SELECT });
  const can = (p: Parameters<typeof roleHas>[1]) => roleHas(m.role, p);

  const [schedule, shooting, tasks, budget, post, team] = await Promise.all([
    can("schedule:view")
      ? (async () => {
          const [r] = await q<{ shoot_days: string; scenes: string; total: string }>(
            `SELECT (SELECT count(*) FROM schedule_days d JOIN schedules s ON s.id = d.schedule_id WHERE s.organization_id = :org AND s.project_id = :project AND d.kind = 'shoot') AS shoot_days,
                    (SELECT count(*) FROM schedule_strips t JOIN schedules s ON s.id = t.schedule_id WHERE s.organization_id = :org AND s.project_id = :project AND t.kind = 'scene') AS scenes,
                    (SELECT count(*) FROM scripts sc, jsonb_array_elements(sc.content::jsonb -> 'blocks') b WHERE sc.organization_id = :org AND sc.project_id = :project AND sc.kind = 'screenplay' AND sc.id IN (SELECT s.script_id FROM schedules s WHERE s.organization_id = :org AND s.project_id = :project) AND b ->> 'type' = 'scene_heading') AS total`,
          );
          const sheets = can("callsheet:view") ? await q<{ status: string; c: string }>(`SELECT status, count(*) AS c FROM call_sheets WHERE organization_id = :org AND project_id = :project GROUP BY status`) : [];
          // Drafts are only for people who can edit call sheets.
          const draft = can("callsheet:edit") ? n(sheets.find((s) => s.status === "draft")?.c) : 0;
          return { shootDays: n(r.shoot_days), scenesScheduled: n(r.scenes), scenesTotal: n(r.total), publishedCallSheets: n(sheets.find((s) => s.status === "published")?.c), draftCallSheets: draft };
        })()
      : null,
    can("callsheet:view")
      ? (async () => {
          const rows = await q<{ status: string; c: string }>(
            `SELECT p.status, count(*) AS c FROM call_sheet_progress p JOIN call_sheets c ON c.id = p.call_sheet_id
             WHERE c.organization_id = :org AND c.project_id = :project AND c.status = 'published' AND p.status <> 'pending' GROUP BY p.status`,
          );
          const get = (s: string) => n(rows.find((r) => r.status === s)?.c);
          return { scenesShot: get("shot"), scenesPartial: get("partial"), scenesSkipped: get("skipped"), scenesLogged: rows.reduce((a, r) => a + n(r.c), 0) };
        })()
      : null,
    can("task:view")
      ? (async () => {
          const rows = await q<{ status: string; c: string; overdue: string }>(
            `SELECT status, count(*) AS c, count(*) FILTER (WHERE due_date < :today AND status <> 'done') AS overdue FROM tasks WHERE organization_id = :org AND project_id = :project GROUP BY status`,
          );
          const get = (s: string) => n(rows.find((r) => r.status === s)?.c);
          return { todo: get("todo"), inProgress: get("in_progress"), done: get("done"), overdue: rows.reduce((a, r) => a + n(r.overdue), 0) };
        })()
      : null,
    can("budget:view")
      ? (async () => {
          const [b] = await q<{ currency: string }>(`SELECT currency FROM project_budgets WHERE organization_id = :org AND project_id = :project`);
          const cats = await q<{ name: string; planned: string; actual: string }>(
            `SELECT c.name, c.planned_cents AS planned, COALESCE(sum(e.amount_cents), 0) AS actual FROM budget_categories c
             LEFT JOIN budget_expenses e ON e.category_id = c.id WHERE c.organization_id = :org AND c.project_id = :project GROUP BY c.id ORDER BY c.name`,
          );
          const planned = cats.reduce((a, c) => a + n(c.planned), 0);
          const actual = cats.reduce((a, c) => a + n(c.actual), 0);
          return {
            currency: b?.currency ?? "USD",
            plannedCents: planned,
            actualCents: actual,
            remainingCents: planned - actual,
            overCategories: cats.filter((c) => n(c.actual) > n(c.planned)).map((c) => ({ name: c.name, overByCents: n(c.actual) - n(c.planned) })),
          };
        })()
      : null,
    can("post:view")
      ? (async () => {
          const rows = await q<{ status: string; c: string; overdue: string }>(
            `SELECT status, count(*) AS c, count(*) FILTER (WHERE due_date < :today AND status NOT IN ('approved','delivered')) AS overdue FROM post_items WHERE organization_id = :org AND project_id = :project GROUP BY status`,
          );
          const [notes] = await q<{ c: string }>(
            `SELECT count(*) AS c FROM post_comments k JOIN post_versions v ON v.id = k.version_id JOIN post_items i ON i.id = v.item_id
             WHERE i.organization_id = :org AND i.project_id = :project AND NOT k.resolved`,
          );
          const byStatus = Object.fromEntries(rows.map((r) => [r.status, n(r.c)]));
          return { total: rows.reduce((a, r) => a + n(r.c), 0), byStatus, overdue: rows.reduce((a, r) => a + n(r.overdue), 0), awaitingReview: byStatus.in_review ?? 0, openNotes: n(notes.c) };
        })()
      : null,
    can("people:view") && can("location:view")
      ? (async () => {
          const [p] = await q<{ c: string }>(`SELECT count(*) AS c FROM project_people WHERE organization_id = :org AND project_id = :project`);
          const [l] = await q<{ c: string; booked: string; permit: string }>(
            `SELECT count(*) AS c, count(*) FILTER (WHERE status = 'booked') AS booked,
                    count(*) FILTER (WHERE permit_status IN ('needed','applied') AND status <> 'rejected') AS permit
             FROM locations WHERE organization_id = :org AND project_id = :project`,
          );
          return { people: n(p.c), locations: n(l.c), locationsBooked: n(l.booked), locationsNeedingPermit: n(l.permit) };
        })()
      : null,
  ]);

  return { projectTitle: project.title, generatedAt: new Date(), schedule, shooting, tasks, budget, post, team };
}

const cell = (v: string | number) => {
  const s = String(v);
  // A plain negative number is data, not a formula; anything else that starts like a formula is defused.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** The report as a two-column CSV (section, measure, value) for pasting into a producer's own tracker. */
export function reportCsv(r: ProjectReport): string {
  const rows: [string, string, string | number][] = [];
  if (r.schedule) rows.push(["Schedule", "Shoot days", r.schedule.shootDays], ["Schedule", "Scenes scheduled", r.schedule.scenesScheduled], ["Schedule", "Published call sheets", r.schedule.publishedCallSheets], ["Schedule", "Draft call sheets", r.schedule.draftCallSheets]);
  if (r.shooting) rows.push(["Shooting", "Scenes shot", r.shooting.scenesShot], ["Shooting", "Scenes partly shot", r.shooting.scenesPartial], ["Shooting", "Scenes skipped", r.shooting.scenesSkipped]);
  if (r.tasks) rows.push(["Tasks", "To do", r.tasks.todo], ["Tasks", "In progress", r.tasks.inProgress], ["Tasks", "Done", r.tasks.done], ["Tasks", "Overdue", r.tasks.overdue]);
  if (r.budget) {
    const major = (c: number) => `${c < 0 ? "-" : ""}${Math.floor(Math.abs(c) / 100)}.${String(Math.abs(c) % 100).padStart(2, "0")}`;
    rows.push(["Budget", `Planned (${r.budget.currency})`, major(r.budget.plannedCents)], ["Budget", `Spent (${r.budget.currency})`, major(r.budget.actualCents)], ["Budget", `Remaining (${r.budget.currency})`, major(r.budget.remainingCents)]);
    for (const c of r.budget.overCategories) rows.push(["Budget", `Over budget: ${c.name}`, major(c.overByCents)]);
  }
  if (r.post) {
    rows.push(["Post-production", "Items", r.post.total], ["Post-production", "Awaiting review", r.post.awaitingReview], ["Post-production", "Overdue", r.post.overdue], ["Post-production", "Open review notes", r.post.openNotes]);
  }
  if (r.team) rows.push(["Team", "Cast and crew", r.team.people], ["Team", "Locations", r.team.locations], ["Team", "Locations booked", r.team.locationsBooked], ["Team", "Locations needing a permit", r.team.locationsNeedingPermit]);
  return ["Section,Measure,Value", ...rows.map((x) => x.map(cell).join(","))].join("\r\n") + "\r\n";
}
