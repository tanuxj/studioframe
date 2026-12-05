import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { roleHas } from "@/server/permissions/defaults";
import { AppError } from "@/server/errors";
import { getProject } from "@/lib/backend/projects";
import { listPeople, peopleOptions } from "@/lib/backend/production";
import { PeopleManager } from "@/modules/production/ui/people-manager";

export const metadata = { title: "Cast & Crew · StudioFrame" };

async function Content({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { org } = await requireActiveOrganization();
  let project, data, options;
  try {
    [project, data] = await Promise.all([getProject(projectId), listPeople(projectId)]);
    options = roleHas(org.role, "people:edit") ? await peopleOptions(projectId) : { elements: [], members: [] };
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  return (
    <>
      <PageHeader title="Cast & Crew" description={project.title} />
      <PeopleManager projectId={projectId} people={data.people} canEdit={data.canEdit} elements={options.elements} members={options.members} archived={project.archived} />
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
