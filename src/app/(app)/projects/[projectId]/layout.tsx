import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ProjectLayout } from "@/components/layout/app-shell";
import { StageRail } from "@/components/navigation/stage-rail";
import { Skeleton } from "@/components/feedback/skeleton";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { AppError } from "@/server/errors";
import { getProject } from "@/modules/projects/service";

async function Shell({ params, children }: { params: Promise<{ projectId: string }>; children: React.ReactNode }) {
  const { projectId } = await params;
  const { user, org } = await requireActiveOrganization();
  try {
    await getProject(user.id, org.id, projectId); // 404 for anything outside the active organization
  } catch (e) {
    if (e instanceof AppError && e.code === "not_found") notFound();
    throw e;
  }
  return <ProjectLayout rail={<StageRail projectId={projectId} />}>{children}</ProjectLayout>;
}

export default function ProjectScopeLayout({ params, children }: { params: Promise<{ projectId: string }>; children: React.ReactNode }) {
  return (
    <Suspense fallback={<Skeleton height={240} />}>
      <Shell params={params}>{children}</Shell>
    </Suspense>
  );
}
