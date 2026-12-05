import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { roleHas } from "@/server/permissions/defaults";
import { AppError } from "@/server/errors";
import { collabAccess } from "@/modules/collab/access";
import { getProject } from "@/modules/projects/service";
import { getScript } from "@/modules/scripts/service";
import { validateDocument } from "@/modules/scripts/document/model";
import { DocumentEditor } from "@/modules/scripts/document/ui/document-editor";

export const metadata = { title: "Document · StudioFrame" };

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
  if (script.projectId !== project.id || script.kind !== "document") notFound();
  const parsed = validateDocument(script.content);
  if (!parsed.ok) throw new Error("Stored document is invalid: " + parsed.error);

  return (
    <>
      <nav aria-label="Development documents" style={{ fontSize: "0.875rem", marginBottom: "var(--space-2)" }}>
        <Link href={`/projects/${projectId}/development`}>All development documents</Link>
      </nav>
      <DocumentEditor
        key={script.id}
        projectId={project.id}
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

export default function DocumentPage({ params }: { params: Promise<{ projectId: string; scriptId: string }> }) {
  return (
    <Suspense>
      <Editor params={params} />
    </Suspense>
  );
}
