import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { roleHas } from "@/server/permissions/defaults";
import { AppError } from "@/server/errors";
import { getProject } from "@/lib/backend/projects";
import { getScript, listScripts } from "@/lib/backend/scripts";
import { validateScreenplay } from "@/modules/scripts/screenplay/model";
import { extractScenes } from "@/modules/scripts/screenplay/outline";
import { getFloorPlan } from "@/lib/backend/floorplans";
import { FloorPlanEditor, type SceneOption } from "@/modules/floorplans/ui/floorplan-editor";

export const metadata = { title: "Floor plan · StudioFrame" };

async function Editor({ params }: { params: Promise<{ projectId: string; planId: string }> }) {
  const { projectId, planId } = await params;
  const { org } = await requireActiveOrganization();
  let project, plan;
  const scenes: SceneOption[] = [];
  try {
    [project, plan] = await Promise.all([getProject(projectId), getFloorPlan(projectId, planId)]);
    const scripts = (await listScripts(projectId)).filter((s) => s.kind === "screenplay");
    for (const s of scripts) {
      const full = await getScript(s.id);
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
