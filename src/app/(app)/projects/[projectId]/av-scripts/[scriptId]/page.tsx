import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { roleHas } from "@/server/permissions/defaults";
import { collabAccess } from "@/modules/collab/access";
import { AppError } from "@/server/errors";
import { getProject } from "@/modules/projects/service";
import { getScript } from "@/modules/scripts/service";
import { validateAv } from "@/modules/scripts/av/model";
import { AvEditor } from "@/modules/scripts/av/ui/av-editor";

export const metadata = { title: "AV script · StudioFrame" };

async function Editor({ params }: { params: Promise<{ projectId: string; scriptId: string }> }) {
  const { projectId, scriptId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project, script;
  try {
    [project, script] = await Promise.all([getProject(user.id, org.id, projectId), getScript(user.id, org.id, scriptId)]);
  } catch (e) {
    if (e instanceof AppError && e.code === "not_found") notFound();
    throw e;
  }
  // The script must belong to the project in the URL and be an AV script.
  if (script.projectId !== project.id || script.kind !== "av") notFound();
  const parsed = validateAv(script.content);
  if (!parsed.ok) throw new Error("Stored AV script is invalid: " + parsed.error);

  return (
    <AvEditor
      projectId={project.id}
      scriptId={script.id}
      initial={{ title: script.title, version: script.version, locked: script.locked, doc: parsed.doc }}
      canEdit={roleHas(org.role, "script:edit")}
      canLock={roleHas(org.role, "script:lock")}
      archived={project.archived}
      collab={collabAccess(user.id, org.role)}
    />
  );
}

export default function AvScriptPage({ params }: { params: Promise<{ projectId: string; scriptId: string }> }) {
  return (
    <Suspense>
      <Editor params={params} />
    </Suspense>
  );
}
