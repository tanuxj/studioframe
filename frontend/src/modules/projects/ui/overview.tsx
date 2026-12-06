import type { ReactNode } from "react";
import Link from "next/link";
import { Activity as ActivityIcon, CalendarPlus, CircleCheck, Circle, ListChecks, Pencil } from "lucide-react";
import { formatDate, formatDateTime } from "@/lib/formatters/date";
import { describeAudit } from "@/modules/organizations/audit-format";
import type { ProjectReport } from "@/modules/reports/service";
import type { CallSheetSummary } from "@/modules/callsheets/service";
import type { MyTaskView } from "@/modules/tasks/service";
import type { ProjectActivity, ProjectView } from "@/modules/projects/service";
import { projectTypeLabel } from "@/modules/projects/types";
import styles from "./overview.module.css";

const pct = (done: number, total: number) => (total > 0 ? Math.min(100, Math.round((done / total) * 100)) : null);
const day = (s: string) => formatDate(new Date(s + "T00:00:00Z"));
const initialsOf = (name: string | null) =>
  (name ?? "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";

function Section({ id, title, action, children }: { id: string; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={styles.section}>
      <div className={styles.sectionHead}>
        <h2 id={id}>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className={styles.empty}>
      <span className={styles.emptyIcon}>{icon}</span>
      <div>
        <p className={styles.emptyTitle}>{title}</p>
        <p className={styles.muted}>{text}</p>
        {action && <div className={styles.emptyAction}>{action}</div>}
      </div>
    </div>
  );
}

/** Compact progress strip: the numbers come from the project report; a stat is left out when the viewer cannot see its source. */
export function ProgressStrip({ projectId, report }: { projectId: string; report: ProjectReport | null }) {
  type Stat = { key: string; label: string; value: number; total: number | null; sub: string; href: string; warn?: boolean };
  const stats: Stat[] = [];
  if (report?.schedule) stats.push({ key: "scheduled", label: "Scenes scheduled", value: report.schedule.scenesScheduled, total: report.schedule.scenesTotal > 0 ? report.schedule.scenesTotal : null, sub: `${report.schedule.shootDays} shoot day${report.schedule.shootDays === 1 ? "" : "s"}`, href: "/schedule" });
  if (report?.shooting && report.schedule) stats.push({ key: "logged", label: "Scenes logged", value: report.shooting.scenesLogged, total: report.schedule.scenesScheduled, sub: `${report.shooting.scenesShot} shot`, href: "/on-set" });
  if (report?.tasks) {
    const total = report.tasks.todo + report.tasks.inProgress + report.tasks.done;
    stats.push({ key: "tasks", label: "Tasks completed", value: report.tasks.done, total, sub: report.tasks.overdue ? `${report.tasks.overdue} overdue` : `${report.tasks.inProgress} in progress`, href: "/tasks", warn: report.tasks.overdue > 0 });
  }
  if (stats.length === 0) return null;
  return (
    <section aria-label="Progress" className={styles.stats}>
      {stats.map((s) => {
        const p = s.total === null ? null : pct(s.value, s.total);
        return (
          <Link key={s.key} href={`/projects/${projectId}${s.href}`} className={styles.stat}>
            <span className={styles.statLabel}>{s.label}</span>
            <span className={styles.statValue}>
              {s.value}
              {s.total !== null && <span className={styles.statTotal}> / {s.total}</span>}
            </span>
            {p !== null && (
              <span className={styles.bar} role="img" aria-label={`${p} percent`}>
                <i style={{ width: `${p}%` }} />
              </span>
            )}
            <span className={cx(styles.statSub, s.warn && styles.warn)}>{p !== null ? `${p}% complete · ${s.sub}` : s.sub}</span>
          </Link>
        );
      })}
    </section>
  );
}

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

export function UpcomingShootDays({ projectId, sheets, startDate, endDate }: { projectId: string; sheets: CallSheetSummary[] | null; startDate?: string | null; endDate?: string | null }) {
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = (sheets ?? [])
    .filter((s) => s.shootDate && s.shootDate >= today)
    .sort((a, b) => (a.shootDate! < b.shootDate! ? -1 : 1))
    .slice(0, 4);
  const milestones = [startDate ? { label: "Project starts", date: startDate } : null, endDate ? { label: "Project wraps", date: endDate } : null].filter((m): m is { label: string; date: string } => !!m && m.date >= today);
  return (
    <Section id="ov-days" title="Upcoming shoot days" action={<Link href={`/projects/${projectId}/call-sheets`}>Call sheets</Link>}>
      {upcoming.length === 0 ? (
        <Empty
          icon={<CalendarPlus size={18} strokeWidth={1.75} />}
          title="No upcoming shoot days"
          text="Shoot days with a call sheet appear here."
          action={<Link href={`/projects/${projectId}/schedule`}>Schedule a shoot day</Link>}
        />
      ) : (
        <ul className={styles.rows}>
          {upcoming.map((s) => {
            const d = new Date(s.shootDate! + "T00:00:00Z");
            return (
              <li key={s.id} className={styles.dayRow}>
                <span className={styles.dateChip} aria-hidden="true">
                  <b>{d.getUTCDate()}</b>
                  {d.toLocaleString("en", { month: "short", timeZone: "UTC" })}
                </span>
                <div className={styles.grow}>
                  <Link href={`/projects/${projectId}/call-sheets/${s.id}`} className={styles.rowTitle}>
                    {s.dayNumber ? `Day ${s.dayNumber}` : s.title}
                  </Link>
                  <span className={styles.muted}>
                    {day(s.shootDate!)}
                    {s.generalCall ? ` · call ${s.generalCall}` : ""}
                    {s.locations.length ? ` · ${s.locations.slice(0, 2).join(", ")}${s.locations.length > 2 ? ` +${s.locations.length - 2}` : ""}` : ""}
                    {s.status === "published" && s.counts.sent > 0 ? ` · ${s.counts.acknowledged} of ${s.counts.sent} acknowledged` : ""}
                  </span>
                </div>
                <span className={cx(styles.chip, s.status === "published" ? styles.chipOk : styles.chipMuted, s.outdated && styles.chipWarn)}>{s.outdated ? "Needs update" : s.status === "published" ? "Published" : "Draft"}</span>
              </li>
            );
          })}
        </ul>
      )}
      {milestones.length > 0 && (
        <p className={styles.muted} data-testid="project-dates">
          {milestones.map((m) => `${m.label} ${day(m.date)}`).join(" · ")}
        </p>
      )}
    </Section>
  );
}

const PRIORITY: Record<string, string> = { urgent: "Urgent", high: "High", medium: "Medium", low: "Low" };

export function MyTasks({ projectId, tasks }: { projectId: string; tasks: MyTaskView[] | null }) {
  const today = new Date().toISOString().slice(0, 10);
  const list = [...(tasks ?? [])].sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || (a.dueDate ?? "9999") .localeCompare(b.dueDate ?? "9999")).slice(0, 6);
  return (
    <Section id="ov-tasks" title="My tasks" action={<Link href={`/projects/${projectId}/tasks`}>All tasks</Link>}>
      {list.length === 0 ? (
        <Empty icon={<ListChecks size={18} strokeWidth={1.75} />} title="Nothing assigned to you" text="Tasks assigned to you in this project show up here." action={<Link href={`/projects/${projectId}/tasks`}>Open the task board</Link>} />
      ) : (
        <ul className={styles.rows}>
          {list.map((t) => {
            const done = t.status === "done";
            const overdue = !done && !!t.dueDate && t.dueDate < today;
            return (
              <li key={t.id} className={styles.taskRow}>
                <span className={done ? styles.doneIcon : styles.openIcon} aria-label={done ? "Done" : "Open"}>
                  {done ? <CircleCheck size={18} strokeWidth={1.75} /> : <Circle size={18} strokeWidth={1.75} />}
                </span>
                <div className={styles.grow}>
                  <Link href={`/projects/${projectId}/tasks`} className={cx(styles.rowTitle, done && styles.struck)}>
                    {t.title}
                  </Link>
                  <span className={cx(styles.muted, overdue && styles.warn)}>
                    {t.dueDate ? `${overdue ? "Overdue · " : "Due "}${day(t.dueDate)}` : "No due date"}
                    {t.assignees.length > 0 ? ` · ${t.assignees.map((a) => a.name).join(", ")}` : ""}
                  </span>
                </div>
                <span className={cx(styles.chip, styles.chipMuted)}>{PRIORITY[t.priority] ?? t.priority}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

export function ProjectDetails({ project, workspaceLabel }: { project: ProjectView; workspaceLabel: string }) {
  const dates = project.startDate || project.endDate ? [project.startDate && day(project.startDate), project.endDate && day(project.endDate)].filter(Boolean).join(" to ") : null;
  const facts: [string, string | null][] = [
    ["Type", projectTypeLabel(project.type)],
    ["Writing workspace", workspaceLabel],
    ["Genre", project.genre],
    ["Format", project.format],
    ["Platform", project.platform],
    ["Production company", project.productionCompany],
    ["Client or brand", project.clientBrand],
    ["Dates", dates],
  ];
  return (
    <Section
      id="details"
      title="Details"
      action={
        !project.archived && (
          <Link href={`/projects/${project.id}/settings`} className={styles.editLink}>
            <Pencil size={14} strokeWidth={1.75} aria-hidden="true" /> Edit
          </Link>
        )
      }
    >
      <dl className={styles.facts}>
        {facts
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        <div>
          <dt>Treatment, pitch, research</dt>
          <dd>
            <Link href={`/projects/${project.id}/development`}>Open Development</Link>
          </dd>
        </div>
      </dl>
      {project.logline && (
        <div className={styles.prose}>
          <h3>Logline</h3>
          <p>{project.logline}</p>
        </div>
      )}
      {project.synopsis && (
        <div className={styles.prose}>
          <h3>Description</h3>
          <p style={{ whiteSpace: "pre-wrap" }}>{project.synopsis}</p>
        </div>
      )}
    </Section>
  );
}

export function ActivityTimeline({ activity }: { activity: ProjectActivity[] }) {
  return (
    <Section id="activity" title="Recent activity">
      {activity.length === 0 ? (
        <Empty icon={<ActivityIcon size={18} strokeWidth={1.75} />} title="No activity yet" text="Changes to this project will be listed here." />
      ) : (
        <ol className={styles.timeline}>
          {activity.slice(0, 8).map((a) => (
            <li key={a.id}>
              <span className={styles.avatar} aria-hidden="true">
                {initialsOf(a.actorName)}
              </span>
              <div>
                <p>
                  <strong>{a.actorName ?? "Someone"}</strong> {describeAudit(a)}
                </p>
                <time className={styles.muted} dateTime={new Date(a.createdAt).toISOString()}>
                  {formatDateTime(a.createdAt)}
                </time>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}
