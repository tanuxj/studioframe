import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { AppError } from "@/server/errors";
import { listSchedules } from "@/modules/schedule/service";

export const metadata = { title: "Shooting schedule · StudioFrame" };

/** The shooting schedule is the calendar view of the project's schedule; the board lives under Stripboard. */
async function Go({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { user, org } = await requireActiveOrganization();
  let schedules;
  try {
    schedules = await listSchedules(user.id, org.id, projectId);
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
