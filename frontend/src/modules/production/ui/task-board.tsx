"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  CalendarDays,
  Check,
  Circle,
  Columns3,
  GripVertical,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserRound,
} from "lucide-react";
import { Menu } from "@/components/ui/menu";
import { Dialog } from "@/components/dialogs/dialog";
import { ProjectCalendar } from "@/modules/calendar/ui/project-calendar";
import { fmtShort } from "@/modules/schedule/ui/format";
import board from "./task-board.module.css";
import { EmptyState } from "@/components/feedback/empty-state";
import { Banner } from "@/components/feedback/banner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { DEPARTMENTS } from "@/modules/breakdown/categories";
import type { TaskView, MyTaskView } from "@/modules/tasks/service";
import { EntityDialog, type FieldDef, type Values } from "./entity-dialog";
import styles from "./production.module.css";

export const COLUMNS = [
  ["todo", "To do"],
  ["in_progress", "In progress"],
  ["done", "Done"],
] as const;
const PRIORITIES = [
  ["low", "Low"],
  ["normal", "Normal"],
  ["high", "High"],
  ["urgent", "Urgent"],
] as const;
type Person = { userId: string; name: string };

const today = () => new Date().toISOString().slice(0, 10);
const isLate = (t: { dueDate: string | null; status: string }) =>
  !!t.dueDate && t.status !== "done" && t.dueDate < today();

function fields(people: Person[]): FieldDef[] {
  return [
    { name: "title", label: "Title", required: true, maxLength: 200 },
    {
      name: "description",
      label: "Details",
      type: "textarea",
      maxLength: 4000,
    },
    {
      name: "assignee",
      label: "Assigned to",
      type: "select",
      options: [
        { value: "", label: "Nobody yet" },
        ...people.map((p) => ({ value: p.userId, label: p.name })),
      ],
    },
    {
      name: "priority",
      label: "Priority",
      type: "select",
      options: PRIORITIES.map(([value, label]) => ({ value, label })),
      pair: true,
    },
    { name: "dueDate", label: "Due date", type: "date" },
    {
      name: "department",
      label: "Department",
      type: "select",
      options: [
        { value: "", label: "None" },
        ...DEPARTMENTS.map((d) => ({ value: d, label: d })),
      ],
      pair: true,
    },
  ];
}
const initialOf = (t?: TaskView): Values => ({
  title: t?.title ?? "",
  description: t?.description ?? "",
  assignee: t?.assignees[0]?.userId ?? "",
  priority: t?.priority ?? "normal",
  dueDate: t?.dueDate ?? "",
  department: t?.department ?? "",
});

export function TaskBoard({
  projectTitle,
  projectId,
  userId,
  tasks,
  canCreate,
  people,
  archived,
}: {
  projectTitle: string;
  projectId: string;
  userId: string;
  tasks: TaskView[];
  canCreate: boolean;
  people: Person[];
  archived: boolean;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<{ task?: TaskView; n: number } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [mine, setMine] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const editable = !archived;
  const [view, setView] = useState<"board" | "calendar">("board");
  const [query, setQuery] = useState("");
  const [deleting, setDeleting] = useState<TaskView | null>(null);
  const dragged = useRef<string | null>(null);
  const busy = useRef(false);
  const shown = tasks.filter(
    (t) =>
      (!mine || t.assignees.some((x) => x.userId === userId)) &&
      (!query.trim() ||
        `${t.title} ${t.description ?? ""} ${t.assignees.map((a) => a.name).join(" ")}`
          .toLowerCase()
          .includes(query.trim().toLowerCase())),
  );

  async function move(t: TaskView, status: string) {
    if (t.status === status || t.access === "none" || !editable || busy.current)
      return;
    busy.current = true;
    setError(null);
    setPending(t.id);
    try {
      await api("PATCH", `/tasks/${t.id}`, { status });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not move the task.");
    } finally {
      setPending(null);
      busy.current = false;
    }
  }
  async function save(v: Values) {
    const body = {
      title: v.title,
      description:
        v.description === ""
          ? dialog?.task
            ? null
            : undefined
          : v.description,
      priority: v.priority,
      dueDate: v.dueDate === "" ? null : v.dueDate,
      department: v.department === "" ? null : v.department,
      assigneeIds: v.assignee ? [v.assignee] : [],
    };
    if (dialog?.task) await api("PATCH", `/tasks/${dialog.task.id}`, body);
    else {
      const { dueDate, department, ...rest } = body;
      await api("POST", `/projects/${projectId}/tasks`, {
        ...rest,
        ...(dueDate ? { dueDate } : {}),
        ...(department ? { department } : {}),
      });
    }
    setDialog(null);
    router.refresh();
  }
  async function remove(t: TaskView) {
    if (busy.current || !editable || t.access !== "full") return;
    busy.current = true;
    setPending(t.id);
    setError(null);
    try {
      await api("DELETE", `/tasks/${t.id}`);
      setDeleting(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete the task.");
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  return (
    <>
      <div className={board.toolbar}>
        <div className={board.views} role="group" aria-label="Task view">
          <button
            type="button"
            aria-pressed={view === "board"}
            onClick={() => setView("board")}
          >
            <Columns3 size={14} /> Board
          </button>
          <button
            type="button"
            aria-pressed={view === "calendar"}
            onClick={() => setView("calendar")}
          >
            <CalendarDays size={14} /> Calendar
          </button>
        </div>
        {view === "board" && (
          <>
            <label className={board.search}>
              <Search size={14} />
              <input
                aria-label="Search tasks"
                placeholder="Find a task…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <label className={board.mine}>
              <input
                type="checkbox"
                checked={mine}
                onChange={(e) => setMine(e.target.checked)}
              />{" "}
              Assigned to me
            </label>
          </>
        )}
        <span className={board.grow} />
        {canCreate && editable && view === "board" && (
          <Button
            variant="primary"
            onClick={() => setDialog({ n: Date.now() })}
          >
            <Plus size={14} /> New task
          </Button>
        )}
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      {view === "calendar" ? (
        <ProjectCalendar
          onTaskChange={() => router.refresh()}
          projectId={projectId}
          projectTitle={projectTitle}
          today={today()}
          userId={userId}
          canCreate={canCreate && editable}
          people={people}
        />
      ) : (
        <>
          <div className={board.summary}>
            <span>
              {shown.filter((t) => t.status !== "done").length} open ·{" "}
              {shown.filter((t) => t.status === "done").length} completed
            </span>
            <span>Drag cards between columns to update their status</span>
          </div>
          <div className={board.board}>
            {COLUMNS.map(([status, title]) => {
              const col = shown.filter((t) => t.status === status);
              return (
                <section
                  key={status}
                  aria-label={title}
                  data-status={status}
                  className={`${board.column} ${over === status ? board.over : ""}`}
                  onDragOver={(e) => {
                    if (dragged.current && !busy.current) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      setOver(status);
                    }
                  }}
                  onDragLeave={(e) => {
                    if (
                      !e.currentTarget.contains(e.relatedTarget as Node | null)
                    )
                      setOver(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setOver(null);
                    const task = tasks.find((t) => t.id === dragged.current);
                    dragged.current = null;
                    if (task) void move(task, status);
                  }}
                >
                  <div className={board.columnHeader}>
                    <h2>
                      <span className={board.statusDot} />
                      {title}
                      <span className={board.count}>{col.length}</span>
                    </h2>
                    {canCreate && editable && status === "todo" && (
                      <button
                        type="button"
                        aria-label="Add a task to To do"
                        onClick={() => setDialog({ n: Date.now() })}
                      >
                        <Plus size={15} />
                      </button>
                    )}
                  </div>
                  {col.map((t) => (
                    <article
                      key={t.id}
                      className={board.card}
                      data-priority={t.priority}
                      draggable={editable && t.access !== "none" && !pending}
                      onDragStart={(e) => {
                        dragged.current = t.id;
                        e.dataTransfer.setData("text/plain", t.id);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onDragEnd={() => {
                        dragged.current = null;
                        setOver(null);
                      }}
                      aria-busy={pending === t.id}
                    >
                      <div className={board.cardTop}>
                        <button
                          type="button"
                          className={board.complete}
                          aria-label={`Mark ${t.title} ${t.status === "done" ? "not done" : "done"}`}
                          aria-pressed={t.status === "done"}
                          disabled={
                            !editable || t.access === "none" || !!pending
                          }
                          onClick={() =>
                            void move(t, t.status === "done" ? "todo" : "done")
                          }
                        >
                          {t.status === "done" ? (
                            <Check size={15} />
                          ) : (
                            <Circle size={15} />
                          )}
                        </button>
                        <strong
                          className={
                            t.status === "done" ? board.finished : undefined
                          }
                        >
                          {t.title}
                        </strong>
                        {editable && t.access !== "none" && (
                          <Menu
                            label={`Actions for ${t.title}`}
                            trigger={<MoreHorizontal size={17} />}
                            triggerClassName={board.more}
                            entries={[
                              ...(t.access === "full"
                                ? [
                                    {
                                      kind: "item" as const,
                                      label: "Edit task",
                                      icon: <Pencil size={14} />,
                                      disabled: !!pending,
                                      onSelect: () =>
                                        setDialog({ task: t, n: Date.now() }),
                                    },
                                    {
                                      kind: "item" as const,
                                      label: "Change due date",
                                      icon: <CalendarDays size={14} />,
                                      disabled: !!pending,
                                      onSelect: () =>
                                        setDialog({ task: t, n: Date.now() }),
                                    },
                                    { kind: "separator" as const },
                                    {
                                      kind: "item" as const,
                                      label: "Delete task",
                                      icon: <Trash2 size={14} />,
                                      disabled: !!pending,
                                      onSelect: () => setDeleting(t),
                                    },
                                  ]
                                : [
                                    {
                                      kind: "label" as const,
                                      text: "You can update the status below",
                                    },
                                  ]),
                            ]}
                          />
                        )}
                      </div>
                      {t.description && (
                        <p className={board.description}>
                          {t.description.length > 140
                            ? `${t.description.slice(0, 140)}…`
                            : t.description}
                        </p>
                      )}
                      <div className={board.tags}>
                        {t.priority !== "normal" && (
                          <span
                            className={board.priority}
                            data-priority={t.priority}
                          >
                            {t.priority}
                          </span>
                        )}
                        {t.department && <span>{t.department}</span>}
                      </div>
                      {t.excerpt && t.scriptId && (
                        <p className={board.excerpt}>
                          From the script · {t.excerpt.slice(0, 80)}
                        </p>
                      )}
                      <div className={board.metadata}>
                        <span
                          className={board.assignee}
                          title={
                            t.assignees.map((a) => a.name).join(", ") ||
                            "Unassigned"
                          }
                        >
                          <span className={board.avatar}>
                            {t.assignees.length ? (
                              t.assignees[0].name.slice(0, 1)
                            ) : (
                              <UserRound size={11} />
                            )}
                          </span>
                          {t.assignees.length
                            ? t.assignees.map((a) => a.name).join(", ")
                            : "Unassigned"}
                        </span>
                        {t.dueDate && (
                          <span
                            className={isLate(t) ? board.overdue : undefined}
                          >
                            <CalendarDays size={12} />
                            {fmtShort(t.dueDate)}
                          </span>
                        )}
                      </div>
                      {editable && t.access !== "none" && (
                        <div className={board.cardFooter}>
                          <Menu
                            label={`Move ${t.title}`}
                            align="left"
                            trigger={
                              <>
                                <span className={board.statusDot} />
                                {COLUMNS.find(([key]) => key === t.status)?.[1]}
                              </>
                            }
                            triggerClassName={board.statusButton}
                            entries={COLUMNS.map(([value, label]) => ({
                              kind: "item",
                              label,
                              checked: t.status === value,
                              disabled: !!pending,
                              onSelect: () => void move(t, value),
                            }))}
                          />
                          <GripVertical size={13} aria-hidden="true" />
                        </div>
                      )}
                    </article>
                  ))}
                  {!col.length && (
                    <div className={board.emptyColumn}>
                      <Circle size={19} strokeWidth={1.3} />
                      <p>
                        {status === "todo"
                          ? query || mine
                            ? "No matching tasks"
                            : "Room for your next idea"
                          : status === "in_progress"
                            ? "Ready when your crew is"
                            : "Good work will land here"}
                      </p>
                      {status === "todo" &&
                        canCreate &&
                        editable &&
                        !query &&
                        !mine && (
                          <button
                            type="button"
                            onClick={() => setDialog({ n: Date.now() })}
                          >
                            Add your first task <Plus size={12} />
                          </button>
                        )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}
      {deleting && (
        <Dialog
          open
          title="Delete task?"
          onClose={() => {
            if (!pending) setDeleting(null);
          }}
          actions={
            <>
              <Button disabled={!!pending} onClick={() => setDeleting(null)}>
                Keep task
              </Button>
              <Button
                variant="primary"
                disabled={!!pending}
                onClick={() => void remove(deleting)}
              >
                {pending ? "Deleting…" : "Delete task"}
              </Button>
            </>
          }
        >
          <p>“{deleting.title}” will be removed from the board and calendar.</p>
          {error && <Banner tone="error">{error}</Banner>}
        </Dialog>
      )}
      {dialog && (
        <EntityDialog
          key={dialog.n}
          open
          title={dialog.task ? "Edit task" : "New task"}
          fields={fields(people)}
          initial={initialOf(dialog.task)}
          onClose={() => setDialog(null)}
          onSubmit={save}
        />
      )}
    </>
  );
}

/** My Tasks: the caller's own work across projects. Ticking a task finishes it; unticking reopens it. */
export function MyTasksList({ tasks }: { tasks: MyTaskView[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const open = tasks.filter((t) => t.status !== "done");
  const done = tasks.filter((t) => t.status === "done");

  async function toggle(t: MyTaskView) {
    setError(null);
    setPending(t.id);
    try {
      await api("PATCH", `/tasks/${t.id}`, {
        status: t.status === "done" ? "todo" : "done",
      });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the task.");
    } finally {
      setPending(null);
    }
  }
  const row = (t: MyTaskView) => (
    <li key={t.id} className={t.status === "done" ? styles.done : undefined}>
      <input
        type="checkbox"
        aria-label={`Mark “${t.title}” ${t.status === "done" ? "not done" : "done"}`}
        checked={t.status === "done"}
        disabled={pending === t.id}
        onChange={() => toggle(t)}
      />
      <span className={styles.grow}>
        <span className={styles.title}>{t.title}</span>
        <span className={styles.muted}>
          <Link href={`/projects/${t.projectId}/tasks`}>{t.projectTitle}</Link>
          {t.dueDate && (
            <span className={isLate(t) ? styles.late : undefined}>
              {" "}
              · Due {t.dueDate}
            </span>
          )}
          {t.department && ` · ${t.department}`}
        </span>
      </span>
      {t.priority === "urgent" && (
        <span className={`${styles.pill} ${styles.bad}`}>Urgent</span>
      )}
      {t.priority === "high" && (
        <span className={`${styles.pill} ${styles.warn}`}>High</span>
      )}
      {t.status === "in_progress" && (
        <span className={styles.pill}>In progress</span>
      )}
    </li>
  );
  if (tasks.length === 0)
    return (
      <EmptyState
        title="Nothing assigned to you"
        description="Tasks that are given to you show up here, from every project."
      />
    );
  return (
    <>
      {error && <Banner tone="error">{error}</Banner>}
      {open.length > 0 && <ul className={styles.list}>{open.map(row)}</ul>}
      {done.length > 0 && (
        <>
          <h2 className={styles.group}>Done ({done.length})</h2>
          <ul className={styles.list}>{done.map(row)}</ul>
        </>
      )}
    </>
  );
}
