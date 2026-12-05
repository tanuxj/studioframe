import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { roleHas } from "@/server/permissions/defaults";
import { AppError } from "@/server/errors";
import { formatDateTime } from "@/lib/formatters/date";
import { getProject } from "@/modules/projects/service";
import { listFloorPlans } from "@/modules/floorplans/service";
import { CreateFloorPlanForm } from "@/modules/floorplans/ui/create-form";
import styles from "@/modules/floorplans/ui/floorplan.module.css";

export const metadata = { title: "Floor plans · StudioFrame" };

async function FloorPlans({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project, plans;
  try {
    [project, plans] = await Promise.all([getProject(user.id, org.id, projectId), listFloorPlans(user.id, org.id, projectId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  const canCreate = roleHas(org.role, "floorplan:edit") && !project.archived;
  if (plans.length === 1) redirect(`/projects/${projectId}/floor-plans/${plans[0].id}`);

  return (
    <>
      <PageHeader title="Floor plans" description={project.title} />
      {plans.length === 0 ? (
        <EmptyState
          title="No floor plan yet"
          description={canCreate ? "Lay out a location, place the camera, lights and people, and plan the movement." : "Nothing has been drawn here yet."}
          action={canCreate ? <CreateFloorPlanForm projectId={projectId} /> : undefined}
        />
      ) : (
        <>
          <ul className={styles.list}>
            {plans.map((p) => (
              <li key={p.id}>
                <Link href={`/projects/${projectId}/floor-plans/${p.id}`}>{p.title}</Link>{" "}
                <span className={styles.muted}>
                  · {p.elementCount} element{p.elementCount === 1 ? "" : "s"} · updated {formatDateTime(p.updatedAt)}
                </span>
              </li>
            ))}
          </ul>
          {canCreate && <CreateFloorPlanForm projectId={projectId} label="Add another floor plan" />}
        </>
      )}
    </>
  );
}

export default function FloorPlansPage({ params }: { params: Promise<{ projectId: string }> }) {
  return (
    <Suspense>
      <FloorPlans params={params} />
    </Suspense>
  );
}
