import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { roleHas } from "@/server/permissions/defaults";
import { AppError } from "@/server/errors";
import { formatDateTime } from "@/lib/formatters/date";
import { getProject } from "@/lib/backend/projects";
import { listStoryboards } from "@/lib/backend/storyboards";
import { CreateStoryboardForm } from "@/modules/storyboards/ui/create-form";
import styles from "@/modules/storyboards/ui/storyboard.module.css";

export const metadata = { title: "Storyboards · StudioFrame" };

async function Storyboards({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { org } = await requireActiveOrganization();
  let project, boards;
  try {
    [project, boards] = await Promise.all([getProject(projectId), listStoryboards(projectId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  const canCreate = roleHas(org.role, "storyboard:edit") && !project.archived;
  if (boards.length === 1) redirect(`/projects/${projectId}/storyboards/${boards[0].id}`);

  return (
    <>
      <PageHeader title="Storyboards" description={project.title} />
      {boards.length === 0 ? (
        <EmptyState
          title="No storyboard yet"
          description={canCreate ? "Draw your shots frame by frame, link them to scenes and print or export them." : "Nothing has been drawn here yet."}
          action={canCreate ? <CreateStoryboardForm projectId={projectId} /> : undefined}
        />
      ) : (
        <>
          <ul className={styles.list}>
            {boards.map((b) => (
              <li key={b.id}>
                <Link href={`/projects/${projectId}/storyboards/${b.id}`}>{b.title}</Link>{" "}
                <span style={{ color: "var(--color-text-muted)" }}>
                  · {b.frameCount} frame{b.frameCount === 1 ? "" : "s"} · {b.aspect} · updated {formatDateTime(b.updatedAt)}
                </span>
              </li>
            ))}
          </ul>
          {canCreate && <CreateStoryboardForm projectId={projectId} label="Add another storyboard" />}
        </>
      )}
    </>
  );
}

export default function StoryboardsPage({ params }: { params: Promise<{ projectId: string }> }) {
  return (
    <Suspense>
      <Storyboards params={params} />
    </Suspense>
  );
}
