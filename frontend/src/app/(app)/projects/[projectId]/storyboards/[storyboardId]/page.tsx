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
import { getStoryboard } from "@/lib/backend/storyboards";
import { availability } from "@/lib/backend/sketch";
import { StoryboardEditor, type SceneOption } from "@/modules/storyboards/ui/storyboard-editor";

export const metadata = { title: "Storyboard · StudioFrame" };

async function Editor({ params }: { params: Promise<{ projectId: string; storyboardId: string }> }) {
  const { projectId, storyboardId } = await params;
  const { org } = await requireActiveOrganization();
  let project, board;
  const scenes: SceneOption[] = [];
  try {
    [project, board] = await Promise.all([getProject(projectId), getStoryboard(projectId, storyboardId)]);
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
      <PageHeader title={board.title} description={`${project.title} · ${board.aspect}`} />
      <StoryboardEditor projectId={projectId} initial={board} scenes={scenes} canEdit={roleHas(org.role, "storyboard:edit")} archived={project.archived} sketch={await availability()} />
    </>
  );
}

export default function StoryboardPage({ params }: { params: Promise<{ projectId: string; storyboardId: string }> }) {
  return (
    <Suspense>
      <Editor params={params} />
    </Suspense>
  );
}
