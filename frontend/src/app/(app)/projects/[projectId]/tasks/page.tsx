import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { AppError } from "@/server/errors";
import { getProject } from "@/lib/backend/projects";
import { listProjectTasks, listAssignable } from "@/lib/backend/production";
import { TaskBoard } from "@/modules/production/ui/task-board";

export const metadata = { title: "Tasks · StudioFrame" };

async function Content({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { user } = await requireActiveOrganization();
  let project, data, people;
  try {
    [project, data, people] = await Promise.all([getProject(projectId), listProjectTasks(projectId), listAssignable()]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  return (
    <>
      <PageHeader title="Tasks" description={project.title} />
      <TaskBoard projectTitle={project.title} projectId={projectId} userId={user.id} tasks={data.tasks} canCreate={data.canCreate} people={people} archived={project.archived} />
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
