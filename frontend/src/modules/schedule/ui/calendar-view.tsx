"use client";

import { useMemo } from "react";
import { ProjectCalendar } from "@/modules/calendar/ui/project-calendar";
import type { CalendarEvent } from "@/modules/calendar/service";
import { formatMinutes, dayKindLabel } from "@/modules/schedule/model";
import type { ScheduleView } from "@/modules/schedule/service";
import styles from "./schedule.module.css";

type Props = {
  view: ScheduleView;
  projectId: string;
  projectTitle: string;
  userId: string;
  today: string;
  editable: boolean;
  canCreateTasks: boolean;
  onOpenDay: (dayId: string) => void;
  onAddDay: (date: string) => void;
};

export function CalendarView({
  view,
  projectId,
  projectTitle,
  userId,
  today,
  editable,
  canCreateTasks,
  onOpenDay,
  onAddDay,
}: Props) {
  const firstDated = view.days.find((d) => d.date)?.date ?? today;
  const stats = useMemo(() => {
    const m = new Map<string, { scenes: number; minutes: number }>();
    for (const s of view.strips) {
      const e = m.get(s.dayId) ?? { scenes: 0, minutes: 0 };
      if (s.kind === "scene") e.scenes++;
      e.minutes += s.minutes;
      m.set(s.dayId, e);
    }
    return m;
  }, [view.strips]);
  const warned = new Set(
    view.conflicts.filter((c) => c.severity === "warning").map((c) => c.dayId),
  );
  const events: CalendarEvent[] = view.days
    .filter((d) => d.date)
    .map((d) => {
      const st = stats.get(d.id);
      const detail = [
        dayKindLabel(d.kind),
        d.callTime ? `Call ${d.callTime}` : "",
        st ? `${st.scenes} scenes · ${formatMinutes(st.minutes)}` : "",
        warned.has(d.id) ? "Needs attention" : "",
      ]
        .filter(Boolean)
        .join(" · ");
      return {
        id: `day-${d.id}`,
        type: d.kind === "shoot" ? "shoot" : "day",
        date: d.date!,
        title:
          d.title && d.title !== d.label ? `${d.label}: ${d.title}` : d.label,
        projectId,
        projectTitle,
        href: `/projects/${projectId}/stripboard/${view.id}?view=calendar`,
        detail,
      };
    });
  const notes = (date: string) => {
    const gone = view.unavailability
      .filter((u) => u.from <= date && date <= u.to)
      .map((u) => u.name);
    return gone.length ? `Away: ${[...new Set(gone)].join(", ")}` : undefined;
  };
  const undated = view.days.filter((d) => !d.date);
  return (
    <div data-testid="calendar">
      <ProjectCalendar
        projectId={projectId}
        projectTitle={projectTitle}
        userId={userId}
        today={today}
        initialAnchor={firstDated}
        canCreate={canCreateTasks}
        scheduleEvents={events}
        dayNotes={notes}
        onAddDay={editable ? onAddDay : undefined}
        onOpenEvent={(event) => {
          if (!event.id.startsWith("day-")) return false;
          onOpenDay(event.id.slice(4));
          return true;
        }}
      />
      {undated.length > 0 && (
        <div className={styles.undated}>
          <h3>Days without a date</h3>
          <ul className={styles.stripList}>
            {undated.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  className={styles.textBtn}
                  onClick={() => onOpenDay(d.id)}
                >
                  {d.label}
                </button>
                {d.kind === "shoot" && (
                  <span className={styles.muted}>
                    {" "}
                    · {stats.get(d.id)?.scenes ?? 0} scenes
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
