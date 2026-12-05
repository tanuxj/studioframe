import Link from "next/link";
import { formatDate } from "@/lib/formatters/date";
import { stageAccent } from "@/components/navigation/nav-config";
import type { ProjectReport } from "@/modules/reports/service";
import type { CallSheetSummary } from "@/modules/callsheets/service";
import type { MyTaskView } from "@/modules/tasks/service";
import styles from "./overview-panels.module.css";

type Props = { projectId: string; report: ProjectReport | null; sheets: CallSheetSummary[] | null; tasks: MyTaskView[] | null };
const pct = (a: number, b: number) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);
const day = (s: string) => formatDate(new Date(s + "T00:00:00Z"));

/** Where the production stands: progress by stage, the next shoot days and the signed-in person's open tasks. */
export function OverviewPanels({ projectId, report, sheets, tasks }: Props) {
  const rows: { key: string; label: string; done: number; total: number; href: string; hint: string }[] = [];
  if (report?.schedule) rows.push({ key: "plan", label: "Plan: scenes scheduled", done: report.schedule.scenesScheduled, total: report.schedule.scenesScheduled, href: "/schedule", hint: `${report.schedule.shootDays} shoot day${report.schedule.shootDays === 1 ? "" : "s"}` });
  if (report?.shooting && report.schedule) rows.push({ key: "shoot", label: "Shoot: scenes logged", done: report.shooting.scenesLogged, total: report.schedule.scenesScheduled, href: "/on-set", hint: `${report.shooting.scenesShot} shot` });
  if (report?.tasks) {
    const total = report.tasks.todo + report.tasks.inProgress + report.tasks.done;
    rows.push({ key: "write", label: "Tasks done", done: report.tasks.done, total, href: "/tasks", hint: report.tasks.overdue ? `${report.tasks.overdue} overdue` : `${total} in all` });
  }
  if (report?.post && report.post.total > 0) rows.push({ key: "post", label: "Post: approved or delivered", done: (report.post.byStatus.approved ?? 0) + (report.post.byStatus.delivered ?? 0), total: report.post.total, href: "/post", hint: `${report.post.awaitingReview} awaiting review` });

  const today = new Date().toISOString().slice(0, 10);
  const upcoming = (sheets ?? []).filter((s) => s.shootDate && s.shootDate >= today && s.status === "published").sort((a, b) => (a.shootDate! < b.shootDate! ? -1 : 1)).slice(0, 4);
  const mine = (tasks ?? []).filter((t) => t.status !== "done").slice(0, 5);

  return (
    <div className={styles.grid}>
      <section aria-labelledby="ov-progress" className={styles.card}>
        <h2 id="ov-progress">Progress</h2>
        {rows.length === 0 ? (
          <p className={styles.muted}>Nothing to measure yet. Schedule scenes and add tasks to see progress here.</p>
        ) : (
          <ul className={styles.bars}>
            {rows.map((r) => (
              <li key={r.key}>
                <div className={styles.rowHead}>
                  <Link href={`/projects/${projectId}${r.href}`}>{r.label}</Link>
                  <span>
                    {r.done} / {r.total}
                  </span>
                </div>
                <div className={styles.bar} role="img" aria-label={`${pct(r.done, r.total)} percent`}>
                  <i style={{ width: `${pct(r.done, r.total)}%`, background: stageAccent(r.key) }} />
                </div>
                <small className={styles.muted}>{r.hint}</small>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="ov-days" className={styles.card}>
        <h2 id="ov-days">Upcoming shoot days</h2>
        {upcoming.length === 0 ? (
          <p className={styles.muted}>No published call sheets for upcoming days. <Link href={`/projects/${projectId}/call-sheets`}>Open call sheets</Link></p>
        ) : (
          <ul className={styles.list}>
            {upcoming.map((s) => (
              <li key={s.id}>
                <Link href={`/projects/${projectId}/call-sheets/${s.id}`}>
                  <strong>{s.dayNumber ? `Day ${s.dayNumber}` : s.title}</strong>
                </Link>
                <span className={styles.muted}>
                  {day(s.shootDate!)}
                  {s.generalCall ? ` · call ${s.generalCall}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="ov-tasks" className={styles.card}>
        <h2 id="ov-tasks">My tasks</h2>
        {mine.length === 0 ? (
          <p className={styles.muted}>Nothing assigned to you.</p>
        ) : (
          <ul className={styles.list}>
            {mine.map((t) => (
              <li key={t.id}>
                <Link href={`/projects/${projectId}/tasks`}>
                  <strong>{t.title}</strong>
                </Link>
                <span className={styles.muted}>{t.dueDate ? `Due ${day(t.dueDate)}` : "No due date"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
