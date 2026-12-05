import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { requireActiveOrganization } from "@/lib/backend/session";
import { AppError } from "@/server/errors";
import { listSchedules } from "@/lib/backend/schedule";

export const metadata = { title: "Shooting schedule · StudioFrame" };

/** The shooting schedule is the calendar view of the project's schedule; the board lives under Stripboard. */
async function Go({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  await requireActiveOrganization();
  let schedules;
  try {
    schedules = await listSchedules(projectId);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  if (schedules.length === 1) redirect(`/projects/${projectId}/stripboard/${schedules[0].id}?view=calendar`);
  redirect(`/projects/${projectId}/stripboard`);
  return null;
}

export default function SchedulePage({ params }: { params: Promise<{ projectId: string }> }) {
  return (
    <Suspense>
      <Go params={params} />
    </Suspense>
  );
}
