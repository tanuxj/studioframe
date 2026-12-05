import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { roleHas } from "@/server/permissions/defaults";
import { AppError } from "@/server/errors";
import { formatDateTime } from "@/lib/formatters/date";
import { getProject } from "@/lib/backend/projects";
import { listScheduleScripts, listSchedules } from "@/lib/backend/schedule";
import { CreateScheduleForm } from "@/modules/schedule/ui/create-form";
import styles from "@/modules/storyboards/ui/storyboard.module.css";

export const metadata = { title: "Stripboard · StudioFrame" };

async function Schedules({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { org } = await requireActiveOrganization();
  let project, schedules, scripts;
  try {
    [project, schedules, scripts] = await Promise.all([getProject(projectId), listSchedules(projectId), listScheduleScripts(projectId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  const canCreate = roleHas(org.role, "schedule:edit") && !project.archived;
  if (schedules.length === 1) redirect(`/projects/${projectId}/stripboard/${schedules[0].id}`);

  return (
    <>
      <PageHeader title="Stripboard" description={project.title} />
      {schedules.length === 0 ? (
        scripts.length === 0 ? (
          <EmptyState title="Write the screenplay first" description="The stripboard is made from the scenes of a screenplay. Add one in Development, then come back to plan the shoot." />
        ) : (
          <EmptyState
            title="No schedule yet"
            description={canCreate ? "Lay your scenes out as strips, drag them onto shooting days, and see conflicts before they reach the set." : "Nothing has been scheduled here yet."}
            action={canCreate ? <CreateScheduleForm projectId={projectId} scripts={scripts} /> : undefined}
          />
        )
      ) : (
        <>
          <ul className={styles.list}>
            {schedules.map((s) => (
              <li key={s.id}>
                <Link href={`/projects/${projectId}/stripboard/${s.id}`}>{s.title}</Link>{" "}
                <span style={{ color: "var(--color-text-muted)" }}>
                  · {s.scheduledScenes} of {s.totalScenes} scenes · {s.dayCount} day{s.dayCount === 1 ? "" : "s"} · updated {formatDateTime(s.updatedAt)}
                </span>
              </li>
            ))}
          </ul>
          {canCreate && <CreateScheduleForm projectId={projectId} scripts={scripts} label="Add another schedule" />}
        </>
      )}
    </>
  );
}

export default function StripboardPage({ params }: { params: Promise<{ projectId: string }> }) {
  return (
    <Suspense>
      <Schedules params={params} />
    </Suspense>
  );
}
