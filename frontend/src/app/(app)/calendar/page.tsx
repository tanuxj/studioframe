import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { getCalendar } from "@/lib/backend/calendar";
import { AppError } from "@/server/errors";
import { CalendarBoard } from "@/modules/calendar/ui/calendar-board";
import { monthGrid, monthOf } from "@/modules/schedule/ui/format";

export const metadata = { title: "Calendar · StudioFrame" };

async function Content() {
  await requireActiveOrganization();
  const today = new Date().toISOString().slice(0, 10);
  const { year, month } = monthOf(today);
  const cells = monthGrid(year, month);
  let initial;
  try {
    initial = await getCalendar(cells[0], cells[cells.length - 1]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  return (
    <>
      <PageHeader title="Calendar" description="Shooting days, meetings, task deadlines and project dates across all your projects." />
      <CalendarBoard today={today} initial={initial} />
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
