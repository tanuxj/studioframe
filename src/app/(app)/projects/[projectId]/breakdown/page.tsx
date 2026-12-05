import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { AppError } from "@/server/errors";
import { formatDateTime } from "@/lib/formatters/date";
import { getProject } from "@/modules/projects/service";
import { listScripts } from "@/modules/scripts/service";

export const metadata = { title: "Breakdown · StudioFrame" };

async function Breakdowns({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project, all;
  try {
    [project, all] = await Promise.all([getProject(user.id, org.id, projectId), listScripts(user.id, org.id, projectId)]);
  } catch (e) {
    if (e instanceof AppError && e.code === "not_found") notFound();
    throw e;
  }
  const screenplays = all.filter((s) => s.kind === "screenplay");
  if (screenplays.length === 1) redirect(`/projects/${projectId}/breakdown/${screenplays[0].id}`);

  return (
    <>
      <PageHeader title="Breakdown" description={project.title} />
      {screenplays.length === 0 ? (
        <EmptyState
          title="Write a screenplay first"
          description="The breakdown works scene by scene, so it needs a screenplay with scene headings."
          action={<Link href={`/projects/${projectId}/screenplay`}>Go to the screenplay</Link>}
        />
      ) : (
        <>
          <p>Choose the screenplay to break down.</p>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            {screenplays.map((s) => (
              <li key={s.id}>
                <Link href={`/projects/${projectId}/breakdown/${s.id}`}>{s.title}</Link> <span style={{ color: "var(--color-text-muted)" }}>· updated {formatDateTime(s.updatedAt)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

export default function BreakdownListPage({ params }: { params: Promise<{ projectId: string }> }) {
  return (
    <Suspense>
      <Breakdowns params={params} />
    </Suspense>
  );
}
