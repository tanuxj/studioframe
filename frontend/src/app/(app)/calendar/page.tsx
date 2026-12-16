import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { getCalendar } from "@/lib/backend/calendar";
import { listProjects } from "@/lib/backend/projects";
import { listAssignable } from "@/lib/backend/production";
import { AppError } from "@/server/errors";
import { CalendarBoard } from "@/modules/calendar/ui/calendar-board";
import { monthGrid, monthOf } from "@/modules/schedule/ui/format";

export const metadata = { title: "Calendar · StudioFrame" };

async function Content() {
  const { user, permissions } = await requireActiveOrganization();
  const canCreate = permissions.includes("task:create");
  const today = new Date().toISOString().slice(0, 10);
  const { year, month } = monthOf(today);
  const cells = monthGrid(year, month);
  let initial, projects, people;
  try {
    [initial, projects, people] = await Promise.all([
      getCalendar(cells[0], cells[cells.length - 1]),
      listProjects(),
      canCreate ? listAssignable() : Promise.resolve([]),
    ]);
  } catch (e) {
    if (
      e instanceof AppError &&
      (e.code === "not_found" || e.code === "forbidden")
    )
      notFound();
    throw e;
  }
  return (
    <>
      <PageHeader
        title="Calendar"
        description="Shooting days, meetings, task deadlines and project dates across all your projects."
      />
      <CalendarBoard
        today={today}
        initial={initial}
        projects={projects.map((p) => ({ id: p.id, title: p.title }))}
        people={people}
        canCreate={canCreate}
        userId={user.id}
      />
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
