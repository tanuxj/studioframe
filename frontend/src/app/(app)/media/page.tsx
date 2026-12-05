import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { AppError } from "@/server/errors";
import { EmptyState } from "@/components/feedback/empty-state";
import { listLibrary } from "@/lib/backend/production";
import { FileList } from "@/modules/production/ui/files-manager";

export const metadata = { title: "Media Library · StudioFrame" };

async function Content() {
  await requireActiveOrganization();
  let files;
  try {
    files = await listLibrary();
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  return (
    <>
      <PageHeader title="Media Library" description="Documents and media from all your projects. Upload them inside a project." />
      {files.length === 0 ? <EmptyState title="Nothing here yet" description="Files you add to a project's Documents or Media page appear here." /> : <FileList files={files} kind="all" showProject />}
    </>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}
