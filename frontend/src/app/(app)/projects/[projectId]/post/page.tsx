import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { AppError } from "@/server/errors";
import { getProject } from "@/lib/backend/projects";
import { listPostItems } from "@/lib/backend/budgetpost";
import { listPeople } from "@/lib/backend/production";
import { PostBoard } from "@/modules/post/ui/post-board";

export const metadata = { title: "Post-production · StudioFrame" };

async function Content({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  await requireActiveOrganization();
  let project, data;
  try {
    [project, data] = await Promise.all([getProject(projectId), listPostItems(projectId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  // Assignees come from the cast and crew list; a reviewer who cannot see that list just has no assignee choices.
  const people = data.canEdit ? await listPeople(projectId).then((r) => r.people.map((p) => ({ id: p.id, name: p.name }))).catch(() => []) : [];
  return (
    <>
      <PageHeader title="Post-production" description={project.title} />
      <PostBoard projectId={projectId} items={data.items} people={people} canEdit={data.canEdit} archived={project.archived} />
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
