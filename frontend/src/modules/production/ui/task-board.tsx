"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { Banner } from "@/components/feedback/banner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { DEPARTMENTS } from "@/modules/breakdown/categories";
import type { TaskView, MyTaskView } from "@/modules/tasks/service";
import { EntityDialog, type FieldDef, type Values } from "./entity-dialog";
import styles from "./production.module.css";

export const COLUMNS = [["todo", "To do"], ["in_progress", "In progress"], ["done", "Done"]] as const;
const PRIORITIES = [["low", "Low"], ["normal", "Normal"], ["high", "High"], ["urgent", "Urgent"]] as const;
type Person = { userId: string; name: string };

const today = () => new Date().toISOString().slice(0, 10);
const isLate = (t: { dueDate: string | null; status: string }) => !!t.dueDate && t.status !== "done" && t.dueDate < today();

function fields(people: Person[]): FieldDef[] {
  return [
    { name: "title", label: "Title", required: true, maxLength: 200 },
    { name: "description", label: "Details", type: "textarea", maxLength: 4000 },
    { name: "assignee", label: "Assigned to", type: "select", options: [{ value: "", label: "Nobody yet" }, ...people.map((p) => ({ value: p.userId, label: p.name }))], pair: true },
    { name: "priority", label: "Priority", type: "select", options: PRIORITIES.map(([value, label]) => ({ value, label })), pair: true },
    { name: "dueDate", label: "Due date", type: "date", pair: true },
    { name: "department", label: "Department", type: "select", options: [{ value: "", label: "None" }, ...DEPARTMENTS.map((d) => ({ value: d, label: d }))], pair: true },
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

export function TaskBoard({ projectId, userId, tasks, canCreate, people, archived }: { projectId: string; userId: string; tasks: TaskView[]; canCreate: boolean; people: Person[]; archived: boolean }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<{ task?: TaskView; n: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [mine, setMine] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const editable = !archived;

  async function move(t: TaskView, status: string) {
    if (t.status === status || t.access === "none") return;
    setError(null);
    setPending(t.id);
    try {
      await api("PATCH", `/tasks/${t.id}`, { status });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not move the task.");
    } finally {
      setPending(null);
    }
  }
  async function save(v: Values) {
    const body = { title: v.title, description: v.description === "" ? (dialog?.task ? null : undefined) : v.description, priority: v.priority, dueDate: v.dueDate === "" ? null : v.dueDate, department: v.department === "" ? null : v.department, assigneeIds: v.assignee ? [v.assignee] : [] };
    if (dialog?.task) await api("PATCH", `/tasks/${dialog.task.id}`, body);
    else {
      const { dueDate, department, ...rest } = body;
      await api("POST", `/projects/${projectId}/tasks`, { ...rest, ...(dueDate ? { dueDate } : {}), ...(department ? { department } : {}) });
    }
    setDialog(null);
    router.refresh();
  }
  async function remove(t: TaskView) {
    if (!confirm(`Delete “${t.title}”?`)) return;
    setError(null);
    try {
      await api("DELETE", `/tasks/${t.id}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete the task.");
    }
  }

  return (
    <>
      <div className={styles.toolbar}>
        <label className={styles.check}>
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Only tasks assigned to me
        </label>
        <span className={styles.grow} />
        {canCreate && editable && (
          <Button variant="primary" onClick={() => setDialog({ n: Date.now() })}>
            New task
          </Button>
        )}
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      {tasks.length === 0 ? (
        <EmptyState title="No tasks yet" description={canCreate ? "Add a task and give it to someone. They are notified when it is assigned." : "Nothing has been assigned yet."} />
      ) : (
        <div className={styles.board}>
          {COLUMNS.map(([status, title]) => {
            const col = tasks.filter((t) => t.status === status && (!mine || t.assignees.some((x) => x.userId === userId)));
            return (
              <section
                key={status}
                aria-label={title}
                className={`${styles.col} ${over === status ? styles.over : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(status);
                }}
                onDragLeave={() => setOver(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setOver(null);
                  const t = tasks.find((x) => x.id === e.dataTransfer.getData("text/plain"));
                  if (t) move(t, status);
                }}
              >
                <h2>
                  {title} <span>{col.length}</span>
                </h2>
                {col.map((t) => (
                  <article key={t.id} className={`${styles.task} ${styles[`p_${t.priority}`]}`} draggable={t.access !== "none" && editable} onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)} aria-busy={pending === t.id}>
                    <strong>{t.title}</strong>
                    {t.description && <span className={styles.muted}>{t.description.length > 140 ? `${t.description.slice(0, 140)}…` : t.description}</span>}
                    <div className={styles.meta}>
                      {t.assignees.length > 0 ? <span>{t.assignees.map((a) => a.name).join(", ")}</span> : <span>Unassigned</span>}
                      {t.dueDate && <span className={isLate(t) ? styles.late : undefined}>Due {t.dueDate}</span>}
                      {t.department && <span>{t.department}</span>}
                      {t.priority === "urgent" && <span className={`${styles.pill} ${styles.bad}`}>Urgent</span>}
                      {t.priority === "high" && <span className={`${styles.pill} ${styles.warn}`}>High</span>}
                    </div>
                    {t.excerpt && t.scriptId && <span className={styles.muted}>From the script: “{t.excerpt.slice(0, 80)}”</span>}
                    {editable && t.access !== "none" && (
                      <div className={styles.actions}>
                        <select aria-label={`Move ${t.title}`} value={t.status} onChange={(e) => move(t, e.target.value)}>
                          {COLUMNS.map(([v, l]) => (
                            <option key={v} value={v}>
                              {l}
                            </option>
                          ))}
                        </select>
                        {t.access === "full" && (
                          <>
                            <button className={styles.link} onClick={() => setDialog({ task: t, n: Date.now() })}>
                              Edit
                            </button>
                            <button className={`${styles.link} ${styles.danger}`} onClick={() => remove(t)}>
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </section>
            );
          })}
        </div>
      )}
      {dialog && <EntityDialog key={dialog.n} open title={dialog.task ? "Edit task" : "New task"} fields={fields(people)} initial={initialOf(dialog.task)} onClose={() => setDialog(null)} onSubmit={save} />}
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
      await api("PATCH", `/tasks/${t.id}`, { status: t.status === "done" ? "todo" : "done" });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the task.");
    } finally {
      setPending(null);
    }
  }
  const row = (t: MyTaskView) => (
    <li key={t.id} className={t.status === "done" ? styles.done : undefined}>
      <input type="checkbox" aria-label={`Mark “${t.title}” ${t.status === "done" ? "not done" : "done"}`} checked={t.status === "done"} disabled={pending === t.id} onChange={() => toggle(t)} />
      <span className={styles.grow}>
        <span className={styles.title}>{t.title}</span>
        <span className={styles.muted}>
          <Link href={`/projects/${t.projectId}/tasks`}>{t.projectTitle}</Link>
          {t.dueDate && <span className={isLate(t) ? styles.late : undefined}> · Due {t.dueDate}</span>}
          {t.department && ` · ${t.department}`}
        </span>
      </span>
      {t.priority === "urgent" && <span className={`${styles.pill} ${styles.bad}`}>Urgent</span>}
      {t.priority === "high" && <span className={`${styles.pill} ${styles.warn}`}>High</span>}
      {t.status === "in_progress" && <span className={styles.pill}>In progress</span>}
    </li>
  );
  if (tasks.length === 0) return <EmptyState title="Nothing assigned to you" description="Tasks that are given to you show up here, from every project." />;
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
