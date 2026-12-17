"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { Banner } from "@/components/feedback/banner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { monthGrid, monthOf } from "@/modules/schedule/ui/format";
import { CalendarBoard } from "./calendar-board";
import type { CalendarPerson } from "./calendar-task-dialog";

type BoardProps = ComponentProps<typeof CalendarBoard>;
export function ProjectCalendar({
  projectId,
  projectTitle,
  today,
  userId,
  canCreate,
  people: initialPeople,
  ...options
}: {
  projectId: string;
  projectTitle: string;
  today: string;
  userId: string;
  canCreate: boolean;
  people?: CalendarPerson[];
} & Pick<
  BoardProps,
  | "onTaskChange"
  | "scheduleEvents"
  | "onOpenEvent"
  | "onAddDay"
  | "dayNotes"
  | "initialAnchor"
>) {
  const [data, setData] = useState<BoardProps["initial"] | null>(null);
  const [people, setPeople] = useState<CalendarPerson[]>(initialPeople ?? []);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const anchor = options.initialAnchor ?? today;
  useEffect(() => {
    let cancelled = false;
    const { year, month } = monthOf(anchor),
      dates = monthGrid(year, month);
    Promise.all([
      api<BoardProps["initial"]>(
        "GET",
        `/calendar?from=${dates[0]}&to=${dates.at(-1)}&projectId=${projectId}`,
      ),
      initialPeople || !canCreate
        ? Promise.resolve(initialPeople ?? [])
        : api<CalendarPerson[]>("GET", "/assignable"),
    ])
      .then(([calendar, members]) => {
        if (!cancelled) {
          setData(calendar);
          setPeople(members);
          setError(null);
        }
      })
      .catch((e) => {
        if (!cancelled)
          setError(
            e instanceof Error
              ? e.message
              : "The calendar could not be loaded.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, anchor, initialPeople, canCreate, attempt]);
  if (error)
    return (
      <Banner tone="error">
        {error}{" "}
        <Button onClick={() => setAttempt((n) => n + 1)}>Try again</Button>
      </Banner>
    );
  if (!data) return <p role="status">Loading your project calendar…</p>;
  return (
    <CalendarBoard
      {...options}
      today={today}
      initial={data}
      projects={[{ id: projectId, title: projectTitle }]}
      people={people}
      canCreate={canCreate}
      userId={userId}
      projectScope={projectId}
    />
  );
}
