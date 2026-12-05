import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { roleHas } from "@/server/permissions/defaults";
import { collabAccess } from "@/modules/collab/access";
import { AppError } from "@/server/errors";
import { getProject } from "@/modules/projects/service";
import { getScript, listScripts } from "@/modules/scripts/service";
import { validateShortForm } from "@/modules/scripts/short-form/model";
import { ShortFormEditor } from "@/modules/scripts/short-form/ui/short-form-editor";

export const metadata = { title: "Short-form script · StudioFrame" };

async function Editor({ params }: { params: Promise<{ projectId: string; scriptId: string }> }) {
  const { projectId, scriptId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project, script, all;
  try {
    [project, script, all] = await Promise.all([getProject(user.id, org.id, projectId), getScript(user.id, org.id, scriptId), listScripts(user.id, org.id, projectId)]);
  } catch (e) {
    if (e instanceof AppError && e.code === "not_found") notFound();
    throw e;
  }
  if (script.projectId !== project.id || script.kind !== "short_form") notFound();
  const parsed = validateShortForm(script.content);
  if (!parsed.ok) throw new Error("Stored short-form script is invalid: " + parsed.error);
  const siblings = all.filter((s) => s.kind === "short_form" && s.id !== script.id);

  return (
    <>
      {siblings.length > 0 && (
        <nav aria-label="Other short-form scripts" style={{ fontSize: "0.875rem", marginBottom: "var(--space-2)", display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
          <Link href={`/projects/${projectId}/short-form`}>All short-form scripts ({siblings.length + 1})</Link>
        </nav>
      )}
      <ShortFormEditor
        key={script.id}
        projectId={projectId}
        scriptId={script.id}
        initial={{ title: script.title, version: script.version, locked: script.locked, doc: parsed.doc }}
        canEdit={roleHas(org.role, "script:edit")}
        canLock={roleHas(org.role, "script:lock")}
        archived={project.archived}
        collab={collabAccess(user.id, org.role)}
      />
    </>
  );
}

export default function ShortFormScriptPage({ params }: { params: Promise<{ projectId: string; scriptId: string }> }) {
  return (
    <Suspense>
      <Editor params={params} />
    </Suspense>
  );
}
