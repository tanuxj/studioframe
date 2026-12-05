import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { AppError } from "@/server/errors";
import { getProject } from "@/modules/projects/service";
import { getSchedule } from "@/modules/schedule/service";
import { sheetRows } from "@/modules/schedule/export";
import { breakLabel, dayKindLabel, formatEighths, formatMinutes } from "@/modules/schedule/model";
import { fmtDate } from "@/modules/schedule/ui/format";
import { PrintButton } from "@/modules/storyboards/ui/print-button";
import styles from "@/modules/schedule/ui/schedule.module.css";

export const metadata = { title: "Print stripboard · StudioFrame" };

async function Sheet({ params }: { params: Promise<{ projectId: string; scheduleId: string }> }) {
  const { projectId, scheduleId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project, view;
  try {
    [project, view] = await Promise.all([getProject(user.id, org.id, projectId), getSchedule(user.id, org.id, projectId, scheduleId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  const rows = sheetRows(view);
  return (
    <div className={styles.sheet}>
      <div className={styles.noPrint}>
        <PrintButton />
        <Link href={`/projects/${projectId}/stripboard/${scheduleId}`}>Back to the stripboard</Link>
        <span className={styles.muted}>Choose “Save as PDF” as the printer to get a PDF file.</span>
      </div>
      <h1>{view.title}</h1>
      <p className={styles.sheetMeta}>
        {project.title} · {view.days.length} day{view.days.length === 1 ? "" : "s"} · {view.strips.filter((s) => s.kind === "scene").length} of {view.scenes.length} scenes scheduled
      </p>
      {rows.length === 0 && <p>No days have been added yet.</p>}
      {rows.map((r) => (
        <section key={r.day.id} className={styles.sheetDay}>
          <h2>
            {r.day.label}
            {r.day.kind !== "shoot" ? ` · ${dayKindLabel(r.day.kind)}` : ""}
            {r.day.date ? ` · ${fmtDate(r.day.date)}` : ""}
            {r.day.callTime ? ` · Call ${r.day.callTime}` : ""}
            {r.day.kind === "shoot" ? ` · ${formatMinutes(r.minutes)} planned` : ""}
          </h2>
          {r.day.notes && <p>{r.day.notes}</p>}
          {r.strips.length > 0 && (
            <table className={styles.sheetTable} data-testid="sheet-table">
              <thead>
                <tr>
                  <th>Sc.</th>
                  <th>Heading</th>
                  <th>Pages</th>
                  <th>Cast</th>
                  <th>Needs</th>
                  <th>Time</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {r.strips.map(({ strip, scene }) => (
                  <tr key={strip.id} className={strip.kind === "scene" ? styles[scene?.look ?? "other"] : styles[strip.kind]}>
                    <td>{scene ? (scene.number ?? scene.index) : ""}</td>
                    <td>{strip.kind === "scene" ? (scene?.heading ?? "(deleted from script)") : `${breakLabel(strip.kind)}${strip.label ? `: ${strip.label}` : ""}`}</td>
                    <td>{scene ? formatEighths(scene.eighths) : ""}</td>
                    <td>{scene?.cast.map((c) => c.name).join(", ")}</td>
                    <td>{scene?.requirements.join(", ")}</td>
                    <td>{formatMinutes(strip.minutes)}</td>
                    <td>{strip.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ))}
    </div>
  );
}

export default function PrintPage({ params }: { params: Promise<{ projectId: string; scheduleId: string }> }) {
  return (
    <Suspense>
      <Sheet params={params} />
    </Suspense>
  );
}
