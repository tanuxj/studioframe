import { Suspense } from "react";
import { Skeleton } from "@/components/feedback/skeleton";
import { requireActiveOrganization } from "@/lib/backend/session";
import { roleHas } from "@/server/permissions/defaults";
import { listProjects } from "@/lib/backend/projects";
import { ProjectLibrary } from "@/modules/projects/ui/project-library";
import { PROJECT_STATUSES } from "@/modules/projects/types";

export const metadata = { title: "Projects · StudioFrame" };

async function Projects({
  searchParams,
}: {
  searchParams: Promise<{ show?: string; status?: string }>;
}) {
  const { show, status } = await searchParams;
  const archived = show === "archived";
  const { org } = await requireActiveOrganization();
  const [active, archivedItems] = await Promise.all([
    listProjects("active"),
    listProjects("archived"),
  ]);
  return (
    <ProjectLibrary
      key={archived ? "archived" : (status ?? "active")}
      projects={archived ? archivedItems : active}
      archived={archived}
      activeCount={active.length}
      archivedCount={archivedItems.length}
      organization={org.name}
      canCreate={roleHas(org.role, "project:create")}
      initialStatus={
        PROJECT_STATUSES.some((s) => s.key === status) ? status : ""
      }
    />
  );
}
export default function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string; status?: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton height={360} style={{ borderRadius: 16 }} />}>
      <Projects searchParams={searchParams} />
    </Suspense>
  );
}
