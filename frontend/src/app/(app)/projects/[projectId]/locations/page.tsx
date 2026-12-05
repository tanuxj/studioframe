import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { AppError } from "@/server/errors";
import { getProject } from "@/lib/backend/projects";
import { listLocations } from "@/lib/backend/production";
import { LocationsManager } from "@/modules/production/ui/locations-manager";

export const metadata = { title: "Locations · StudioFrame" };

async function Content({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  await requireActiveOrganization();
  let project, data;
  try {
    [project, data] = await Promise.all([getProject(projectId), listLocations(projectId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  return (
    <>
      <PageHeader title="Locations" description={project.title} />
      <LocationsManager projectId={projectId} locations={data.locations} canEdit={data.canEdit} archived={project.archived} />
    </>
  );
}

export default function Page({ params }: { params: Promise<{ projectId: string }> }) {
  return (
    <Suspense>
      <Content params={params} />
    </Suspense>
  );
}
