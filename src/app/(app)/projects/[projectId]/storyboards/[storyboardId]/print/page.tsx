import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { AppError } from "@/server/errors";
import { getProject } from "@/modules/projects/service";
import { getStoryboard } from "@/modules/storyboards/service";
import { PrintButton } from "@/modules/storyboards/ui/print-button";
import { FrameThumb } from "@/modules/storyboards/ui/storyboard-editor";
import styles from "@/modules/storyboards/ui/storyboard.module.css";

export const metadata = { title: "Print storyboard · StudioFrame" };

async function Print({ params }: { params: Promise<{ projectId: string; storyboardId: string }> }) {
  const { projectId, storyboardId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project, board;
  try {
    [project, board] = await Promise.all([getProject(user.id, org.id, projectId), getStoryboard(user.id, org.id, projectId, storyboardId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  let n = 0;
  return (
    <div className={styles.printPage}>
      <div className={styles.noPrint} style={{ display: "flex", gap: "var(--space-3)", alignItems: "center", marginBottom: "var(--space-4)" }}>
        <PrintButton />
        <span style={{ color: "var(--color-text-muted)" }}>Choose “Save as PDF” as the printer to get a PDF file.</span>
      </div>
      <h1>{board.title}</h1>
      <p style={{ color: "var(--color-text-muted)" }}>
        {project.title} · {board.aspect}
      </p>
      {board.sequences.map((s) => (
        <section key={s.id}>
          <h2 className={styles.printSeq}>{s.title}</h2>
          <div className={styles.printGrid}>
            {board.frames
              .filter((f) => f.sequenceId === s.id)
              .sort((a, b) => a.position - b.position)
              .map((f) => {
                n++;
                return (
                  <figure key={f.id} className={styles.printFrame} style={{ margin: 0 }}>
                    <FrameThumb doc={f.drawing} />
                    <figcaption className={styles.printCaption}>
                      <strong>{n}.</strong> {f.description}
                      {f.shotNote ? `\nCamera: ${f.shotNote}` : ""}
                    </figcaption>
                  </figure>
                );
              })}
          </div>
        </section>
      ))}
    </div>
  );
}

export default function PrintPage({ params }: { params: Promise<{ projectId: string; storyboardId: string }> }) {
  return (
    <Suspense>
      <Print params={params} />
    </Suspense>
  );
}
