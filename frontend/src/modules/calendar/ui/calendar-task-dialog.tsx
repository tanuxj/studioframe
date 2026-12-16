"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronDown, Plus } from "lucide-react";
import { Dialog } from "@/components/dialogs/dialog";
import { Banner } from "@/components/feedback/banner";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api-client";
import type { TaskView } from "@/modules/tasks/service";
import { fmtDate } from "@/modules/schedule/ui/format";
import styles from "./calendar-board.module.css";

export type CalendarProject = { id: string; title: string };
export type CalendarPerson = { userId: string; name: string };

export function CalendarTaskDialog({
  date,
  projectId,
  projects,
  people,
  onClose,
  onCreated,
}: {
  date: string;
  projectId: string;
  projects: CalendarProject[];
  people: CalendarPerson[];
  onClose: () => void;
  onCreated: (task: TaskView, project: CalendarProject) => void;
}) {
  const [title, setTitle] = useState("");
  const [project, setProject] = useState(
    projects.some((p) => p.id === projectId)
      ? projectId
      : projects.length === 1
        ? projects[0].id
        : "",
  );
  const [dueDate, setDueDate] = useState(date);
  const [assignee, setAssignee] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("normal");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const pendingRef = useRef(false);
  const close = () => {
    if (!pendingRef.current) onClose();
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pendingRef.current) return;
    const chosen = projects.find((p) => p.id === project);
    if (!chosen) {
      setFields({ project: "Choose a project for this task." });
      return;
    }
    pendingRef.current = true;
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const task = await api<TaskView>("POST", `/projects/${chosen.id}/tasks`, {
        title: title.trim(),
        dueDate,
        priority,
        description: description.trim(),
        assigneeIds: assignee ? [assignee] : [],
      });
      onCreated(task, chosen);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "The task could not be created. Please try again.",
      );
      if (err instanceof ApiError) setFields(err.fields ?? {});
    } finally {
      pendingRef.current = false;
      setBusy(false);
    }
  }

  if (!projects.length)
    return (
      <Dialog
        open
        title="Add a task"
        onClose={close}
        actions={<Button onClick={close}>Close</Button>}
      >
        <p className={styles.taskIntro}>
          Tasks belong to a project. Add an active project to your workspace,
          then choose a date to plan its work.
        </p>
        <Link href="/projects" className={styles.projectLink}>
          Go to projects
        </Link>
      </Dialog>
    );

  return (
    <Dialog open title="Add a task" onClose={close}>
      <div className={styles.taskDate}>
        <CalendarDays size={17} />
        <span>{fmtDate(date)}</span>
      </div>
      <form className={styles.taskForm} onSubmit={submit}>
        {error && <Banner tone="error">{error}</Banner>}
        <fieldset disabled={busy} className={styles.taskFields}>
          <Field label="Task title" error={fields.title}>
            <Input
              autoFocus
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Review the shot list…"
            />
          </Field>
          <Field label="Project" error={fields.project}>
            <Select
              required
              value={project}
              onChange={(e) => setProject(e.target.value)}
            >
              <option value="" disabled>
                Choose a project
              </option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </Select>
          </Field>
          <div className={styles.taskPair}>
            <Field label="Due date" error={fields.dueDate}>
              <Input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </Field>
            <Field label="Assign to" error={fields.assigneeIds}>
              <Select
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
              >
                <option value="">Unassigned</option>
                {people.map((p) => (
                  <option key={p.userId} value={p.userId}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <details className={styles.taskDetails}>
            <summary>
              Details & priority
              <ChevronDown size={14} />
            </summary>
            <div>
              <Field label="Details" error={fields.description}>
                <Textarea
                  rows={3}
                  maxLength={4000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="A little context for the team…"
                />
              </Field>
              <Field label="Priority" error={fields.priority}>
                <Select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                >
                  {["low", "normal", "high", "urgent"].map((p) => (
                    <option key={p} value={p}>
                      {p[0].toUpperCase() + p.slice(1)}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </details>
        </fieldset>
        <p className={styles.taskIntro}>
          Saved to your project’s task board and this calendar.
        </p>
        <div className={styles.taskActions}>
          <Button disabled={busy} onClick={close}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={busy}
            disabled={!title.trim() || !project || !dueDate}
          >
            <Plus size={14} />
            Create task
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
