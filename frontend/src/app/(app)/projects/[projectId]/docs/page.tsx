import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { roleHas } from "@/server/permissions/defaults";
import { AppError } from "@/server/errors";
import { getProject } from "@/lib/backend/projects";
import { listFiles } from "@/lib/backend/production";
import { FilesManager } from "@/modules/production/ui/files-manager";

export const metadata = { title: "Documents · StudioFrame" };

async function Content({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { org } = await requireActiveOrganization();
  let project, data;
  try {
    [project, data] = await Promise.all([getProject(projectId), listFiles(projectId, "document")]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  return (
    <>
      <PageHeader title="Documents" description={project.title} />
      <FilesManager projectId={projectId} kind="document" files={data.files} canUpload={data.canUpload} canRestrict={roleHas(org.role, "contacts:view_sensitive")} archived={project.archived} />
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
