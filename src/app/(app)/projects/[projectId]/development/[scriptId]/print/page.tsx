import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { AppError } from "@/server/errors";
import { getProject } from "@/modules/projects/service";
import { getScript } from "@/modules/scripts/service";
import { docTypeLabel, validateDocument } from "@/modules/scripts/document/model";
import { PrintButton } from "@/modules/storyboards/ui/print-button";
import styles from "@/modules/scripts/document/ui/document.module.css";

export const metadata = { title: "Print document · StudioFrame" };

async function Sheet({ params }: { params: Promise<{ projectId: string; scriptId: string }> }) {
  const { projectId, scriptId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project, script;
  try {
    [project, script] = await Promise.all([getProject(user.id, org.id, projectId), getScript(user.id, org.id, scriptId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  if (script.projectId !== project.id || script.kind !== "document") notFound();
  const parsed = validateDocument(script.content);
  if (!parsed.ok) notFound();
  return (
    <div className={styles.sheet}>
      <div className={styles.noPrint}>
        <PrintButton />
        <Link href={`/projects/${projectId}/development/${scriptId}`}>Back to the document</Link>
        <span className={styles.muted}>Choose “Save as PDF” as the printer to get a PDF file.</span>
      </div>
      <h1>{script.title}</h1>
      <p className={styles.sheetType}>
        {project.title} · {docTypeLabel(parsed.doc.docType)}
      </p>
      <pre className={styles.sheetBody} data-testid="sheet-body">
        {parsed.doc.body}
      </pre>
    </div>
  );
}

export default function PrintPage({ params }: { params: Promise<{ projectId: string; scriptId: string }> }) {
  return (
    <Suspense>
      <Sheet params={params} />
    </Suspense>
  );
}
