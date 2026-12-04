import { Suspense } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { roleHas } from "@/server/permissions/defaults";
import { ProjectForm } from "@/modules/projects/ui/forms";

export const metadata = { title: "New project · StudioFrame" };

async function Content() {
  const { org } = await requireActiveOrganization();
  if (!roleHas(org.role, "project:create")) {
    return <EmptyState title="You cannot create projects" description="Ask an owner, administrator or producer." />;
  }
  return (
    <>
      <PageHeader title="New project" description="You can change all of this later." />
      <ProjectForm />
    </>
  );
}

export default function NewProjectPage() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}
