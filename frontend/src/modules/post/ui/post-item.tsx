"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Banner } from "@/components/feedback/banner";
import { Field, Input, Textarea } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { EntityDialog } from "@/modules/production/ui/entity-dialog";
import { UploadField } from "@/modules/media/ui/upload-field";
import { api } from "@/lib/api-client";
import { DECISION_LABELS, STATUS_LABELS, KIND_LABELS, formatTimecode, parseTimecode } from "@/modules/post/model";
import type { ItemDetail, VersionView } from "@/modules/post/service";
import { itemBody, itemFields, tone, type PersonOption } from "./post-board";
import styles from "./post.module.css";

const when = (d: Date | string) => new Date(d).toLocaleString();

export function PostItemWorkspace({ projectId, item, people, archived }: { projectId: string; item: ItemDetail; people: PersonOption[]; archived: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [selected, setSelected] = useState(item.versions[0]?.id ?? "");
  const version = item.versions.find((v) => v.id === selected) ?? item.versions[0];
  const writable = !archived;
  const base = `/projects/${projectId}/post/${item.id}`;

  async function run(fn: () => Promise<unknown>, after?: () => void) {
    setError(null);
    try {
      await fn();
      after?.();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
  }
  const nextStatuses = (["todo", "in_progress", "in_review", "delivered"] as const).filter((s) => s !== item.status && (s !== "delivered" || item.status === "approved") && (s !== "in_review" || item.versions.length > 0));

  return (
    <div>
      <div className={styles.head}>
        <div>
          <span className={styles.muted}>{KIND_LABELS[item.kind]}</span>
          <h2 className={styles.title}>{item.title}</h2>
          <p className={styles.muted}>{[item.assigneeName ?? "Unassigned", item.department, item.dueDate && `Due ${item.dueDate}`].filter(Boolean).join(" · ")}</p>
        </div>
        <span className={`${styles.pill} ${tone(item.status)}`}>{STATUS_LABELS[item.status]}</span>
      </div>
      {item.description && <p className={styles.pre}>{item.description}</p>}
      {item.spec && (
        <p className={styles.pre}>
          <strong>Delivery spec: </strong>
          {item.spec}
        </p>
      )}
      {error && <Banner tone="error">{error}</Banner>}
      {item.canEdit && writable && (
        <div className={styles.toolbar}>
          <Button onClick={() => setEditing(Date.now())}>Edit details</Button>
          {nextStatuses.length > 0 && (
            <label className={styles.inline}>
              <span className={styles.muted}>Move to</span>
              <select aria-label="Move to status" value="" onChange={(e) => e.target.value && run(() => api("PATCH", base, { status: e.target.value }))}>
                <option value="">Choose…</option>
                {nextStatuses.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>
          )}
          <span className={styles.grow} />
          <button
            className={`${styles.link} ${styles.badText}`}
            onClick={() => {
              if (confirm("Delete this item with all its versions and notes?")) run(() => api("DELETE", base), () => router.push(`/projects/${projectId}/post`));
            }}
          >
            Delete item
          </button>
        </div>
      )}

      <h3 className={styles.h3}>Versions</h3>
      {item.canEdit && writable && <NewVersion base={base} onError={setError} onDone={() => router.refresh()} next={(item.versions[0]?.version ?? 0) + 1} />}
      {item.versions.length === 0 ? (
        <p className={styles.muted}>No versions yet. Add the first cut to start the review.</p>
      ) : (
        <div className={styles.review}>
          <ul className={styles.versions} aria-label="Versions">
            {item.versions.map((v) => (
              <li key={v.id}>
                <button className={styles.vbtn} aria-current={v.id === version?.id} onClick={() => setSelected(v.id)}>
                  <strong>v{v.version}</strong> {v.label ?? ""}
                  <span className={`${styles.pill} ${tone(v.decision)}`}>{DECISION_LABELS[v.decision]}</span>
                </button>
              </li>
            ))}
          </ul>
          {version && <VersionPanel key={version.id} base={base} version={version} latest={version.version === item.versions[0].version} item={item} writable={writable} onError={setError} refresh={() => router.refresh()} />}
        </div>
      )}

      {editing !== null && (
        <EntityDialog
          key={editing}
          open
          title="Edit item"
          fields={itemFields(people)}
          initial={{ kind: item.kind, title: item.title, description: item.description ?? "", spec: item.spec ?? "", assigneePersonId: item.assigneePersonId ?? "", dueDate: item.dueDate ?? "", department: item.department ?? "" }}
          onClose={() => setEditing(null)}
          onSubmit={async (v) => {
            await api("PATCH", base, itemBody(v));
            setEditing(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function NewVersion({ base, next, onError, onDone }: { base: string; next: number; onError: (m: string | null) => void; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [asset, setAsset] = useState<{ id: string; name: string } | null>(null);
  const [label, setLabel] = useState("");
  const [notes, setNotes] = useState("");
  const [length, setLength] = useState("");
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  if (!open)
    return (
      <div className={styles.toolbar}>
        <Button onClick={() => setOpen(true)}>Add version {next}</Button>
      </div>
    );
  async function save() {
    onError(null);
    setFieldError(null);
    const ms = length.trim() ? parseTimecode(length) : null;
    if (length.trim() && (ms === null || ms === 0)) return setFieldError("Enter the length like 1:30 or 1:02:03.");
    setBusy(true);
    try {
      await api("POST", `${base}/versions`, { label: label.trim() || null, notes: notes.trim() || null, assetId: asset?.id ?? null, durationMs: ms });
      setOpen(false);
      setAsset(null);
      setLabel("");
      setNotes("");
      setLength("");
      onDone();
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not add the version.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={styles.panel}>
      <strong>Add version {next}</strong>
      <div className={styles.grid2}>
        <Field label="Label">
          <Input value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} placeholder="Rough cut, Fine cut…" />
        </Field>
        <Field label="Length" hint="Needed for timecode notes to be checked." error={fieldError ?? undefined}>
          <Input value={length} onChange={(e) => setLength(e.target.value)} placeholder="1:30" />
        </Field>
      </div>
      <Field label="What changed">
        <Textarea rows={2} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <div className={styles.uploads}>
        <UploadField purpose="media" label={asset ? "Replace file" : "Attach video, audio or image"} onUploaded={(a) => setAsset({ id: a.id, name: a.fileName })} />
        <UploadField purpose="document" label="Attach PDF or document" onUploaded={(a) => setAsset({ id: a.id, name: a.fileName })} />
      </div>
      {asset && <p className={styles.muted}>Attached: {asset.name}</p>}
      <div className={styles.toolbar}>
        <Button variant="primary" loading={busy} onClick={save}>
          Save version
        </Button>
        <Button onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </div>
  );
}

function VersionPanel({ base, version, latest, item, writable, onError, refresh }: { base: string; version: VersionView; latest: boolean; item: ItemDetail; writable: boolean; onError: (m: string | null) => void; refresh: () => void }) {
  const media = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const [src, setSrc] = useState<{ url: string; contentType: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [body, setBody] = useState("");
  const [tc, setTc] = useState("");
  const [tcError, setTcError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [showResolved, setShowResolved] = useState(true);
  const [busy, setBusy] = useState(false);
  const canNote = item.canEdit || item.canReview;
  const vbase = `${base}/versions/${version.id}`;
  const open = version.comments.filter((c) => !c.resolved).length;

  async function load() {
    setLoading(true);
    onError(null);
    try {
      setSrc(await api<{ url: string; contentType: string }>("GET", `${vbase}/file`));
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not load the file.");
    } finally {
      setLoading(false);
    }
  }
  async function post() {
    setTcError(null);
    onError(null);
    let timecodeMs: number | null = null;
    if (tc.trim()) {
      timecodeMs = parseTimecode(tc);
      if (timecodeMs === null) return setTcError("Use a time like 1:15 or 0:42.5.");
    }
    setBusy(true);
    try {
      await api("POST", `${vbase}/comments`, { body, timecodeMs });
      setBody("");
      setTc("");
      refresh();
    } catch (e) {
      const err = e as { fields?: Record<string, string>; message?: string };
      if (err.fields?.timecodeMs) setTcError(err.fields.timecodeMs);
      else onError(err.message ?? "Could not add the note.");
    } finally {
      setBusy(false);
    }
  }
  const act = async (fn: () => Promise<unknown>) => {
    onError(null);
    try {
      await fn();
      refresh();
    } catch (e) {
      onError(e instanceof Error ? e.message : "Something went wrong.");
    }
  };
  const seek = (ms: number) => {
    if (media.current) {
      media.current.currentTime = ms / 1000;
      void media.current.play().catch(() => undefined);
    }
  };
  const isTimed = src && /^(video|audio)\//.test(src.contentType);

  return (
    <div className={styles.panel}>
      <div className={styles.vhead}>
        <div>
          <strong>
            Version {version.version}
            {version.label ? ` · ${version.label}` : ""}
          </strong>
          <div className={styles.muted}>
            {version.createdByName ?? "Someone"} · {when(version.createdAt)}
            {version.durationMs ? ` · ${formatTimecode(version.durationMs)} long` : ""}
          </div>
        </div>
        <span className={`${styles.pill} ${tone(version.decision)}`}>{DECISION_LABELS[version.decision]}</span>
      </div>
      {version.notes && <p className={styles.pre}>{version.notes}</p>}
      {version.decision !== "pending" && (
        <p className={styles.muted}>
          {DECISION_LABELS[version.decision]} by {version.decidedByName ?? "a reviewer"}
          {version.decidedAt ? ` on ${when(version.decidedAt)}` : ""}
          {version.decisionNote ? `: “${version.decisionNote}”` : ""}
        </p>
      )}

      {version.file ? (
        <div className={styles.media}>
          {!src ? (
            <Button loading={loading} onClick={load}>
              Open {version.file.fileName}
            </Button>
          ) : src.contentType.startsWith("video/") ? (
            <video ref={media} src={src.url} controls preload="metadata" className={styles.player} />
          ) : src.contentType.startsWith("audio/") ? (
            <audio ref={media} src={src.url} controls preload="metadata" />
          ) : src.contentType.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src.url} alt={version.file.fileName} className={styles.player} />
          ) : (
            <a href={src.url} target="_blank" rel="noreferrer">
              Download {version.file.fileName}
            </a>
          )}
        </div>
      ) : (
        <p className={styles.muted}>No file attached to this version.</p>
      )}

      <h4 className={styles.h4}>
        Review notes <span className={styles.muted}>({open} open)</span>
      </h4>
      {version.comments.some((c) => c.resolved) && (
        <label className={styles.inline}>
          <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} /> Show resolved
        </label>
      )}
      {version.comments.length === 0 && <p className={styles.muted}>No notes yet.</p>}
      <ul className={styles.comments}>
        {version.comments
          .filter((c) => showResolved || !c.resolved)
          .map((c) => (
            <li key={c.id} className={c.resolved ? styles.resolved : undefined}>
              {c.timecodeMs !== null && (
                <button className={styles.tc} disabled={!isTimed} title={isTimed ? "Jump to this moment" : "Open the file to jump"} onClick={() => seek(c.timecodeMs!)}>
                  {formatTimecode(c.timecodeMs)}
                </button>
              )}
              <div className={styles.grow}>
                <div className={styles.pre}>{c.body}</div>
                <div className={styles.muted}>
                  {c.authorName ?? "Former member"} · {when(c.createdAt)}
                </div>
              </div>
              {writable && canNote && (
                <span className={styles.actions}>
                  <button className={styles.link} onClick={() => act(() => api("PATCH", `${base}/comments/${c.id}`, { resolved: !c.resolved }))}>
                    {c.resolved ? "Reopen" : "Resolve"}
                  </button>
                  {(c.mine || item.canEdit) && (
                    <button className={`${styles.link} ${styles.badText}`} onClick={() => act(() => api("DELETE", `${base}/comments/${c.id}`))}>
                      Delete
                    </button>
                  )}
                </span>
              )}
            </li>
          ))}
      </ul>

      {writable && canNote && (
        <div className={styles.compose}>
          <Field label="Add a note" error={undefined}>
            <Textarea rows={2} value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} />
          </Field>
          <Field label="At time (optional)" hint="Like 1:15" error={tcError ?? undefined}>
            <Input value={tc} onChange={(e) => setTc(e.target.value)} placeholder="0:00" />
          </Field>
          <div className={styles.toolbar}>
            {isTimed && (
              <Button onClick={() => media.current && setTc(formatTimecode(Math.round(media.current.currentTime * 1000)))}>Use current time</Button>
            )}
            <Button variant="primary" loading={busy} disabled={!body.trim()} onClick={post}>
              Add note
            </Button>
          </div>
        </div>
      )}

      {item.canReview && writable && latest && (
        <div className={styles.decide}>
          <h4 className={styles.h4}>Your decision</h4>
          <Field label="Note (required when asking for changes, unless you left notes above)">
            <Textarea rows={2} value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <div className={styles.toolbar}>
            <Button variant="primary" onClick={() => act(() => api("POST", `${vbase}/decision`, { decision: "approved", note: note.trim() || null }))}>
              Approve this version
            </Button>
            <Button onClick={() => act(() => api("POST", `${vbase}/decision`, { decision: "changes_requested", note: note.trim() || null }))}>Request changes</Button>
          </div>
        </div>
      )}
      {item.canReview && !latest && <p className={styles.muted}>A newer version exists, so only the latest can be reviewed.</p>}
    </div>
  );
}
