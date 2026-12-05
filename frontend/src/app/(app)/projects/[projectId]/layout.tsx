import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ProjectLayout } from "@/components/layout/app-shell";
import { PageTitle } from "@/components/layout/app-chrome";
import { SectionTabs, StageRail } from "@/components/navigation/stage-rail";
import { Skeleton } from "@/components/feedback/skeleton";
import { requireActiveOrganization } from "@/lib/backend/session";
import { AppError } from "@/server/errors";
import { getProject } from "@/lib/backend/projects";

async function Shell({ params, children }: { params: Promise<{ projectId: string }>; children: React.ReactNode }) {
  const { projectId } = await params;
  await requireActiveOrganization();
  let title: string;
  try {
    title = (await getProject(projectId)).title; // 404 for anything outside the active organization
  } catch (e) {
    if (e instanceof AppError && e.code === "not_found") notFound();
    throw e;
  }
  return (
    <ProjectLayout rail={<StageRail projectId={projectId} />} tabs={<SectionTabs projectId={projectId} />}>
      <PageTitle>{title}</PageTitle>
      {children}
    </ProjectLayout>
  );
}

export default function ProjectScopeLayout({ params, children }: { params: Promise<{ projectId: string }>; children: React.ReactNode }) {
  return (
    <Suspense fallback={<Skeleton height={240} />}>
      <Shell params={params}>{children}</Shell>
    </Suspense>
  );
}
