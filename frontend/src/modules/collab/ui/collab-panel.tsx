"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/feedback/spinner";
import { DEPARTMENTS } from "@/modules/breakdown/categories";
import { cn } from "@/lib/utils/cn";
import {
  collabApi,
  type Assignable,
  type CommentItem,
  type TaskItem,
} from "./collab-api";
import styles from "./collab.module.css";

export type CollabAccess = {
  userId: string;
  canComment: boolean;
  canTask: boolean;
  canManageComments: boolean;
};
export type CollabAnchor = { id: string; label: string } | null;

const STATUS_LABEL: Record<string, string> = {
  todo: "To do",
  in_progress: "In progress",
  done: "Done",
};
const PRIORITIES = ["low", "normal", "high", "urgent"];
const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const todayIso = () => new Date().toLocaleDateString("en-CA");

/** Highlights the "@Name" tokens of people actually mentioned in a comment. */
function withMentions(body: string, names: string[]): ReactNode {
  if (names.length === 0) return body;
  const escaped = names
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  return body.split(new RegExp(`(@(?:${escaped}))`, "g")).map((part, i) =>
    i % 2 ? (
      <span key={i} className={styles.mention}>
        {part}
      </span>
    ) : (
      part
    ),
  );
}

/**
 * Comments and tasks for one script, in a drawer that stays closed until asked for. It follows
 * `anchor` (the block, row or beat the writer is in) so a note or task made now is pinned there.
 */
export function CollabPanel({
  scriptId,
  access,
  anchor,
  archived,
  onJump,
  pinnable = true,
  compact = false,
}: {
  scriptId: string;
  access: CollabAccess;
  anchor: CollabAnchor;
  archived: boolean;
  onJump?: (anchorId: string) => void;
  /** False for whole-document material (development documents): there is nothing to pin to. */ pinnable?: boolean;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"comments" | "tasks">("comments");
  const [scope, setScope] = useState<"all" | "here">("all");
  const [comments, setComments] = useState<CommentItem[] | null>(null);
  const [tasks, setTasks] = useState<TaskItem[] | null>(null);
  const [people, setPeople] = useState<Assignable[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const loaded = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const [c, t] = await Promise.all([
        collabApi.comments(scriptId),
        collabApi.tasks(scriptId),
      ]);
      setComments(c);
      setTasks(t);
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load.");
    }
  }, [scriptId]);

  // The count on the button needs the data once, even while the drawer is closed.
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    void refresh();
    collabApi.assignable().then(setPeople, () => undefined);
  }, [refresh]);

  const openComments =
    comments?.filter((c) => !c.parentId && !c.resolved).length ?? 0;
  const openTasks = tasks?.filter((t) => t.status !== "done").length ?? 0;
  const total = openComments + openTasks;

  const anchorId = anchor?.id ?? null;
  const here = useCallback(
    (x: { anchorId: string | null; groupId: string | null }) =>
      anchorId !== null && (x.anchorId === anchorId || x.groupId === anchorId),
    [anchorId],
  );
  const shownComments = useMemo(
    () => (comments ?? []).filter((c) => scope === "all" || here(c)),
    [comments, scope, here],
  );
  const shownTasks = useMemo(
    () => (tasks ?? []).filter((t) => scope === "all" || here(t)),
    [tasks, scope, here],
  );

  return (
    <>
      <Button
        className={styles.trigger}
        onClick={() => {
          if (!open) void refresh(); // pick up what others added since the page loaded
          setOpen((o) => !o);
        }}
        aria-label="Comments and tasks"
        title="Comments and tasks"
        aria-expanded={open}
        data-testid="collab-toggle"
      >
        {compact ? <MessageSquare size={16} /> : <>Comments &amp; tasks</>}
        {total > 0 && (
          <span className={styles.badge} data-testid="collab-badge">
            {total}
          </span>
        )}
      </Button>
      {open && (
        <aside
          className={styles.drawer}
          aria-label="Comments and tasks"
          data-testid="collab-drawer"
        >
          <div className={styles.head}>
            <h2>Comments &amp; tasks</h2>
            <button
              type="button"
              className={styles.close}
              aria-label="Close comments and tasks"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </div>
          <div className={styles.tabs} role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "comments"}
              className={cn(styles.tab, tab === "comments" && styles.tabActive)}
              onClick={() => setTab("comments")}
            >
              Comments{openComments > 0 ? ` (${openComments})` : ""}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "tasks"}
              className={cn(styles.tab, tab === "tasks" && styles.tabActive)}
              onClick={() => setTab("tasks")}
            >
              Tasks{openTasks > 0 ? ` (${openTasks})` : ""}
            </button>
          </div>
          {pinnable && (
            <div className={styles.scope}>
              Show
              <button
                type="button"
                className={cn(scope === "all" && styles.scopeOn)}
                aria-pressed={scope === "all"}
                onClick={() => setScope("all")}
              >
                Whole script
              </button>
              <button
                type="button"
                className={cn(scope === "here" && styles.scopeOn)}
                aria-pressed={scope === "here"}
                disabled={!anchor}
                onClick={() => setScope("here")}
              >
                This spot
              </button>
            </div>
          )}
          <div className={styles.body}>
            {loadError && (
              <p className={styles.err} role="alert">
                {loadError}
              </p>
            )}
            {comments === null && !loadError ? (
              <Spinner label="Loading" />
            ) : tab === "comments" ? (
              <CommentsTab
                scriptId={scriptId}
                access={access}
                anchor={anchor}
                archived={archived}
                items={shownComments}
                all={comments ?? []}
                people={people}
                onChange={refresh}
                onJump={onJump}
                pinnable={pinnable}
              />
            ) : (
              <TasksTab
                scriptId={scriptId}
                access={access}
                anchor={anchor}
                archived={archived}
                items={shownTasks}
                people={people}
                onChange={refresh}
                onJump={onJump}
              />
            )}
          </div>
        </aside>
      )}
    </>
  );
}

/** Runs an async action, keeping a busy flag and the message of whatever it threw. */
function useAction() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { error, busy, run, setError };
}

const ErrorLine = ({ message }: { message: string | null }) =>
  message ? (
    <p className={styles.err} role="alert">
      {message}
    </p>
  ) : null;

function MentionPicker({
  people,
  selfId,
  onPick,
}: {
  people: Assignable[];
  selfId: string;
  onPick: (p: Assignable) => void;
}) {
  return (
    <select
      aria-label="Mention someone"
      value=""
      style={{ width: "auto" }}
      onChange={(e) => {
        const p = people.find((x) => x.userId === e.target.value);
        if (p) onPick(p);
      }}
    >
      <option value="">@ Mention…</option>
      {people
        .filter((p) => p.userId !== selfId)
        .map((p) => (
          <option key={p.userId} value={p.userId}>
            {p.name}
          </option>
        ))}
    </select>
  );
}

function CommentsTab({
  scriptId,
  access,
  anchor,
  archived,
  items,
  all,
  people,
  onChange,
  onJump,
  pinnable,
}: {
  scriptId: string;
  access: CollabAccess;
  anchor: CollabAnchor;
  archived: boolean;
  items: CommentItem[];
  all: CommentItem[];
  people: Assignable[];
  onChange: () => Promise<void>;
  onJump?: (id: string) => void;
  pinnable: boolean;
}) {
  const [body, setBody] = useState("");
  const [picked, setPicked] = useState<Assignable[]>([]);
  const [pinned, setPinned] = useState(true);
  const a = useAction();
  const canWrite = access.canComment && !archived;

  // A reply belongs to its thread even when the filter only matched the root.
  const roots = items.filter((c) => !c.parentId);
  const repliesOf = (id: string) => all.filter((c) => c.parentId === id);
  const openRoots = roots.filter((c) => !c.resolved);
  const doneRoots = roots.filter((c) => c.resolved);

  const post = () =>
    a.run(async () => {
      const mentions = picked
        .filter((p) => body.includes(`@${p.name}`))
        .map((p) => p.userId);
      await collabApi.addComment(scriptId, {
        body,
        anchorId: pinned && anchor ? anchor.id : null,
        mentions,
      });
      setBody("");
      setPicked([]);
      await onChange();
    });

  return (
    <>
      {canWrite ? (
        <div className={styles.compose}>
          <textarea
            aria-label="New comment"
            placeholder="Write a comment…"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={4000}
          />
          <div className={styles.row}>
            <MentionPicker
              people={people}
              selfId={access.userId}
              onPick={(p) => {
                setBody(
                  (b) => `${b}${b && !b.endsWith(" ") ? " " : ""}@${p.name} `,
                );
                setPicked((l) =>
                  l.some((x) => x.userId === p.userId) ? l : [...l, p],
                );
              }}
            />
            <span className={styles.grow} />
            <Button
              variant="primary"
              onClick={post}
              loading={a.busy}
              disabled={!body.trim()}
            >
              Comment
            </Button>
          </div>
          {anchor ? (
            <label className={styles.hint}>
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
              />{" "}
              Pin to: {anchor.label}
            </label>
          ) : (
            <p className={styles.hint}>
              {pinnable
                ? "On the whole script. Click into a block to pin a comment to it."
                : "On the whole document."}
            </p>
          )}
          <ErrorLine message={a.error} />
        </div>
      ) : (
        <p className={styles.hint}>
          {archived
            ? "This project is archived, so comments are read-only."
            : "You can read comments but not add them."}
        </p>
      )}
      {openRoots.length === 0 && doneRoots.length === 0 && (
        <p className={styles.empty}>No comments here yet.</p>
      )}
      {openRoots.map((c) => (
        <Thread
          key={c.id}
          scriptId={scriptId}
          root={c}
          replies={repliesOf(c.id)}
          access={access}
          canWrite={canWrite}
          people={people}
          onChange={onChange}
          onJump={onJump}
        />
      ))}
      {doneRoots.length > 0 && (
        <h3 className={styles.sectionTitle}>Resolved ({doneRoots.length})</h3>
      )}
      {doneRoots.map((c) => (
        <Thread
          key={c.id}
          scriptId={scriptId}
          root={c}
          replies={repliesOf(c.id)}
          access={access}
          canWrite={canWrite}
          people={people}
          onChange={onChange}
          onJump={onJump}
        />
      ))}
    </>
  );
}

function Thread({
  scriptId,
  root,
  replies,
  access,
  canWrite,
  people,
  onChange,
  onJump,
}: {
  scriptId: string;
  root: CommentItem;
  replies: CommentItem[];
  access: CollabAccess;
  canWrite: boolean;
  people: Assignable[];
  onChange: () => Promise<void>;
  onJump?: (id: string) => void;
}) {
  const [replying, setReplying] = useState(false);
  const [reply, setReply] = useState("");
  const a = useAction();
  const send = async () => {
    const mentions = people
      .filter((p) => reply.includes(`@${p.name}`))
      .map((p) => p.userId);
    const ok = await a.run(async () => {
      await collabApi.addComment(scriptId, {
        body: reply,
        parentId: root.id,
        mentions,
      });
      await onChange();
    });
    if (ok) {
      setReply("");
      setReplying(false);
    }
  };
  return (
    <div
      className={cn(styles.thread, root.resolved && styles.threadResolved)}
      data-testid="thread"
    >
      {root.excerpt && (
        <button
          type="button"
          className={styles.quote}
          title="Go to this spot"
          onClick={() => root.anchorId && onJump?.(root.anchorId)}
        >
          {root.excerpt}
        </button>
      )}
      <CommentRow
        c={root}
        access={access}
        canWrite={canWrite}
        onChange={onChange}
        extra={
          canWrite && (
            <button
              type="button"
              className={styles.link}
              onClick={() =>
                a.run(async () => {
                  await collabApi.updateComment(root.id, {
                    resolved: !root.resolved,
                  });
                  await onChange();
                })
              }
            >
              {root.resolved ? "Reopen" : "Resolve"}
            </button>
          )
        }
      />
      {replies.map((r) => (
        <div key={r.id} className={styles.reply}>
          <CommentRow
            c={r}
            access={access}
            canWrite={canWrite}
            onChange={onChange}
          />
        </div>
      ))}
      {canWrite && !replying && (
        <button
          type="button"
          className={styles.link}
          onClick={() => setReplying(true)}
        >
          Reply
        </button>
      )}
      {replying && (
        <div className={styles.compose}>
          <textarea
            aria-label="Reply"
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            maxLength={4000}
            autoFocus
          />
          <div className={styles.row}>
            <MentionPicker
              people={people}
              selfId={access.userId}
              onPick={(p) =>
                setReply(
                  (b) => `${b}${b && !b.endsWith(" ") ? " " : ""}@${p.name} `,
                )
              }
            />
            <span className={styles.grow} />
            <Button
              onClick={() => {
                setReplying(false);
                setReply("");
                a.setError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={a.busy}
              disabled={!reply.trim()}
              onClick={send}
            >
              Reply
            </Button>
          </div>
        </div>
      )}
      <ErrorLine message={a.error} />
    </div>
  );
}

function CommentRow({
  c,
  access,
  canWrite,
  onChange,
  extra,
}: {
  c: CommentItem;
  access: CollabAccess;
  canWrite: boolean;
  onChange: () => Promise<void>;
  extra?: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(c.body);
  const a = useAction();
  const mine = c.authorId === access.userId;
  return (
    <div className={styles.comment}>
      <div>
        <span className={styles.who}>{c.authorName ?? "Former member"}</span>
        <span className={styles.when}>
          {when(c.createdAt)}
          {c.edited ? " · edited" : ""}
        </span>
      </div>
      {editing ? (
        <div className={styles.compose}>
          <textarea
            aria-label="Edit comment"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={4000}
          />
          <div className={styles.row}>
            <span className={styles.grow} />
            <Button
              onClick={() => {
                setEditing(false);
                setText(c.body);
                a.setError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={a.busy}
              disabled={!text.trim()}
              onClick={async () => {
                if (
                  await a.run(async () => {
                    await collabApi.updateComment(c.id, { body: text });
                    await onChange();
                  })
                )
                  setEditing(false);
              }}
            >
              Save
            </Button>
          </div>
        </div>
      ) : (
        <p className={styles.text}>
          {withMentions(
            c.body,
            c.mentions.map((m) => m.name),
          )}
        </p>
      )}
      {!editing && (
        <div className={styles.actions}>
          {extra}
          {canWrite && mine && (
            <button
              type="button"
              className={styles.link}
              onClick={() => {
                setText(c.body);
                setEditing(true);
              }}
            >
              Edit
            </button>
          )}
          {canWrite && (mine || access.canManageComments) && (
            <button
              type="button"
              className={cn(styles.link, styles.linkDanger)}
              onClick={() => {
                if (
                  window.confirm(
                    "Delete this comment? A thread's replies go with it.",
                  )
                )
                  void a.run(async () => {
                    await collabApi.deleteComment(c.id);
                    await onChange();
                  });
              }}
            >
              Delete
            </button>
          )}
        </div>
      )}
      <ErrorLine message={a.error} />
    </div>
  );
}

function PeoplePicker({
  people,
  value,
  onChange,
}: {
  people: Assignable[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  if (people.length === 0)
    return <p className={styles.hint}>No one to assign to.</p>;
  return (
    <div className={styles.people} role="group" aria-label="Assign to">
      {people.map((p) => (
        <label key={p.userId}>
          <input
            type="checkbox"
            checked={value.includes(p.userId)}
            onChange={(e) =>
              onChange(
                e.target.checked
                  ? [...value, p.userId]
                  : value.filter((x) => x !== p.userId),
              )
            }
          />
          {p.name}
        </label>
      ))}
    </div>
  );
}

function TasksTab({
  scriptId,
  access,
  anchor,
  archived,
  items,
  people,
  onChange,
  onJump,
}: {
  scriptId: string;
  access: CollabAccess;
  anchor: CollabAnchor;
  archived: boolean;
  items: TaskItem[];
  people: Assignable[];
  onChange: () => Promise<void>;
  onJump?: (id: string) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState("normal");
  const [department, setDepartment] = useState("");
  const [assignees, setAssignees] = useState<string[]>([]);
  const [pinned, setPinned] = useState(true);
  const a = useAction();
  const canCreate = access.canTask && !archived;

  const create = async () => {
    const ok = await a.run(async () => {
      await collabApi.addTask(scriptId, {
        title,
        description,
        dueDate: dueDate || null,
        priority,
        department: department || null,
        assigneeIds: assignees,
        anchorId: pinned && anchor ? anchor.id : null,
      });
      await onChange();
    });
    if (ok) {
      setCreating(false);
      setTitle("");
      setDescription("");
      setDueDate("");
      setPriority("normal");
      setDepartment("");
      setAssignees([]);
    }
  };

  const groups = (["todo", "in_progress", "done"] as const).map((s) => ({
    s,
    list: items.filter((t) => t.status === s),
  }));
  return (
    <>
      {canCreate &&
        (creating ? (
          <div className={styles.compose}>
            <label className={styles.field}>
              Task
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={200}
                placeholder="What needs doing?"
                autoFocus
              />
            </label>
            <label className={styles.field}>
              Details (optional)
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                maxLength={4000}
              />
            </label>
            <div className={styles.row}>
              <label className={cn(styles.field, styles.grow)}>
                Due
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </label>
              <label className={cn(styles.field, styles.grow)}>
                Priority
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p[0].toUpperCase() + p.slice(1)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className={styles.field}>
              Department (optional)
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              >
                <option value="">None</option>
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <div className={styles.field}>
              Assign to
              <PeoplePicker
                people={people}
                value={assignees}
                onChange={setAssignees}
              />
            </div>
            {anchor && (
              <label className={styles.hint}>
                <input
                  type="checkbox"
                  checked={pinned}
                  onChange={(e) => setPinned(e.target.checked)}
                />{" "}
                Pin to: {anchor.label}
              </label>
            )}
            <div className={styles.row}>
              <span className={styles.grow} />
              <Button
                onClick={() => {
                  setCreating(false);
                  a.setError(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                loading={a.busy}
                disabled={!title.trim()}
                onClick={create}
              >
                Add task
              </Button>
            </div>
            <ErrorLine message={a.error} />
          </div>
        ) : (
          <Button
            variant="primary"
            onClick={() => setCreating(true)}
            data-testid="new-task"
          >
            New task
          </Button>
        ))}
      {!canCreate && (
        <p className={styles.hint}>
          {archived
            ? "This project is archived, so tasks are read-only."
            : "You can see tasks given to you and update them, but not create new ones."}
        </p>
      )}
      {items.length === 0 && <p className={styles.empty}>No tasks here yet.</p>}
      {groups.map(({ s, list }) =>
        list.length === 0 ? null : (
          <section
            key={s}
            aria-label={STATUS_LABEL[s]}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-2)",
            }}
          >
            <h3 className={styles.sectionTitle}>
              {STATUS_LABEL[s]} ({list.length})
            </h3>
            {list.map((t) => (
              <TaskCard
                key={t.id}
                t={t}
                people={people}
                archived={archived}
                onChange={onChange}
                onJump={onJump}
              />
            ))}
          </section>
        ),
      )}
    </>
  );
}

function TaskCard({
  t,
  people,
  archived,
  onChange,
  onJump,
}: {
  t: TaskItem;
  people: Assignable[];
  archived: boolean;
  onChange: () => Promise<void>;
  onJump?: (id: string) => void;
}) {
  const [assigning, setAssigning] = useState(false);
  const [picked, setPicked] = useState<string[]>(
    t.assignees.map((x) => x.userId),
  );
  const a = useAction();
  const editable = t.access !== "none" && !archived;
  const late =
    t.dueDate !== null && t.status !== "done" && t.dueDate < todayIso();
  const patch = (p: Record<string, unknown>) =>
    a.run(async () => {
      await collabApi.updateTask(t.id, p);
      await onChange();
    });
  return (
    <div
      className={cn(styles.task, t.status === "done" && styles.taskDone)}
      data-testid="task"
    >
      {t.excerpt && (
        <button
          type="button"
          className={styles.quote}
          title="Go to this spot"
          onClick={() => t.anchorId && onJump?.(t.anchorId)}
        >
          {t.excerpt}
        </button>
      )}
      <p className={styles.taskTitle}>{t.title}</p>
      {t.description && <p className={styles.taskDesc}>{t.description}</p>}
      <div className={styles.chips}>
        {t.priority !== "normal" && (
          <span
            className={cn(
              styles.chip,
              t.priority === "high" && styles.chipHigh,
              t.priority === "urgent" && styles.chipUrgent,
            )}
          >
            {t.priority[0].toUpperCase() + t.priority.slice(1)}
          </span>
        )}
        {t.dueDate && (
          <span className={cn(styles.chip, late && styles.chipLate)}>
            {late ? "Overdue " : "Due "}
            {t.dueDate}
          </span>
        )}
        {t.department && <span className={styles.chip}>{t.department}</span>}
        <span className={styles.chip}>
          {t.assignees.length
            ? t.assignees.map((x) => x.name).join(", ")
            : "Unassigned"}
        </span>
      </div>
      {editable && (
        <div className={styles.row}>
          <select
            aria-label={`Status of ${t.title}`}
            value={t.status}
            disabled={a.busy}
            onChange={(e) => void patch({ status: e.target.value })}
            style={{ width: "auto" }}
          >
            {Object.entries(STATUS_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={styles.link}
            onClick={() => {
              setPicked(t.assignees.map((x) => x.userId));
              setAssigning((v) => !v);
            }}
          >
            {assigning ? "Close" : "Assign"}
          </button>
          {t.access === "full" && (
            <button
              type="button"
              className={cn(styles.link, styles.linkDanger)}
              onClick={() => {
                if (window.confirm(`Delete the task "${t.title}"?`))
                  void a.run(async () => {
                    await collabApi.deleteTask(t.id);
                    await onChange();
                  });
              }}
            >
              Delete
            </button>
          )}
        </div>
      )}
      {assigning && (
        <div className={styles.field}>
          <PeoplePicker people={people} value={picked} onChange={setPicked} />
          <Button
            variant="primary"
            loading={a.busy}
            onClick={async () => {
              await patch({ assigneeIds: picked });
              setAssigning(false);
            }}
          >
            Save people
          </Button>
        </div>
      )}
      <ErrorLine message={a.error} />
    </div>
  );
}
