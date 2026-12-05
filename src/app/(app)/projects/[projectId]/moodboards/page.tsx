import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { roleHas } from "@/server/permissions/defaults";
import { AppError } from "@/server/errors";
import { formatDateTime } from "@/lib/formatters/date";
import { getProject } from "@/modules/projects/service";
import { listMoodboards } from "@/modules/moodboards/service";
import { CreateMoodboardForm } from "@/modules/moodboards/ui/create-form";
import styles from "@/modules/moodboards/ui/moodboard.module.css";

export const metadata = { title: "Moodboards · StudioFrame" };

async function Moodboards({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project, boards;
  try {
    [project, boards] = await Promise.all([getProject(user.id, org.id, projectId), listMoodboards(user.id, org.id, projectId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  const canCreate = roleHas(org.role, "moodboard:edit") && !project.archived;
  if (boards.length === 1) redirect(`/projects/${projectId}/moodboards/${boards[0].id}`);

  return (
    <>
      <PageHeader title="Moodboards" description={project.title} />
      {boards.length === 0 ? (
        <EmptyState
          title="No moodboard yet"
          description={canCreate ? "Collect reference images, colour palettes and notes for the look of the film." : "Nothing has been shared with you here yet."}
          action={canCreate ? <CreateMoodboardForm projectId={projectId} /> : undefined}
        />
      ) : (
        <>
          <ul className={styles.list}>
            {boards.map((b) => (
              <li key={b.id}>
                <Link href={`/projects/${projectId}/moodboards/${b.id}`}>{b.title}</Link>{" "}
                <span className={styles.muted}>
                  · {b.itemCount} item{b.itemCount === 1 ? "" : "s"} · {b.visibility === "project" ? "whole project" : "selected people"} · updated {formatDateTime(b.updatedAt)}
                </span>
              </li>
            ))}
          </ul>
          {canCreate && <CreateMoodboardForm projectId={projectId} label="Add another moodboard" />}
        </>
      )}
    </>
  );
}

export default function MoodboardsPage({ params }: { params: Promise<{ projectId: string }> }) {
  return (
    <Suspense>
      <Moodboards params={params} />
    </Suspense>
  );
}
