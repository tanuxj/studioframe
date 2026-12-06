"use client";

import Link from "next/link";
import { useState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input, Select } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/formatters/date";
import type { ScheduleView, VersionSummary } from "@/modules/schedule/service";
import { fmtDate } from "./format";
import styles from "./schedule.module.css";

type Run = (fn: () => Promise<unknown>) => Promise<boolean>;

export function AvailabilityPanel({
  projectId,
  view,
  editable,
  run,
  onAdd,
  onRemove,
}: {
  projectId: string;
  view: ScheduleView;
  editable: boolean;
  run: Run;
  onAdd: (input: { elementId: string; from: string; to: string; note: string | null }) => Promise<unknown>;
  onRemove: (id: string) => Promise<unknown>;
}) {
  const [elementId, setElementId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  async function add() {
    setProblem(null);
    if (!elementId) return setProblem("Choose a cast member.");
    if (!from) return setProblem("Choose the first date they are away.");
    const last = to || from;
    if (last < from) return setProblem("The last date cannot be before the first.");
    const ok = await run(() => onAdd({ elementId, from, to: last, note: note.trim() || null }));
    if (ok) {
      setFrom("");
      setTo("");
      setNote("");
    }
  }

  return (
    <div className={styles.panelGrid} data-testid="availability">
      {editable && (
        <form
          className={styles.formCard}
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <h2>Add dates away</h2>
          {problem && <Banner tone="error">{problem}</Banner>}
          {view.castElements.length === 0 ? (
            <p className={styles.muted}>
              No cast in the breakdown yet. Add cast elements in the <Link href={`/projects/${projectId}/breakdown`}>breakdown</Link> and they will appear here.
            </p>
          ) : (
            <>
              <Field label="Cast member">
                <Select value={elementId} onChange={(e) => setElementId(e.target.value)}>
                  <option value="">Choose…</option>
                  {view.castElements.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className={styles.row2}>
                <Field label="From">
                  <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                </Field>
                <Field label="To" hint="Leave empty for one day.">
                  <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                </Field>
              </div>
              <Field label="Note">
                <Input value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} placeholder="Other job, travel, holiday…" />
              </Field>
              <div>
                <Button type="submit" variant="primary">
                  Add
                </Button>
              </div>
            </>
          )}
        </form>
      )}
      <div>
        <p className={styles.muted} style={{ marginTop: 0 }}>
          A scene that needs someone on a day they are away is flagged on the stripboard. Nothing is moved for you.
        </p>
        {view.unavailability.length === 0 ? (
          <p className={styles.empty}>No dates away recorded.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Cast member</th>
                  <th>Away</th>
                  <th>Note</th>
                  {editable && <th />}
                </tr>
              </thead>
              <tbody>
                {view.unavailability.map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td>{u.from === u.to ? fmtDate(u.from) : `${fmtDate(u.from)} to ${fmtDate(u.to)}`}</td>
                    <td>{u.note}</td>
                    {editable && (
                      <td>
                        <Button onClick={() => void run(() => onRemove(u.id))} aria-label={`Remove ${u.name}, ${u.from}`}>
                          Remove
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/** Dates a crew member or a location cannot be used. The stripboard flags a scene shot at a closed location, and a crew member who is on that day's call sheet. */
export function ResourceAvailabilityPanel({
  view,
  editable,
  run,
  onAdd,
  onRemove,
}: {
  view: ScheduleView;
  editable: boolean;
  run: Run;
  onAdd: (input: { kind: "crew" | "location"; subjectId: string; from: string; to: string; note: string | null }) => Promise<unknown>;
  onRemove: (id: string) => Promise<unknown>;
}) {
  const [kind, setKind] = useState<"crew" | "location">("crew");
  const [subjectId, setSubjectId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const options = kind === "crew" ? view.crew.map((c) => ({ id: c.id, label: c.department ? `${c.name} (${c.department})` : c.name })) : view.places.map((c) => ({ id: c.id, label: c.name }));

  async function add() {
    setProblem(null);
    if (!subjectId) return setProblem(kind === "crew" ? "Choose a crew member." : "Choose a location.");
    if (!from) return setProblem("Choose the first date.");
    const last = to || from;
    if (last < from) return setProblem("The last date cannot be before the first.");
    const ok = await run(() => onAdd({ kind, subjectId, from, to: last, note: note.trim() || null }));
    if (ok) {
      setFrom("");
      setTo("");
      setNote("");
    }
  }

  return (
    <div className={styles.panelGrid} data-testid="resource-availability" style={{ marginTop: "var(--space-5)" }}>
      {editable && (
        <form
          className={styles.formCard}
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <h2>Crew and locations</h2>
          {problem && <Banner tone="error">{problem}</Banner>}
          <Field label="What is unavailable">
            <Select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as "crew" | "location");
                setSubjectId("");
              }}
            >
              <option value="crew">A crew member</option>
              <option value="location">A location</option>
            </Select>
          </Field>
          {options.length === 0 ? (
            <p className={styles.muted}>{kind === "crew" ? "No crew added to this project yet. Add them under Contacts." : "No locations added to this project yet."}</p>
          ) : (
            <>
              <Field label={kind === "crew" ? "Crew member" : "Location"}>
                <Select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                  <option value="">Choose…</option>
                  {options.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className={styles.row2}>
                <Field label="From">
                  <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                </Field>
                <Field label="To" hint="Leave empty for one day.">
                  <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                </Field>
              </div>
              <Field label="Note">
                <Input value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} placeholder="Booked elsewhere, closed for repairs…" />
              </Field>
              <div>
                <Button type="submit" variant="primary">
                  Add
                </Button>
              </div>
            </>
          )}
        </form>
      )}
      <div>
        {view.resourceUnavailability.length === 0 ? (
          <p className={styles.empty}>No crew or location dates recorded.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Who or where</th>
                  <th>Unavailable</th>
                  <th>Note</th>
                  {editable && <th />}
                </tr>
              </thead>
              <tbody>
                {view.resourceUnavailability.map((u) => (
                  <tr key={u.id}>
                    <td>
                      {u.name}
                      <span className={styles.muted}> · {u.kind === "crew" ? (u.detail ?? "Crew") : "Location"}</span>
                    </td>
                    <td>{u.from === u.to ? fmtDate(u.from) : `${fmtDate(u.from)} to ${fmtDate(u.to)}`}</td>
                    <td>{u.note}</td>
                    {editable && (
                      <td>
                        <Button onClick={() => void run(() => onRemove(u.id))} aria-label={`Remove ${u.name}, ${u.from}`}>
                          Remove
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function VersionsPanel({
  view,
  editable,
  run,
  onSave,
  onRestore,
  onDelete,
}: {
  view: ScheduleView;
  editable: boolean;
  run: Run;
  onSave: (label: string) => Promise<unknown>;
  onRestore: (id: string) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
}) {
  const [label, setLabel] = useState("");
  const [restoring, setRestoring] = useState<VersionSummary | null>(null);

  return (
    <div className={styles.panelGrid} data-testid="versions">
      {editable && (
        <form
          className={styles.formCard}
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => onSave(label.trim())).then((ok) => ok && setLabel(""));
          }}
        >
          <h2>Save this version</h2>
          <p className={styles.muted} style={{ margin: 0 }}>
            A copy of the days and strips as they are now, to go back to later.
          </p>
          <Field label="Name">
            <Input value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} placeholder={`Version ${view.versions.length + 1}`} />
          </Field>
          <div>
            <Button type="submit" variant="primary">
              Save version
            </Button>
          </div>
        </form>
      )}
      <div>
        {view.versions.length === 0 ? (
          <p className={styles.empty}>No saved versions yet.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Saved</th>
                  <th>Contents</th>
                  {editable && <th />}
                </tr>
              </thead>
              <tbody>
                {view.versions.map((v) => (
                  <tr key={v.id}>
                    <td>{v.label}</td>
                    <td>{formatDateTime(new Date(v.createdAt))}</td>
                    <td>
                      {v.dayCount} day{v.dayCount === 1 ? "" : "s"}, {v.stripCount} strip{v.stripCount === 1 ? "" : "s"}
                    </td>
                    {editable && (
                      <td style={{ whiteSpace: "nowrap" }}>
                        <Button onClick={() => setRestoring(v)} aria-label={`Restore ${v.label}`}>
                          Restore
                        </Button>{" "}
                        <Button onClick={() => void run(() => onDelete(v.id))} aria-label={`Delete ${v.label}`}>
                          Delete
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <Dialog
        open={restoring !== null}
        onClose={() => setRestoring(null)}
        title="Restore this version?"
        actions={
          <>
            <Button onClick={() => setRestoring(null)}>Keep the current board</Button>
            <Button
              variant="primary"
              onClick={() => {
                const v = restoring;
                setRestoring(null);
                if (v) void run(() => onRestore(v.id));
              }}
            >
              Restore
            </Button>
          </>
        }
      >
        <p>The board will go back to “{restoring?.label}”. The board as it is now is saved first, so you can come back to it.</p>
      </Dialog>
    </div>
  );
}
