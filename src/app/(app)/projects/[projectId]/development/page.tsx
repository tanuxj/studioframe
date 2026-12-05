import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { roleHas } from "@/server/permissions/defaults";
import { AppError } from "@/server/errors";
import { formatDateTime } from "@/lib/formatters/date";
import { getProject } from "@/modules/projects/service";
import { listScripts } from "@/modules/scripts/service";
import { DOC_TYPES } from "@/modules/scripts/document/model";
import { CreateDocumentForm } from "@/modules/scripts/document/ui/create-form";
import styles from "@/modules/scripts/document/ui/document.module.css";

export const metadata = { title: "Development · StudioFrame" };

async function Documents({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project, all;
  try {
    [project, all] = await Promise.all([getProject(user.id, org.id, projectId), listScripts(user.id, org.id, projectId)]);
  } catch (e) {
    if (e instanceof AppError && e.code === "not_found") notFound();
    throw e;
  }
  const docs = all.filter((s) => s.kind === "document");
  const canCreate = roleHas(org.role, "script:edit") && !project.archived;

  return (
    <>
      <PageHeader title="Development" description={`${project.title}: logline, synopsis, treatment, pitch, notes and research.`} />
      {docs.length === 0 ? (
        <EmptyState
          title="No development documents yet"
          description={canCreate ? "Start with a logline or a treatment. Each type comes with an outline to fill in." : "Nothing has been written here yet."}
          action={canCreate ? <CreateDocumentForm projectId={projectId} /> : undefined}
        />
      ) : (
        <div className={styles.groups}>
          {DOC_TYPES.map((t) => {
            const list = docs.filter((d) => d.docType === t.key);
            if (list.length === 0) return null;
            return (
              <section key={t.key} className={styles.group} aria-label={t.label}>
                <h2>{t.label}</h2>
                <ul className={styles.docList}>
                  {list.map((d) => (
                    <li key={d.id}>
                      <Link href={`/projects/${projectId}/development/${d.id}`}>{d.title}</Link>
                      <span className={styles.muted}>
                        updated {formatDateTime(d.updatedAt)}
                        {d.locked ? " · locked" : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          {canCreate && (
            <section className={styles.group} aria-label="New document">
              <h2>New document</h2>
              <CreateDocumentForm projectId={projectId} defaultType="notes" />
            </section>
          )}
        </div>
      )}
    </>
  );
}

export default function DevelopmentPage({ params }: { params: Promise<{ projectId: string }> }) {
  return (
    <Suspense>
      <Documents params={params} />
    </Suspense>
  );
}
