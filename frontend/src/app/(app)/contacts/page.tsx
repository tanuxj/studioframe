import { Suspense } from "react";
import { notFound } from "next/navigation";
import { listProjects } from "@/lib/backend/projects";
import { roleHas } from "@/server/permissions/defaults";
import { requireActiveOrganization } from "@/lib/backend/session";
import { AppError } from "@/server/errors";
import { listContacts } from "@/lib/backend/production";
import { ContactsTable } from "@/modules/production/ui/contacts-table";

export const metadata = { title: "Contacts · StudioFrame" };

async function Content() {
  const { org } = await requireActiveOrganization();
  const canEdit = roleHas(org.role, "people:edit");
  const projects = canEdit ? await listProjects() : [];
  let contacts;
  try {
    contacts = await listContacts();
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  return (
    <>
      <ContactsTable contacts={contacts} projects={projects.map(({ id, title }) => ({ id, title }))} canEdit={canEdit} />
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
