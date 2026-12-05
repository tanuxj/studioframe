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
import { listShotLists } from "@/modules/shots/service";
import { CreateShotListForm } from "@/modules/shots/ui/create-form";
import styles from "@/modules/storyboards/ui/storyboard.module.css";

export const metadata = { title: "Shot lists · StudioFrame" };

async function ShotLists({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project, lists;
  try {
    [project, lists] = await Promise.all([getProject(user.id, org.id, projectId), listShotLists(user.id, org.id, projectId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  const canCreate = roleHas(org.role, "shotlist:edit") && !project.archived;
  if (lists.length === 1) redirect(`/projects/${projectId}/shot-lists/${lists[0].id}`);

  return (
    <>
      <PageHeader title="Shot lists" description={project.title} />
      {lists.length === 0 ? (
        <EmptyState
          title="No shot list yet"
          description={canCreate ? "Plan every shot with its size, angle, movement and notes, link it to a scene, a storyboard frame and a floor plan, and export it for the crew." : "Nothing has been planned here yet."}
          action={canCreate ? <CreateShotListForm projectId={projectId} /> : undefined}
        />
      ) : (
        <>
          <ul className={styles.list}>
            {lists.map((l) => (
              <li key={l.id}>
                <Link href={`/projects/${projectId}/shot-lists/${l.id}`}>{l.title}</Link>{" "}
                <span style={{ color: "var(--color-text-muted)" }}>
                  · {l.shotCount} shot{l.shotCount === 1 ? "" : "s"} · {l.shotDone} shot · updated {formatDateTime(l.updatedAt)}
                </span>
              </li>
            ))}
          </ul>
          {canCreate && <CreateShotListForm projectId={projectId} label="Add another shot list" />}
        </>
      )}
    </>
  );
}

export default function ShotListsPage({ params }: { params: Promise<{ projectId: string }> }) {
  return (
    <Suspense>
      <ShotLists params={params} />
    </Suspense>
  );
}
