import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { AppError } from "@/server/errors";
import { listContacts } from "@/lib/backend/production";
import { ContactsTable } from "@/modules/production/ui/contacts-table";

export const metadata = { title: "Contacts · StudioFrame" };

async function Content() {
  await requireActiveOrganization();
  let contacts;
  try {
    contacts = await listContacts();
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  return (
    <>
      <PageHeader title="Contacts" description="Cast and crew from all your projects." />
      <ContactsTable contacts={contacts} />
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
