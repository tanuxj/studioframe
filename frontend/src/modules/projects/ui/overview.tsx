import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  CircleCheck,
  Circle,
  ListChecks,
  Pencil,
} from "lucide-react";
import { formatDate } from "@/lib/formatters/date";
import type { ProjectReport } from "@/modules/reports/service";
import type { CallSheetSummary } from "@/modules/callsheets/service";
import type { MyTaskView } from "@/modules/tasks/service";
import type { ProjectView } from "@/modules/projects/service";
import { projectTypeLabel } from "@/modules/projects/types";
import { ProjectDetailsPanel } from "./project-details-panel";
import styles from "./overview.module.css";

const pct = (done: number, total: number) =>
  total > 0 ? Math.min(100, Math.round((done / total) * 100)) : null;
const day = (date: string) => formatDate(new Date(date + "T00:00:00Z"));
const cx = (...classes: (string | false | undefined)[]) =>
  classes.filter(Boolean).join(" ");

function Section({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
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

function Empty({
  icon,
  title,
  text,
  action,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className={styles.empty}>
      <span className={styles.emptyIcon} aria-hidden="true">
        {icon}
      </span>
      <div>
        <p className={styles.emptyTitle}>{title}</p>
        <p className={styles.muted}>{text}</p>
        {action && <div className={styles.emptyAction}>{action}</div>}
      </div>
    </div>
  );
}

/** Counts retain their existing permission-filtered report sources. */
export function ProgressStrip({
  projectId,
  report,
}: {
  projectId: string;
  report: ProjectReport | null;
}) {
  type Stat = {
    key: string;
    label: string;
    value: number;
    total: number;
    sub: string;
    href: string;
    warn?: boolean;
  };
  const stats: Stat[] = [];
  if (report?.schedule) {
    const s = report.schedule;
    stats.push({
      key: "scheduled",
      label: "Scenes scheduled",
      value: s.scenesScheduled,
      total: s.scenesTotal,
      sub: s.scenesTotal
        ? `${s.shootDays} shoot day${s.shootDays === 1 ? "" : "s"}`
        : "No scenes to schedule yet",
      href: "/schedule",
    });
  }
  if (report?.shooting && report.schedule) {
    const s = report.shooting;
    stats.push({
      key: "logged",
      label: "Scenes logged",
      value: s.scenesLogged,
      total: report.schedule.scenesScheduled,
      sub: s.scenesLogged ? `${s.scenesShot} shot` : "No scenes logged yet",
      href: "/on-set",
    });
  }
  if (report?.tasks) {
    const t = report.tasks,
      total = t.todo + t.inProgress + t.done;
    stats.push({
      key: "tasks",
      label: "Tasks completed",
      value: t.done,
      total,
      sub: t.overdue
        ? `${t.overdue} overdue`
        : total
          ? `${t.inProgress} in progress`
          : "No tasks yet",
      href: "/tasks",
      warn: t.overdue > 0,
    });
  }
  if (!stats.length) return null;
  return (
    <section
      aria-label="Production progress"
      className={styles.stats}
      style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}
    >
      {stats.map((stat) => {
        const progress = pct(stat.value, stat.total);
        return (
          <Link
            key={stat.key}
            href={`/projects/${projectId}${stat.href}`}
            className={styles.stat}
          >
            <span className={styles.statLabel}>
              {stat.label}
              <ArrowUpRight size={13} aria-hidden="true" />
            </span>
            <span className={styles.statValue}>
              {stat.value}
              <span className={styles.statTotal}>/ {stat.total}</span>
              <span className={styles.meter}>
                {progress !== null ? (
                  <>
                    <span
                      className={styles.bar}
                      role="progressbar"
                      aria-label={stat.label}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={progress}
                    >
                      <i style={{ width: `${progress}%` }} />
                    </span>
                    <small>{progress}%</small>
                  </>
                ) : (
                  <span className={styles.bar} aria-hidden="true" />
                )}
              </span>
            </span>
            <span className={cx(styles.statSub, stat.warn && styles.warn)}>
              {stat.warn && <span className={styles.warningDot} />}
              {stat.sub}
            </span>
          </Link>
        );
      })}
    </section>
  );
}

export function UpcomingShootDays({
  projectId,
  sheets,
  startDate,
  endDate,
  scheduledDays,
  archived = false,
}: {
  projectId: string;
  sheets: CallSheetSummary[] | null;
  startDate?: string | null;
  endDate?: string | null;
  scheduledDays?: number;
  archived?: boolean;
}) {
  if (sheets === null) return null;
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = sheets
    .filter((sheet) => sheet.shootDate && sheet.shootDate >= today)
    .sort((a, b) => a.shootDate!.localeCompare(b.shootDate!))
    .slice(0, 4);
  const milestones = [
    startDate ? { label: "Starts", date: startDate } : null,
    endDate ? { label: "Wraps", date: endDate } : null,
  ].filter((m): m is { label: string; date: string } => !!m && m.date >= today);
  const scheduled = (scheduledDays ?? 0) > 0;
  return (
    <Section
      id="ov-days"
      title="Upcoming shoot days"
      action={
        <Link href={`/projects/${projectId}/call-sheets`}>
          Call sheets <ArrowUpRight size={12} />
        </Link>
      }
    >
      {!upcoming.length ? (
        <Empty
          icon={<CalendarDays size={17} strokeWidth={1.6} />}
          title={
            scheduled
              ? "No upcoming call sheets yet."
              : scheduledDays === 0
                ? "No shoot days scheduled yet."
                : "No upcoming shoot days."
          }
          text={
            scheduled
              ? "Add a call sheet to bring your scheduled days here."
              : "Schedule your first shoot day to start organizing production."
          }
          action={
            <Link
              href={`/projects/${projectId}${scheduled ? "/call-sheets" : "/schedule"}`}
            >
              {scheduled
                ? "Open call sheets"
                : archived
                  ? "View schedule"
                  : "Schedule a shoot day"}{" "}
              <ArrowUpRight size={12} />
            </Link>
          }
        />
      ) : (
        <ul className={styles.rows}>
          {upcoming.map((sheet) => {
            const date = new Date(sheet.shootDate! + "T00:00:00Z");
            return (
              <li key={sheet.id} className={styles.dayRow}>
                <span className={styles.dateChip} aria-hidden="true">
                  <b>{date.getUTCDate()}</b>
                  {date.toLocaleString("en", {
                    month: "short",
                    timeZone: "UTC",
                  })}
                </span>
                <div className={styles.grow}>
                  <Link
                    href={`/projects/${projectId}/call-sheets/${sheet.id}`}
                    className={styles.rowTitle}
                  >
                    {sheet.dayNumber
                      ? `Day ${sheet.dayNumber}${sheet.title && sheet.title !== `Day ${sheet.dayNumber}` ? ` · ${sheet.title}` : ""}`
                      : sheet.title}
                  </Link>
                  <span className={styles.rowMeta}>
                    {day(sheet.shootDate!)}
                    {sheet.generalCall ? ` · Call ${sheet.generalCall}` : ""}
                    {sheet.locations.length
                      ? ` · ${sheet.locations.slice(0, 2).join(", ")}${sheet.locations.length > 2 ? ` +${sheet.locations.length - 2}` : ""}`
                      : ""}
                    {sheet.status === "published" && sheet.counts.sent > 0
                      ? ` · ${sheet.counts.acknowledged}/${sheet.counts.sent} acknowledged`
                      : ""}
                  </span>
                </div>
                <span
                  className={cx(
                    styles.chip,
                    sheet.status === "published"
                      ? styles.chipOk
                      : styles.chipMuted,
                    sheet.outdated && styles.chipWarn,
                  )}
                >
                  {sheet.outdated
                    ? "Needs update"
                    : sheet.status === "published"
                      ? "Published"
                      : "Draft"}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {milestones.length > 0 && (
        <p className={styles.milestones} data-testid="project-dates">
          {milestones.map((m) => `${m.label} ${day(m.date)}`).join(" · ")}
        </p>
      )}
    </Section>
  );
}

const PRIORITY: Record<string, string> = {
  urgent: "Urgent",
  high: "High",
  normal: "Normal",
  medium: "Medium",
  low: "Low",
};
export function MyTasks({
  projectId,
  tasks,
}: {
  projectId: string;
  tasks: MyTaskView[] | null;
}) {
  if (tasks === null) return null;
  const today = new Date().toISOString().slice(0, 10);
  const list = [...tasks]
    .sort(
      (a, b) =>
        Number(a.status === "done") - Number(b.status === "done") ||
        (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"),
    )
    .slice(0, 6);
  return (
    <Section
      id="ov-tasks"
      title="My tasks"
      action={
        <Link href={`/projects/${projectId}/tasks`}>
          View all <ArrowUpRight size={12} />
        </Link>
      }
    >
      {!list.length ? (
        <Empty
          icon={<ListChecks size={17} strokeWidth={1.6} />}
          title="No tasks assigned to you."
          text="Tasks assigned to you will appear here."
          action={
            <Link href={`/projects/${projectId}/tasks`}>
              Open task board <ArrowUpRight size={12} />
            </Link>
          }
        />
      ) : (
        <ul className={styles.rows}>
          {list.map((task) => {
            const done = task.status === "done",
              overdue = !done && !!task.dueDate && task.dueDate < today;
            return (
              <li key={task.id} className={styles.taskRow}>
                <span
                  className={done ? styles.doneIcon : styles.openIcon}
                  aria-label={done ? "Done" : "Open"}
                >
                  {done ? (
                    <CircleCheck size={16} strokeWidth={1.6} />
                  ) : (
                    <Circle size={16} strokeWidth={1.6} />
                  )}
                </span>
                <div className={styles.grow}>
                  <Link
                    href={`/projects/${projectId}/tasks`}
                    className={cx(styles.rowTitle, done && styles.struck)}
                  >
                    {task.title}
                  </Link>
                  <span className={cx(styles.rowMeta, overdue && styles.warn)}>
                    {task.dueDate
                      ? `${overdue ? "Overdue · " : "Due "}${day(task.dueDate)}`
                      : "No due date"}
                    {task.assignees.length
                      ? ` · ${task.assignees.map((a) => a.name).join(", ")}`
                      : ""}
                  </span>
                </div>
                {task.priority !== "normal" && (
                  <span
                    className={cx(
                      styles.chip,
                      task.priority === "urgent" || task.priority === "high"
                        ? styles.chipWarn
                        : styles.chipMuted,
                    )}
                  >
                    {PRIORITY[task.priority] ?? task.priority}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

export function ProjectDetails({
  project,
  workspaceLabel,
}: {
  project: ProjectView;
  workspaceLabel: string;
}) {
  const dates =
    project.startDate || project.endDate
      ? [
          project.startDate && day(project.startDate),
          project.endDate && day(project.endDate),
        ]
          .filter(Boolean)
          .join(" to ")
      : null;
  const facts: [string, ReactNode][] = [
    ["Project type", projectTypeLabel(project.type)],
    ["Writing workspace", workspaceLabel],
    [
      "Development",
      <Link
        key="development"
        href={`/projects/${project.id}/development`}
        title="Treatment, pitch and research"
      >
        Open Development <ArrowUpRight size={11} />
      </Link>,
    ],
    ["Genre", project.genre],
    ["Format", project.format],
    ["Platform", project.platform],
    ["Production company", project.productionCompany],
    ["Client or brand", project.clientBrand],
    ["Dates", dates],
  ];
  const moreFacts = facts.slice(3).filter(([, value]) => value);
  return (
    <ProjectDetailsPanel
      action={
        !project.archived && (
          <Link
            href={`/projects/${project.id}/settings`}
            className={styles.editLink}
          >
            <Pencil size={12} strokeWidth={1.6} aria-hidden="true" /> Edit
          </Link>
        )
      }
    >
      <dl className={styles.facts}>
        {facts
          .slice(0, 3)
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
      {(moreFacts.length > 0 || project.logline || project.synopsis) && (
        <details className={styles.prose}>
          <summary>
            More project details <ArrowUpRight size={12} />
          </summary>
          {moreFacts.length > 0 && (
            <dl className={styles.facts}>
              {moreFacts.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {project.logline && (
            <div>
              <h3>Logline</h3>
              <p>{project.logline}</p>
            </div>
          )}
          {project.synopsis && (
            <div>
              <h3>Description</h3>
              <p>{project.synopsis}</p>
            </div>
          )}
        </details>
      )}
    </ProjectDetailsPanel>
  );
}
