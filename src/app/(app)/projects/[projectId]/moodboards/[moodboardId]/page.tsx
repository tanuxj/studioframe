import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { roleHas } from "@/server/permissions/defaults";
import { AppError } from "@/server/errors";
import { getProject } from "@/modules/projects/service";
import { listMembers } from "@/modules/organizations/service";
import { getMoodboard } from "@/modules/moodboards/service";
import { MoodboardEditor } from "@/modules/moodboards/ui/moodboard-editor";

export const metadata = { title: "Moodboard · StudioFrame" };

async function Editor({ params }: { params: Promise<{ projectId: string; moodboardId: string }> }) {
  const { projectId, moodboardId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project, board;
  try {
    [project, board] = await Promise.all([getProject(user.id, org.id, projectId), getMoodboard(user.id, org.id, projectId, moodboardId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  // The people picker is only offered to those who can change sharing.
  const members = board.canShare ? (await listMembers(user.id, org.id)).map((m) => ({ userId: m.userId, name: m.name, email: m.email })) : [];
  return (
    <>
      <PageHeader title="Moodboard" description={project.title} />
      <MoodboardEditor projectId={projectId} initial={board} members={members} canEdit={roleHas(org.role, "moodboard:edit")} archived={project.archived} />
    </>
  );
}

export default function MoodboardPage({ params }: { params: Promise<{ projectId: string; moodboardId: string }> }) {
  return (
    <Suspense>
      <Editor params={params} />
    </Suspense>
  );
}
