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
import { CreateShortFormForm } from "@/modules/scripts/short-form/ui/create-form";

export const metadata = { title: "Short-form scripts · StudioFrame" };

async function ShortForms({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { org } = await requireActiveOrganization();
  let project, all;
  try {
    [project, all] = await Promise.all([getProject(projectId), listScripts(projectId)]);
  } catch (e) {
    if (e instanceof AppError && e.code === "not_found") notFound();
    throw e;
  }
  const mine = all.filter((s) => s.kind === "short_form");
  const canCreate = roleHas(org.role, "script:edit") && !project.archived;
  // Exactly one script: go straight to it. The list appears once there are variants.
  if (mine.length === 1) redirect(`/projects/${projectId}/short-form/${mine[0].id}`);

  return (
    <>
      <PageHeader title="Short-form scripts" description={project.title} />
      {mine.length === 0 ? (
        <EmptyState
          title="No short-form script yet"
          description={canCreate ? "Draft a hook, a few beats and a call to action for TikTok, Reels or Shorts." : "Nothing has been written here yet."}
          action={canCreate ? <CreateShortFormForm projectId={projectId} label="Create script" /> : undefined}
        />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "var(--space-2)" }} aria-label="Short-form scripts">
            {mine.map((s) => (
              <li key={s.id}>
                <Link href={`/projects/${projectId}/short-form/${s.id}`}>{s.title}</Link>{" "}
                <span style={{ color: "var(--color-text-muted)" }}>
                  · updated {formatDateTime(s.updatedAt)}
                  {s.locked ? " · locked" : ""}
                </span>
              </li>
            ))}
          </ul>
          {canCreate && (
            <>
              <h2 style={{ fontSize: "1rem", margin: 0 }}>Add another script</h2>
              <CreateShortFormForm projectId={projectId} label="Add script" />
            </>
          )}
        </div>
      )}
    </>
  );
}

export default function ShortFormListPage({ params }: { params: Promise<{ projectId: string }> }) {
  return (
    <Suspense>
      <ShortForms params={params} />
    </Suspense>
  );
}
