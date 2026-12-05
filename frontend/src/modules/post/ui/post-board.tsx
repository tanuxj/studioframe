"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/feedback/empty-state";
import { Button } from "@/components/ui/button";
import { EntityDialog, type FieldDef } from "@/modules/production/ui/entity-dialog";
import { api } from "@/lib/api-client";
import { KIND_LABELS, STATUS_LABELS, DECISION_LABELS } from "@/modules/post/model";
import type { ItemSummary } from "@/modules/post/service";
import styles from "./post.module.css";

export type PersonOption = { id: string; name: string };
const KINDS = Object.entries(KIND_LABELS);
export const tone = (s: string) => (s === "approved" || s === "delivered" ? styles.ok : s === "changes_requested" ? styles.bad : s === "in_review" ? styles.warn : s === "todo" ? styles.grey : "");

export function itemFields(people: PersonOption[]): FieldDef[] {
  return [
    { name: "kind", label: "Type", type: "select", options: KINDS.map(([value, label]) => ({ value, label })), pair: true },
    { name: "title", label: "Title", required: true, maxLength: 160, pair: true },
    { name: "description", label: "Details", type: "textarea", maxLength: 4000 },
    { name: "spec", label: "Delivery spec", hint: "For deliverables: format, resolution, loudness, and so on.", type: "textarea", maxLength: 2000 },
    { name: "assigneePersonId", label: "Assigned to", type: "select", options: [{ value: "", label: "Nobody yet" }, ...people.map((p) => ({ value: p.id, label: p.name }))], pair: true },
    { name: "dueDate", label: "Due", type: "date", pair: true },
    { name: "department", label: "Department", maxLength: 60 },
  ];
}
export const itemBody = (v: Record<string, string | boolean>) => ({
  kind: v.kind,
  title: v.title,
  description: String(v.description).trim() || null,
  spec: String(v.spec).trim() || null,
  department: String(v.department).trim() || null,
  assigneePersonId: String(v.assigneePersonId) || null,
  dueDate: String(v.dueDate) || null,
});

/** Every post-production job on the project, grouped by type, with where each one stands. */
export function PostBoard({ projectId, items, people, canEdit, archived }: { projectId: string; items: ItemSummary[]; people: PersonOption[]; canEdit: boolean; archived: boolean }) {
  const router = useRouter();
  const [adding, setAdding] = useState<number | null>(null);
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const editable = canEdit && !archived;
  const shown = items.filter((i) => (!kind || i.kind === kind) && (!status || i.status === status));
  const count = (s: string) => items.filter((i) => i.status === s).length;
  const groups = KINDS.map(([k, label]) => ({ k, label, rows: shown.filter((i) => i.kind === k) })).filter((g) => g.rows.length);

  return (
    <div>
      <div className={styles.summary}>
        {(["todo", "in_progress", "in_review", "changes_requested", "approved", "delivered"] as const).map((s) => (
          <div key={s} className={styles.stat}>
            <span>{STATUS_LABELS[s]}</span>
            <strong>{count(s)}</strong>
          </div>
        ))}
      </div>
      <div className={styles.toolbar}>
        <select aria-label="Filter by type" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">All types</option>
          {KINDS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {Object.entries(STATUS_LABELS).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        <span className={styles.grow} />
        {editable && (
          <Button variant="primary" onClick={() => setAdding(Date.now())}>
            Add item
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState title="Nothing in post-production yet" description={editable ? "Add the edit, VFX shots, sound mix, music, color grade, subtitles and deliverables you need to track." : "Nothing has been added yet."} />
      ) : groups.length === 0 ? (
        <EmptyState title="Nothing matches those filters" description="Change the type or status above." />
      ) : (
        groups.map((g) => (
          <section key={g.k} className={styles.group}>
            <h2>{g.label}</h2>
            <ul className={styles.list}>
              {g.rows.map((i) => (
                <li key={i.id}>
                  <div className={styles.grow}>
                    <Link href={`/projects/${projectId}/post/${i.id}`}>
                      <strong>{i.title}</strong>
                    </Link>
                    <div className={styles.muted}>
                      {[i.assigneeName ?? "Unassigned", i.dueDate && `Due ${i.dueDate}`, i.latestVersion && `v${i.latestVersion}`, i.openComments > 0 && `${i.openComments} open note${i.openComments === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  {i.overdue && <span className={`${styles.pill} ${styles.bad}`}>Overdue</span>}
                  <span className={`${styles.pill} ${tone(i.status)}`} title={i.latestDecision ? DECISION_LABELS[i.latestDecision] : undefined}>
                    {STATUS_LABELS[i.status]}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {adding !== null && (
        <EntityDialog
          key={adding}
          open
          title="Add post-production item"
          fields={itemFields(people)}
          initial={{ kind: "editing", title: "", description: "", spec: "", assigneePersonId: "", dueDate: "", department: "" }}
          onClose={() => setAdding(null)}
          onSubmit={async (v) => {
            const r = await api<{ id: string }>("POST", `/projects/${projectId}/post`, itemBody(v));
            setAdding(null);
            router.push(`/projects/${projectId}/post/${r.id}`);
          }}
        />
      )}
    </div>
  );
}
