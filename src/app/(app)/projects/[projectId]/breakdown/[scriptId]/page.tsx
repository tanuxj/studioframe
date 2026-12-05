import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { roleHas } from "@/server/permissions/defaults";
import { AppError } from "@/server/errors";
import { getProject } from "@/modules/projects/service";
import { getBreakdown, listSuggestions } from "@/modules/breakdown/service";
import { BreakdownWorkspace } from "@/modules/breakdown/ui/breakdown-workspace";

export const metadata = { title: "Breakdown · StudioFrame" };

async function Breakdown({ params }: { params: Promise<{ projectId: string; scriptId: string }> }) {
  const { projectId, scriptId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project, view, suggestions;
  try {
    [project, view, suggestions] = await Promise.all([getProject(user.id, org.id, projectId), getBreakdown(user.id, org.id, projectId, scriptId), listSuggestions(user.id, org.id, projectId, scriptId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  return (
    <>
      <PageHeader title="Breakdown" description={`${project.title} · ${view.scriptTitle}`} />
      <BreakdownWorkspace projectId={projectId} scriptId={scriptId} initial={view} initialSuggestions={suggestions} canEdit={roleHas(org.role, "breakdown:edit")} archived={project.archived} />
    </>
  );
}

export default function BreakdownPage({ params }: { params: Promise<{ projectId: string; scriptId: string }> }) {
  return (
    <Suspense>
      <Breakdown params={params} />
    </Suspense>
  );
}
