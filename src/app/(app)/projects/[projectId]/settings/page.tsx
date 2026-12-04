import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { Banner } from "@/components/feedback/banner";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { roleHas } from "@/server/permissions/defaults";
import { AppError } from "@/server/errors";
import { getProject } from "@/modules/projects/service";
import { ArchiveButton, CoverEditor, DeleteProjectButton, ProjectForm } from "@/modules/projects/ui/forms";
import styles from "@/modules/projects/ui/projects.module.css";

export const metadata = { title: "Project settings · StudioFrame" };

async function Settings({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project;
  try {
    project = await getProject(user.id, org.id, projectId);
  } catch (e) {
    if (e instanceof AppError && e.code === "not_found") notFound();
    throw e;
  }
  const canEdit = roleHas(org.role, "project:update") && !project.archived;
  const canArchive = roleHas(org.role, "project:archive");
  const canDelete = roleHas(org.role, "project:delete");

  return (
    <>
      <PageHeader title="Project settings" description={project.title} />
      <div className={styles.page}>
        {project.archived && <Banner tone="warning">This project is archived. Restore it below to edit.</Banner>}
        {!roleHas(org.role, "project:update") && <Banner>You can view these details but not change them.</Banner>}
        <section className={styles.section} aria-labelledby="cover">
          <h2 id="cover">Cover image</h2>
          <CoverEditor projectId={project.id} coverAssetId={project.coverAssetId} canEdit={canEdit} />
        </section>
        {canEdit && (
          <section className={styles.section} aria-labelledby="details">
            <h2 id="details">Details</h2>
            <ProjectForm project={project} />
          </section>
        )}
        {(canArchive || canDelete) && (
          <section className={styles.section} aria-labelledby="manage">
            <h2 id="manage">Archive or delete</h2>
            <p className={styles.muted}>Archiving hides the project from the active list and makes it read-only. Deleting is permanent.</p>
            {canArchive && <ArchiveButton projectId={project.id} archived={project.archived} />}
            {canDelete && (
              <div>
                <DeleteProjectButton projectId={project.id} title={project.title} />
              </div>
            )}
          </section>
        )}
      </div>
    </>
  );
}

export default function ProjectSettingsPage({ params }: { params: Promise<{ projectId: string }> }) {
  return (
    <Suspense>
      <Settings params={params} />
    </Suspense>
  );
}
