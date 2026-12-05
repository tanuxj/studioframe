import Link from "next/link";
import { formatMoney } from "@/modules/budget/model";
import type { ProjectReport } from "@/modules/reports/service";
import styles from "./reports.module.css";

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: "bad" | "ok" }) {
  return (
    <div className={`${styles.stat} ${tone === "bad" ? styles.bad : tone === "ok" ? styles.ok : ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

/** A read-only summary of the production. Sections the viewer may not see are not drawn at all. */
export function ReportView({ projectId, report: r }: { projectId: string; report: ProjectReport }) {
  const href = (p: string) => `/projects/${projectId}${p}`;
  const sections = [r.schedule, r.shooting, r.tasks, r.budget, r.post, r.team].filter(Boolean).length;
  return (
    <div>
      <div className={styles.bar}>
        <span className={styles.muted}>Updated {new Date(r.generatedAt).toLocaleString()}</span>
        {sections > 0 && (
          <a className={styles.csv} href={`/api/projects/${projectId}/report/export`}>
            Download CSV
          </a>
        )}
      </div>
      {sections === 0 && <p className={styles.muted}>There is nothing in this report that your role can see.</p>}

      {r.schedule && (
        <section className={styles.section}>
          <h2>
            <Link href={href("/schedule")}>Schedule</Link>
          </h2>
          <div className={styles.grid}>
            <Stat label="Shoot days" value={r.schedule.shootDays} />
            <Stat label="Scenes scheduled" value={r.schedule.scenesScheduled} />
            <Stat label="Published call sheets" value={r.schedule.publishedCallSheets} />
            {r.schedule.draftCallSheets > 0 && <Stat label="Draft call sheets" value={r.schedule.draftCallSheets} />}
          </div>
        </section>
      )}

      {r.shooting && (
        <section className={styles.section}>
          <h2>
            <Link href={href("/on-set")}>Shooting</Link>
          </h2>
          <div className={styles.grid}>
            <Stat label="Scenes shot" value={r.shooting.scenesShot} tone={r.shooting.scenesShot > 0 ? "ok" : undefined} />
            <Stat label="Partly shot" value={r.shooting.scenesPartial} />
            <Stat label="Skipped" value={r.shooting.scenesSkipped} />
          </div>
          {r.schedule && r.schedule.scenesScheduled > 0 && (
            <>
              <div className={styles.progress} role="img" aria-label={`${pct(r.shooting.scenesLogged, r.schedule.scenesScheduled)} percent of scheduled scenes logged`}>
                <i style={{ width: `${Math.min(100, pct(r.shooting.scenesLogged, r.schedule.scenesScheduled))}%` }} />
              </div>
              <p className={styles.muted}>
                {r.shooting.scenesLogged} of {r.schedule.scenesScheduled} scheduled scenes logged on set
              </p>
            </>
          )}
        </section>
      )}

      {r.tasks && (
        <section className={styles.section}>
          <h2>
            <Link href={href("/tasks")}>Tasks</Link>
          </h2>
          <div className={styles.grid}>
            <Stat label="To do" value={r.tasks.todo} />
            <Stat label="In progress" value={r.tasks.inProgress} />
            <Stat label="Done" value={r.tasks.done} tone={r.tasks.done > 0 ? "ok" : undefined} />
            <Stat label="Overdue" value={r.tasks.overdue} tone={r.tasks.overdue > 0 ? "bad" : undefined} />
          </div>
        </section>
      )}

      {r.budget && (
        <section className={styles.section}>
          <h2>
            <Link href={href("/budget")}>Budget</Link>
          </h2>
          <div className={styles.grid}>
            <Stat label="Planned" value={formatMoney(r.budget.plannedCents, r.budget.currency)} />
            <Stat label="Spent" value={formatMoney(r.budget.actualCents, r.budget.currency)} />
            <Stat label={r.budget.remainingCents < 0 ? "Over budget by" : "Remaining"} value={formatMoney(Math.abs(r.budget.remainingCents), r.budget.currency)} tone={r.budget.remainingCents < 0 ? "bad" : undefined} />
          </div>
          {r.budget.overCategories.length > 0 && (
            <p className={styles.warn}>
              Over budget: {r.budget.overCategories.map((c) => `${c.name} (${formatMoney(c.overByCents, r.budget!.currency)} over)`).join(", ")}
            </p>
          )}
        </section>
      )}

      {r.post && (
        <section className={styles.section}>
          <h2>
            <Link href={href("/post")}>Post-production</Link>
          </h2>
          <div className={styles.grid}>
            <Stat label="Items" value={r.post.total} />
            <Stat label="Awaiting review" value={r.post.awaitingReview} />
            <Stat label="Approved or delivered" value={(r.post.byStatus.approved ?? 0) + (r.post.byStatus.delivered ?? 0)} tone="ok" />
            <Stat label="Overdue" value={r.post.overdue} tone={r.post.overdue > 0 ? "bad" : undefined} />
            <Stat label="Open review notes" value={r.post.openNotes} />
          </div>
        </section>
      )}

      {r.team && (
        <section className={styles.section}>
          <h2>
            <Link href={href("/cast-crew")}>Team and locations</Link>
          </h2>
          <div className={styles.grid}>
            <Stat label="Cast and crew" value={r.team.people} />
            <Stat label="Locations" value={r.team.locations} />
            <Stat label="Locations booked" value={r.team.locationsBooked} />
            <Stat label="Permits to sort out" value={r.team.locationsNeedingPermit} tone={r.team.locationsNeedingPermit > 0 ? "bad" : undefined} />
          </div>
        </section>
      )}
    </div>
  );
}
