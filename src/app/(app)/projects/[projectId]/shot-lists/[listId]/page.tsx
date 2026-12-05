import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { roleHas } from "@/server/permissions/defaults";
import { AppError } from "@/server/errors";
import { getProject } from "@/modules/projects/service";
import { getShotList, listLinkTargets } from "@/modules/shots/service";
import { availability } from "@/modules/sketch/service";
import { ShotListEditor } from "@/modules/shots/ui/shot-list-editor";

export const metadata = { title: "Shot list · StudioFrame" };

async function Editor({ params }: { params: Promise<{ projectId: string; listId: string }> }) {
  const { projectId, listId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project, list, targets;
  try {
    [project, list, targets] = await Promise.all([getProject(user.id, org.id, projectId), getShotList(user.id, org.id, projectId, listId), listLinkTargets(user.id, org.id, projectId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  return (
    <>
      <PageHeader title="Shot list" description={project.title} />
      <ShotListEditor
        projectId={projectId}
        initial={list}
        targets={targets}
        canEdit={roleHas(org.role, "shotlist:edit")}
        canMakeFrames={roleHas(org.role, "shotlist:edit") && roleHas(org.role, "storyboard:edit")}
        archived={project.archived}
        sketch={availability()}
      />
    </>
  );
}

export default function ShotListPage({ params }: { params: Promise<{ projectId: string; listId: string }> }) {
  return (
    <Suspense>
      <Editor params={params} />
    </Suspense>
  );
}
