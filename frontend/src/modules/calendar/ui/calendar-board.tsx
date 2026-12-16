"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import type { CalendarEvent } from "@/modules/calendar/service";
import {
  WEEKDAYS,
  fmtDate,
  fmtMonth,
  fmtShort,
  monthGrid,
  monthOf,
} from "@/modules/schedule/ui/format";
import type { TaskView } from "@/modules/tasks/service";
import {
  CalendarTaskDialog,
  type CalendarPerson,
  type CalendarProject,
} from "./calendar-task-dialog";
import styles from "./calendar-board.module.css";

type Data = {
  from: string;
  to: string;
  events: CalendarEvent[];
  truncated: boolean;
};
type Mode = "month" | "week";
const TYPES: { key: CalendarEvent["type"]; label: string }[] = [
  { key: "shoot", label: "Shooting days" },
  { key: "day", label: "Meetings and other days" },
  { key: "task", label: "Task deadlines" },
  { key: "project_start", label: "Project start" },
  { key: "project_end", label: "Project wrap" },
];

const addDays = (iso: string, n: number) =>
  new Date(Date.parse(iso + "T00:00:00Z") + n * 86_400_000)
    .toISOString()
    .slice(0, 10);
const mondayOf = (iso: string) =>
  addDays(iso, -((new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7));
const rangeOf = (mode: Mode, anchor: string) => {
  const { year, month } = monthOf(anchor);
  return mode === "month"
    ? monthGrid(year, month)
    : Array.from({ length: 7 }, (_, i) => addDays(mondayOf(anchor), i));
};

export function CalendarBoard({
  today,
  initial,
  projects: activeProjects,
  people,
  canCreate,
  userId,
}: {
  today: string;
  initial: Data;
  projects: CalendarProject[];
  people: CalendarPerson[];
  canCreate: boolean;
  userId: string;
}) {
  const [mode, setMode] = useState<Mode>("month");
  const [anchor, setAnchor] = useState(today);
  const [data, setData] = useState<Data>(initial);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [project, setProject] = useState("");
  const [onlyMine, setOnlyMine] = useState(false);
  const [draft, setDraft] = useState<{
    date: string;
    projectId: string;
  } | null>(null);
  const [createdMessage, setCreatedMessage] = useState<string | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const latest = useRef(0);

  const { year, month } = monthOf(anchor);
  const dates = useMemo(() => rangeOf(mode, anchor), [mode, anchor]);

  async function load(next: Mode, nextAnchor: string) {
    const range = rangeOf(next, nextAnchor);
    setMode(next);
    setAnchor(nextAnchor);
    const ticket = ++latest.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/calendar?from=${range[0]}&to=${range[range.length - 1]}`,
        { headers: { accept: "application/json" } },
      );
      const body = await res.json().catch(() => null);
      if (ticket !== latest.current) return;
      if (!res.ok || !body?.data)
        throw new Error(
          body?.error?.message ?? "The calendar could not be loaded.",
        );
      setData(body.data);
    } catch (e) {
      if (ticket === latest.current)
        setError(
          e instanceof Error ? e.message : "The calendar could not be loaded.",
        );
    } finally {
      if (ticket === latest.current) setLoading(false);
    }
  }

  const step = (n: number) =>
    load(
      mode,
      mode === "month"
        ? new Date(Date.UTC(year, month + n, 1)).toISOString().slice(0, 10)
        : addDays(anchor, 7 * n),
    );
  const projects = useMemo(
    () =>
      [
        ...new Map([
          ...data.events.map((e) => [e.projectId, e.projectTitle] as const),
          ...activeProjects.map((p) => [p.id, p.title] as const),
        ]).entries(),
      ].sort((a, b) => a[1].localeCompare(b[1])),
    [data.events, activeProjects],
  );
  const visible = useMemo(
    () =>
      data.events.filter(
        (e) =>
          !hidden.has(e.type) &&
          (!project || e.projectId === project) &&
          (!onlyMine || e.type !== "task" || e.mine),
      ),
    [data.events, hidden, project, onlyMine],
  );
  const byDate = useMemo(() => {
    const m = new Map<string, CalendarEvent[]>();
    for (const e of visible) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return m;
  }, [visible]);
  const title =
    mode === "month"
      ? fmtMonth(year, month)
      : `${fmtShort(dates[0])} – ${fmtShort(dates[6])}`;
  const toggle = (k: string) =>
    setHidden((h) => {
      const n = new Set(h);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const openTask = (date: string, trigger: HTMLButtonElement | null) => {
    if (!canCreate) return;
    openerRef.current = trigger;
    setDraft({ date, projectId: project });
  };
  const closeTask = () => {
    setDraft(null);
    requestAnimationFrame(() => openerRef.current?.focus());
  };
  const taskCreated = (task: TaskView, chosen: CalendarProject) => {
    const date = task.dueDate!;
    const mine = task.assignees.some((a) => a.userId === userId);
    const event: CalendarEvent = {
      id: `task-${task.id}`,
      type: "task",
      date,
      title: task.title,
      projectId: chosen.id,
      projectTitle: chosen.title,
      href: `/projects/${chosen.id}/tasks`,
      detail: task.priority === "normal" ? null : `${task.priority} priority`,
      done: task.status === "done",
      mine,
    };
    setData((current) => ({
      ...current,
      events: [...current.events.filter((e) => e.id !== event.id), event],
    }));
    setHidden((current) => {
      const next = new Set(current);
      next.delete("task");
      return next;
    });
    if (project && project !== chosen.id) setProject(chosen.id);
    if (onlyMine && !mine) setOnlyMine(false);
    setCreatedMessage(`“${task.title}” added for ${fmtDate(date)}.`);
    closeTask();
    void load(mode, date);
  };

  return (
    <div data-testid="global-calendar">
      <div className={styles.bar}>
        <div className={styles.nav}>
          <Button
            onClick={() => step(-1)}
            aria-label={mode === "month" ? "Previous month" : "Previous week"}
          >
            <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          </Button>
          <Button
            onClick={() => step(1)}
            aria-label={mode === "month" ? "Next month" : "Next week"}
          >
            <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </Button>
          <Button onClick={() => load(mode, today)}>Today</Button>
          <h2 aria-live="polite">{title}</h2>
        </div>
        <div className={styles.toolbarActions}>
          {canCreate && (
            <Button
              onClick={(e) =>
                openTask(
                  dates.includes(today)
                    ? today
                    : mode === "month"
                      ? anchor.slice(0, 7) + "-01"
                      : dates[0],
                  e.currentTarget,
                )
              }
            >
              <Plus size={14} />
              New task
            </Button>
          )}
          <div className={styles.modes} role="group" aria-label="View">
            {(["month", "week"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                className={cn(styles.mode, mode === m && styles.modeOn)}
                onClick={() => load(m, anchor)}
              >
                {m === "month" ? "Month" : "Week"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className={styles.filters}>
        <label className={styles.field}>
          <span>Project</span>
          <select value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="">All projects</option>
            {projects.map(([id, t]) => (
              <option key={id} value={id}>
                {t}
              </option>
            ))}
          </select>
        </label>
        {TYPES.map((t) => (
          <label
            key={t.key}
            className={cn(styles.chip, !hidden.has(t.key) && styles.chipOn)}
          >
            <input
              type="checkbox"
              checked={!hidden.has(t.key)}
              onChange={() => toggle(t.key)}
            />
            <span
              className={cn(styles.dot, styles[`t_${t.key}`])}
              aria-hidden="true"
            />
            {t.label}
          </label>
        ))}
        <label className={cn(styles.chip, onlyMine && styles.chipOn)}>
          <input
            type="checkbox"
            checked={onlyMine}
            onChange={(e) => setOnlyMine(e.target.checked)}
          />
          Only my tasks
        </label>
      </div>

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {data.truncated && (
        <p className={styles.note}>
          Very busy range: only the first events are shown. Narrow it with a
          project filter.
        </p>
      )}
      {createdMessage && (
        <p className={styles.createdMessage} role="status">
          <Check size={14} />
          {createdMessage}
        </p>
      )}

      <div className={styles.wrap} aria-busy={loading}>
        <div className={styles.grid} role="grid" aria-label={title}>
          {WEEKDAYS.map((w) => (
            <div key={w} className={styles.head} role="columnheader">
              {w}
            </div>
          ))}
          {dates.map((date) => {
            const list = byDate.get(date) ?? [];
            const out =
              mode === "month" && Number(date.slice(5, 7)) - 1 !== month;
            return (
              <div
                key={date}
                role="gridcell"
                data-date={date}
                className={cn(
                  styles.cell,
                  canCreate && styles.canAdd,
                  out && styles.out,
                  date === today && styles.today,
                  mode === "week" && styles.weekCell,
                )}
                onClick={(e) => {
                  const target = e.target as HTMLElement;
                  if (
                    target === e.currentTarget ||
                    target.closest("[data-day-header]")
                  ) {
                    openTask(
                      date,
                      e.currentTarget.querySelector<HTMLButtonElement>(
                        '[data-testid="calendar-add-task"]',
                      ),
                    );
                  }
                }}
              >
                <div className={styles.dayHeader} data-day-header>
                  <span className={styles.num}>
                    {date.slice(8).replace(/^0/, "")}
                  </span>
                  {canCreate && (
                    <button
                      type="button"
                      className={styles.addTask}
                      aria-label={`Add task on ${fmtDate(date)}`}
                      data-testid="calendar-add-task"
                      onClick={(e) => {
                        e.stopPropagation();
                        openTask(date, e.currentTarget);
                      }}
                    >
                      <Plus size={13} />
                      <span>Add task</span>
                    </button>
                  )}
                </div>
                {list.map((e) => (
                  <Link
                    key={e.id}
                    href={e.href}
                    className={cn(
                      styles.event,
                      styles[`t_${e.type}`],
                      e.done && styles.done,
                    )}
                    data-testid="cal-event"
                    title={`${e.projectTitle}: ${e.title}${e.detail ? ` (${e.detail})` : ""}`}
                  >
                    <strong>{e.title}</strong>
                    <span>{e.projectTitle}</span>
                    {mode === "week" && e.detail && <span>{e.detail}</span>}
                  </Link>
                ))}
              </div>
            );
          })}
        </div>
      </div>
      {data.events.length === 0 && !loading && !error && (
        <p className={styles.note}>
          {canCreate
            ? "Your calendar is clear. Click a day or its + button to add a task."
            : `Nothing is dated in this ${mode}. Shooting days, task deadlines and project dates will show up here.`}
        </p>
      )}
      {draft && (
        <CalendarTaskDialog
          key={draft.date}
          date={draft.date}
          projectId={draft.projectId}
          projects={activeProjects}
          people={people}
          onClose={closeTask}
          onCreated={taskCreated}
        />
      )}
    </div>
  );
}
