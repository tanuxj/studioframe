import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/server/auth/current-user";
import { CreateOrganizationForm } from "@/modules/organizations/ui/forms";

export const metadata = { title: "Create organization · StudioFrame" };

async function Content() {
  await requireUser();
  return (
    <>
      <PageHeader title="Create your organization" description="Organizations hold your projects and your team. You can belong to several." />
      <CreateOrganizationForm />
    </>
  );
}

export default function NewOrganizationPage() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}
