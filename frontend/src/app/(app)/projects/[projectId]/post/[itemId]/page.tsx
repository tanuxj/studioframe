import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveOrganization } from "@/lib/backend/session";
import { AppError } from "@/server/errors";
import { getProject } from "@/lib/backend/projects";
import { getPostItem } from "@/lib/backend/budgetpost";
import { listPeople } from "@/lib/backend/production";
import { PostItemWorkspace } from "@/modules/post/ui/post-item";

export const metadata = { title: "Post-production · StudioFrame" };

async function Content({ params }: { params: Promise<{ projectId: string; itemId: string }> }) {
  const { projectId, itemId } = await params;
  await requireActiveOrganization();
  let project, item;
  try {
    [project, item] = await Promise.all([getProject(projectId), getPostItem(projectId, itemId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  const people = item.canEdit ? await listPeople(projectId).then((r) => r.people.map((p) => ({ id: p.id, name: p.name }))).catch(() => []) : [];
  return (
    <>
      <p>
        <Link href={`/projects/${projectId}/post`}>← All post-production</Link>
      </p>
      <PostItemWorkspace projectId={projectId} item={item} people={people} archived={project.archived} />
    </>
  );
}

export default function Page({ params }: { params: Promise<{ projectId: string; itemId: string }> }) {
  return (
    <Suspense>
      <Content params={params} />
    </Suspense>
  );
}
