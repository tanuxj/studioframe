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
import { getStoryboard } from "@/modules/storyboards/service";
import { availability } from "@/modules/sketch/service";
import { StoryboardEditor, type SceneOption } from "@/modules/storyboards/ui/storyboard-editor";

export const metadata = { title: "Storyboard · StudioFrame" };

async function Editor({ params }: { params: Promise<{ projectId: string; storyboardId: string }> }) {
  const { projectId, storyboardId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project, board;
  const scenes: SceneOption[] = [];
  try {
    [project, board] = await Promise.all([getProject(user.id, org.id, projectId), getStoryboard(user.id, org.id, projectId, storyboardId)]);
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
      <PageHeader title={board.title} description={`${project.title} · ${board.aspect}`} />
      <StoryboardEditor projectId={projectId} initial={board} scenes={scenes} canEdit={roleHas(org.role, "storyboard:edit")} archived={project.archived} sketch={availability()} />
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
