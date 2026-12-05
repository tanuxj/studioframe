import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { AppError } from "@/server/errors";
import { getProject } from "@/modules/projects/service";
import { getShotList } from "@/modules/shots/service";
import { shotRows } from "@/modules/shots/export";
import { clock } from "@/modules/shots/model";
import { totalSeconds } from "@/modules/shots/view";
import { FrameThumb } from "@/modules/storyboards/ui/storyboard-editor";
import { PrintButton } from "@/modules/storyboards/ui/print-button";
import styles from "@/modules/shots/ui/shots.module.css";

export const metadata = { title: "Print shot list · StudioFrame" };

async function Sheet({ params }: { params: Promise<{ projectId: string; listId: string }> }) {
  const { projectId, listId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project, list;
  try {
    [project, list] = await Promise.all([getProject(user.id, org.id, projectId), getShotList(user.id, org.id, projectId, listId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  const rows = shotRows(list);
  return (
    <div className={styles.sheet}>
      <div className={styles.noPrint}>
        <PrintButton />
        <Link href={`/projects/${projectId}/shot-lists/${listId}`}>Back to the shot list</Link>
        <span className={styles.muted}>Choose “Save as PDF” as the printer to get a PDF file.</span>
      </div>
      <h1>{list.title}</h1>
      <p className={styles.sheetMeta}>
        {project.title} · {list.shots.length} shots · {clock(totalSeconds(list.shots)) || "0:00"} planned
      </p>
      <table className={styles.sheetTable} data-testid="sheet-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Frame</th>
            <th>Scene</th>
            <th>Description</th>
            <th>Shot</th>
            <th>Length</th>
            <th>Notes</th>
            <th>Priority</th>
            <th>Status</th>
            <th>Day</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const f = r.shot.frameId ? list.frames[r.shot.frameId] : undefined;
            const notes = [r.shot.lens && `Lens: ${r.shot.lens}`, r.shot.cameraSetup && `Setup: ${r.shot.cameraSetup}`, r.shot.framing && `Framing: ${r.shot.framing}`, r.shot.equipment && `Equipment: ${r.shot.equipment}`, r.shot.lightingNotes && `Lighting: ${r.shot.lightingNotes}`, r.shot.audioNotes && `Audio: ${r.shot.audioNotes}`, r.shot.departmentNotes && `Departments: ${r.shot.departmentNotes}`, r.plan && `Floor plan: ${r.plan}`].filter(Boolean).join("\n");
            return (
              <tr key={r.shot.id}>
                <td>{r.shot.position}</td>
                <td>{f ? <FrameThumb doc={f.drawing} /> : ""}</td>
                <td>{r.scene}</td>
                <td className={styles.sheetNotes}>{r.shot.description}</td>
                <td>{[r.size, r.angle, r.movement].filter(Boolean).join(", ")}</td>
                <td>{r.length}</td>
                <td className={styles.sheetNotes}>{notes}</td>
                <td>{r.priority}</td>
                <td>{r.status}</td>
                <td>{r.shot.shootingDay ?? ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function PrintPage({ params }: { params: Promise<{ projectId: string; listId: string }> }) {
  return (
    <Suspense>
      <Sheet params={params} />
    </Suspense>
  );
}
