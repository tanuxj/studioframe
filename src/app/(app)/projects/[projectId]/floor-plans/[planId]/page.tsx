import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { roleHas } from "@/server/permissions/defaults";
import { AppError } from "@/server/errors";
import { getProject } from "@/modules/projects/service";
import { getScript, listScripts } from "@/modules/scripts/service";
import { validateScreenplay } from "@/modules/scripts/screenplay/model";
import { extractScenes } from "@/modules/scripts/screenplay/outline";
import { getFloorPlan } from "@/modules/floorplans/service";
import { FloorPlanEditor, type SceneOption } from "@/modules/floorplans/ui/floorplan-editor";

export const metadata = { title: "Floor plan · StudioFrame" };

async function Editor({ params }: { params: Promise<{ projectId: string; planId: string }> }) {
  const { projectId, planId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project, plan;
  const scenes: SceneOption[] = [];
  try {
    [project, plan] = await Promise.all([getProject(user.id, org.id, projectId), getFloorPlan(user.id, org.id, projectId, planId)]);
    const scripts = (await listScripts(user.id, org.id, projectId)).filter((s) => s.kind === "screenplay");
    for (const s of scripts) {
      const full = await getScript(user.id, org.id, s.id);
      const doc = validateScreenplay(full.content);
      if (!doc.ok) continue;
      for (const sc of extractScenes(doc.doc)) scenes.push({ scriptId: s.id, sceneBlockId: sc.blockId, label: `${scripts.length > 1 ? s.title + " · " : ""}${sc.number ?? sc.index}. ${sc.heading}` });
    }
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  return (
    <>
      <PageHeader title="Floor plan" description={project.title} />
      <FloorPlanEditor projectId={projectId} initial={plan} scenes={scenes} canEdit={roleHas(org.role, "floorplan:edit")} archived={project.archived} />
    </>
  );
}

export default function FloorPlanPage({ params }: { params: Promise<{ projectId: string; planId: string }> }) {
  return (
    <Suspense>
      <Editor params={params} />
    </Suspense>
  );
}
