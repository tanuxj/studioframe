import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { roleHas } from "@/server/permissions/defaults";
import { AppError } from "@/server/errors";
import { getProject } from "@/lib/backend/projects";
import { getSchedule } from "@/lib/backend/schedule";
import { ScheduleBoard, type Tab } from "@/modules/schedule/ui/schedule-board";

export const metadata = { title: "Stripboard · StudioFrame" };

const TABS: Tab[] = ["stripboard", "calendar", "availability", "versions"];

async function Board({ params, searchParams }: { params: Promise<{ projectId: string; scheduleId: string }>; searchParams: Promise<{ view?: string }> }) {
  const { projectId, scheduleId } = await params;
  const { view } = await searchParams;
  const { org, user } = await requireActiveOrganization();
  let project, schedule;
  try {
    [project, schedule] = await Promise.all([getProject(projectId), getSchedule(projectId, scheduleId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  const initialTab = TABS.find((t) => t === view) ?? "stripboard";
  return (
    <>
      <PageHeader title="Stripboard and schedule" description={project.title} />
      <ScheduleBoard projectTitle={project.title} userId={user.id} canCreateTasks={roleHas(org.role, "task:create")} projectId={projectId} initial={schedule} canEdit={roleHas(org.role, "schedule:edit")} archived={project.archived} initialTab={initialTab} today={new Date().toISOString().slice(0, 10)} />
    </>
  );
}

export default function SchedulePage({ params, searchParams }: { params: Promise<{ projectId: string; scheduleId: string }>; searchParams: Promise<{ view?: string }> }) {
  return (
    <Suspense>
      <Board params={params} searchParams={searchParams} />
    </Suspense>
  );
}
