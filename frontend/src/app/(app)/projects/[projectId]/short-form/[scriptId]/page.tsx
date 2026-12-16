import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireActiveOrganization } from "@/lib/backend/session";
import { roleHas } from "@/server/permissions/defaults";
import { collabAccess } from "@/modules/collab/access";
import { AppError } from "@/server/errors";
import { getProject } from "@/lib/backend/projects";
import { getScript, listScripts } from "@/lib/backend/scripts";
import { validateShortForm } from "@/modules/scripts/short-form/model";
import { ShortFormEditor } from "@/modules/scripts/short-form/ui/short-form-editor";

export const metadata = { title: "Short-form script · StudioFrame" };

async function Editor({
  params,
}: {
  params: Promise<{ projectId: string; scriptId: string }>;
}) {
  const { projectId, scriptId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project, script, all;
  try {
    [project, script, all] = await Promise.all([
      getProject(projectId),
      getScript(scriptId),
      listScripts(projectId),
    ]);
  } catch (e) {
    if (e instanceof AppError && e.code === "not_found") notFound();
    throw e;
  }
  if (script.projectId !== project.id || script.kind !== "short_form")
    notFound();
  const parsed = validateShortForm(script.content);
  if (!parsed.ok)
    throw new Error("Stored short-form script is invalid: " + parsed.error);
  const scriptCount = all.filter((s) => s.kind === "short_form").length;

  return (
    <>
      <ShortFormEditor
        key={script.id}
        projectId={projectId}
        projectTitle={project.title}
        scriptCount={scriptCount}
        scriptId={script.id}
        initial={{
          title: script.title,
          version: script.version,
          locked: script.locked,
          doc: parsed.doc,
        }}
        canEdit={roleHas(org.role, "script:edit")}
        canLock={roleHas(org.role, "script:lock")}
        archived={project.archived}
        collab={collabAccess(user.id, org.role)}
      />
    </>
  );
}

export default function ShortFormScriptPage({
  params,
}: {
  params: Promise<{ projectId: string; scriptId: string }>;
}) {
  return (
    <Suspense>
      <Editor params={params} />
    </Suspense>
  );
}
