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
import { listScripts } from "@/lib/backend/scripts";
import { CreateScreenplayForm } from "@/modules/scripts/screenplay/ui/create-form";
import { ImportScreenplayForm } from "@/modules/scripts/ui/import-form";

export const metadata = { title: "Screenplay · StudioFrame" };

async function Screenplays({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { org } = await requireActiveOrganization();
  let project, all;
  try {
    [project, all] = await Promise.all([getProject(projectId), listScripts(projectId)]);
  } catch (e) {
    if (e instanceof AppError && e.code === "not_found") notFound();
    throw e;
  }
  const mine = all.filter((s) => s.kind === "screenplay");
  const canCreate = roleHas(org.role, "script:edit") && !project.archived;
  // One screenplay: go straight to the page. This is the normal case.
  if (mine.length === 1) redirect(`/projects/${projectId}/screenplay/${mine[0].id}`);

  return (
    <>
      <PageHeader title="Screenplay" description={project.title} />
      {mine.length === 0 ? (
        <EmptyState
          title="Your story starts here."
          description={canCreate ? "Create your first screenplay to begin writing. It formats itself as you type." : "Nothing has been written here yet."}
          action={
            canCreate ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)", alignItems: "center" }}>
                <CreateScreenplayForm projectId={projectId} />
                <ImportScreenplayForm projectId={projectId} />
              </div>
            ) : undefined
          }
        />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            {mine.map((s) => (
              <li key={s.id}>
                <Link href={`/projects/${projectId}/screenplay/${s.id}`}>{s.title}</Link>{" "}
                <span style={{ color: "var(--color-text-muted)" }}>
                  · updated {formatDateTime(s.updatedAt)}
                  {s.locked ? " · locked" : ""}
                </span>
              </li>
            ))}
          </ul>
          {canCreate && <CreateScreenplayForm projectId={projectId} label="Add another screenplay" />}
          {canCreate && <ImportScreenplayForm projectId={projectId} />}
        </div>
      )}
    </>
  );
}

export default function ScreenplayListPage({ params }: { params: Promise<{ projectId: string }> }) {
  return (
    <Suspense>
      <Screenplays params={params} />
    </Suspense>
  );
}
