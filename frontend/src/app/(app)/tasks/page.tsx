import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { AppError } from "@/server/errors";
import { listMyTasks } from "@/lib/backend/production";
import { MyTasksList } from "@/modules/production/ui/task-board";

export const metadata = { title: "My Tasks · StudioFrame" };

async function Content() {
  await requireActiveOrganization();
  let tasks;
  try {
    tasks = await listMyTasks();
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  return (
    <>
      <PageHeader title="My Tasks" description="Everything assigned to you, across your projects." />
      <MyTasksList tasks={tasks} />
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
