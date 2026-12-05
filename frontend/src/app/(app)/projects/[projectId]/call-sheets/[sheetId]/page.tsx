import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveOrganization } from "@/lib/backend/session";
import { AppError } from "@/server/errors";
import { getCallSheet } from "@/lib/backend/callsheets";
import { listPeople, listFiles } from "@/lib/backend/production";
import { CallSheetDocument } from "@/modules/callsheets/ui/call-sheet-document";
import { CallSheetWorkspace } from "@/modules/callsheets/ui/call-sheet-workspace";
import { ConfirmBar } from "@/modules/callsheets/ui/call-sheet-parts";
import { Banner } from "@/components/feedback/banner";
import styles from "@/modules/callsheets/ui/callsheet.module.css";

export const metadata = { title: "Call Sheet · StudioFrame" };

async function Content({ params }: { params: Promise<{ projectId: string; sheetId: string }> }) {
  const { projectId, sheetId } = await params;
  await requireActiveOrganization();
  let sheet, people, docs;
  try {
    sheet = await getCallSheet(projectId, sheetId);
    if (sheet.canEdit) {
      [people, docs] = await Promise.all([
        listPeople(projectId).then((r) => r.people),
        listFiles(projectId, "document").then((r) => r.files.filter((f) => f.visibility === "team").map((f) => ({ id: f.id, title: f.title }))),
      ]);
    }
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  return (
    <>
      <p className={styles.noprint}>
        <Link href={`/projects/${projectId}/call-sheets`}>← All call sheets</Link>
      </p>
      {sheet.canEdit ? (
        <CallSheetWorkspace key={sheet.version} sheet={sheet} people={people ?? []} documents={docs ?? []} />
      ) : (
        <>
          {sheet.outdated.is && <Banner tone="warning">The schedule for this day has changed since this call sheet was sent. Check with the production office.</Banner>}
          <div className={styles.noprint} style={{ marginBottom: "var(--space-4)" }}>
            <a href={`/api/projects/${projectId}/call-sheets/${sheet.id}/pdf`}>Download PDF</a>
          </div>
          <CallSheetDocument sheet={sheet} />
          {sheet.mine && <ConfirmBar status={sheet.mine.status} ackPath={`/projects/${projectId}/call-sheets/${sheet.id}/acknowledge`} />}
        </>
      )}
    </>
  );
}

export default function Page({ params }: { params: Promise<{ projectId: string; sheetId: string }> }) {
  return (
    <Suspense>
      <Content params={params} />
    </Suspense>
  );
}
