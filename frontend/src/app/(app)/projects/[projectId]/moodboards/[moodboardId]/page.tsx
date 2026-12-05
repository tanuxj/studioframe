import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { roleHas } from "@/server/permissions/defaults";
import { AppError } from "@/server/errors";
import { getProject } from "@/lib/backend/projects";
import { listMembers } from "@/lib/backend/organizations";
import { getMoodboard } from "@/lib/backend/moodboards";
import { MoodboardEditor } from "@/modules/moodboards/ui/moodboard-editor";

export const metadata = { title: "Moodboard · StudioFrame" };

async function Editor({ params }: { params: Promise<{ projectId: string; moodboardId: string }> }) {
  const { projectId, moodboardId } = await params;
  const { org } = await requireActiveOrganization();
  let project, board;
  try {
    [project, board] = await Promise.all([getProject(projectId), getMoodboard(projectId, moodboardId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  // The people picker is only offered to those who can change sharing.
  const members = board.canShare ? (await listMembers()).map((m) => ({ userId: m.userId, name: m.name, email: m.email })) : [];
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
