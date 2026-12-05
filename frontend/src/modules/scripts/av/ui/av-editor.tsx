"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import type { ScriptView } from "@/modules/scripts/service";
import { HistoryDialog } from "../../screenplay/ui/history-dialog";
import { ExportMenu } from "../../ui/export-menu";
import { CollabPanel, type CollabAccess } from "@/modules/collab/ui/collab-panel";
import { ApiError, scriptApi } from "../../screenplay/ui/script-api";
import { deleteRow, formatDuration, insertRowAfter, moveRow, parseDuration, rowSeconds, totalSeconds, validateAv, type AvDoc, type AvRow } from "@/modules/scripts/av/model";
import styles from "./av.module.css";

type Status = "saved" | "dirty" | "saving" | "offline" | "conflict" | "error";
const SAVE_DELAY_MS = 1500;
const RETRY_MS = 5000;

type Props = { projectId: string; scriptId: string; initial: { title: string; version: number; locked: boolean; doc: AvDoc }; canEdit: boolean; canLock: boolean; archived: boolean; collab: CollabAccess | null };

export function AvEditor({ projectId, scriptId, initial, canEdit, canLock, archived, collab }: Props) {
  const [activeRow, setActiveRow] = useState<string | null>(null);
  const [rows, setRows] = useState<AvRow[]>(initial.doc.rows);
  const [meta, setMeta] = useState(initial.doc.meta);
  const [targetText, setTargetText] = useState(initial.doc.meta.targetSeconds ? formatDuration(initial.doc.meta.targetSeconds) : "");
  const [title, setTitle] = useState(initial.title);
  const [locked, setLocked] = useState(initial.locked);
  const [status, setStatus] = useState<Status>("saved");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyKey, setHistoryKey] = useState(0);
  const [versionOpen, setVersionOpen] = useState(false);
  const [versionLabel, setVersionLabel] = useState("");
  const [versionBusy, setVersionBusy] = useState(false);
  const [epoch, setEpoch] = useState(0);

  const rowsRef = useRef(rows);
  const metaRef = useRef(meta);
  const titleRef = useRef(title);
  const versionRef = useRef(initial.version);
  const dirtyRef = useRef(false);
  const dirtySeq = useRef(0);
  const savingRef = useRef(false);
  const pendingSaveRef = useRef(false);
  const conflictRef = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusRow = useRef<string | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const saveRef = useRef<(opts?: { manual?: boolean; label?: string; keepalive?: boolean }) => Promise<boolean>>(async () => true);

  const editable = canEdit && !locked && !archived && !conflict;

  const doSave = useCallback(
    async (opts: { manual?: boolean; label?: string; keepalive?: boolean } = {}): Promise<boolean> => {
      if (conflictRef.current) return false;
      if (savingRef.current) {
        pendingSaveRef.current = true;
        return false;
      }
      if (!dirtyRef.current && !opts.manual) return true;
      savingRef.current = true;
      setStatus("saving");
      const seq = dirtySeq.current;
      let ok = false;
      try {
        const r = await scriptApi.save(scriptId, { baseVersion: versionRef.current, title: titleRef.current, content: { meta: metaRef.current, rows: rowsRef.current }, manual: opts.manual, label: opts.label }, opts.keepalive);
        versionRef.current = r.version;
        if (dirtySeq.current === seq) {
          dirtyRef.current = false;
          setStatus("saved");
          setStatusMessage(null);
        } else pendingSaveRef.current = true;
        ok = true;
      } catch (e) {
        if (e instanceof ApiError && e.status === 409 && e.code === "conflict" && /someone else/i.test(e.message)) {
          conflictRef.current = true;
          setConflict(true);
          setStatus("conflict");
        } else if (e instanceof ApiError && e.status > 0 && e.status < 500) {
          setStatus("error");
          setStatusMessage(e.message);
        } else {
          setStatus("offline");
          pendingSaveRef.current = true;
        }
      } finally {
        savingRef.current = false;
        if (pendingSaveRef.current && !conflictRef.current) {
          pendingSaveRef.current = false;
          if (saveTimer.current) clearTimeout(saveTimer.current);
          saveTimer.current = setTimeout(() => void saveRef.current(), ok ? 0 : RETRY_MS);
        }
      }
      return ok;
    },
    [scriptId],
  );

  useEffect(() => {
    saveRef.current = doSave;
  }, [doSave]);

  const markDirty = useCallback(() => {
    dirtyRef.current = true;
    dirtySeq.current++;
    setStatus((s) => (s === "conflict" || s === "saving" ? s : "dirty"));
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void doSave(), SAVE_DELAY_MS);
  }, [doSave]);

  useEffect(() => {
    const flush = () => {
      if (dirtyRef.current && !conflictRef.current) void doSave({ keepalive: true });
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current && !conflictRef.current) {
        flush();
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const onHidden = () => document.visibilityState === "hidden" && flush();
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("visibilitychange", onHidden);
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [doSave]);

  // Focus a freshly inserted row's picture cell.
  useEffect(() => {
    const id = focusRow.current;
    if (!id) return;
    focusRow.current = null;
    tableRef.current?.querySelector<HTMLTextAreaElement>(`[data-row="${CSS.escape(id)}"] textarea`)?.focus();
  }, [rows]);

  const commitRows = (next: AvRow[]) => {
    rowsRef.current = next;
    setRows(next);
    markDirty();
  };
  const edit = (id: string, patch: Partial<AvRow>) => commitRows(rowsRef.current.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const commitMeta = (next: AvDoc["meta"]) => {
    metaRef.current = next;
    setMeta(next);
    markDirty();
  };

  const adopt = (v: ScriptView) => {
    const parsed = validateAv(v.content);
    if (!parsed.ok) {
      setStatus("error");
      setStatusMessage(parsed.error);
      return;
    }
    versionRef.current = v.version;
    titleRef.current = v.title;
    rowsRef.current = parsed.doc.rows;
    metaRef.current = parsed.doc.meta;
    dirtyRef.current = false;
    conflictRef.current = false;
    setConflict(false);
    setTitle(v.title);
    setLocked(v.locked);
    setRows(parsed.doc.rows);
    setMeta(parsed.doc.meta);
    setTargetText(parsed.doc.meta.targetSeconds ? formatDuration(parsed.doc.meta.targetSeconds) : "");
    setEpoch((n) => n + 1);
    setStatus("saved");
    setStatusMessage(null);
  };

  const loadLatest = async () => {
    try {
      adopt(await scriptApi.get(scriptId));
    } catch (e) {
      setStatus("error");
      setStatusMessage(e instanceof ApiError ? e.message : "Could not load the latest version.");
    }
  };

  const manualSave = async () => {
    setVersionBusy(true);
    const ok = await doSave({ manual: true, label: versionLabel.trim() || undefined });
    setVersionBusy(false);
    if (ok) {
      setVersionOpen(false);
      setVersionLabel("");
    }
  };

  const toggleLock = async () => {
    try {
      if (!locked && dirtyRef.current) await doSave();
      await scriptApi.setLocked(scriptId, !locked);
      setLocked(!locked);
    } catch (e) {
      setStatus("error");
      setStatusMessage(e instanceof ApiError ? e.message : "Could not change the lock.");
    }
  };

  const total = totalSeconds(rows);
  const target = meta.targetSeconds ?? 0;
  const statusText: Record<Status, string> = { saved: "Saved", dirty: "Unsaved changes", saving: "Saving…", offline: "Offline. Will retry", conflict: "Not saved: conflict", error: statusMessage ?? "Could not save" };

  return (
    <div>
      <div className={styles.topbar}>
        <input
          className={styles.titleInput}
          aria-label="Script title"
          value={title}
          disabled={!editable}
          maxLength={120}
          onChange={(e) => {
            setTitle(e.target.value);
            titleRef.current = e.target.value;
            markDirty();
          }}
        />
        <span className={styles.meta} data-testid="av-total">
          {formatDuration(total)}
          {target ? ` of ${formatDuration(target)}` : ""}
        </span>
        <span className={cn(styles.status, (status === "error" || status === "conflict" || status === "offline") && styles.statusError)} role="status" data-testid="save-status">
          {statusText[status]}
        </span>
        <div className={styles.tools}>
          <Button
            onClick={() => {
              setHistoryKey((k) => k + 1);
              setHistoryOpen(true);
            }}
          >
            History
          </Button>
          {collab && (
            <CollabPanel
              scriptId={scriptId}
              access={collab}
              archived={archived}
              anchor={activeRow && rows.some((r) => r.id === activeRow) ? { id: activeRow, label: `Row ${rows.findIndex((r) => r.id === activeRow) + 1}` } : null}
              onJump={(id) => tableRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "center" })}
            />
          )}
          <ExportMenu
            items={[
              { label: "Spreadsheet (.csv)", hint: "Row, start, seconds, video, audio", href: `/api/scripts/${scriptId}/export?format=csv`, download: true },
              { label: "PDF: full script", href: `/projects/${projectId}/av-scripts/${scriptId}/print?view=full` },
              { label: "PDF: voice-over only", hint: "What the talent reads, with timings", href: `/projects/${projectId}/av-scripts/${scriptId}/print?view=vo` },
              { label: "PDF: video only", hint: "What the crew shoots", href: `/projects/${projectId}/av-scripts/${scriptId}/print?view=video` },
            ]}
          />
          {editable && <Button onClick={() => setVersionOpen(true)}>Save version</Button>}
          {canLock && !archived && <Button onClick={toggleLock}>{locked ? "Unlock" : "Lock script"}</Button>}
        </div>
      </div>

      {archived && <Banner tone="warning">This project is archived, so its scripts are read-only.</Banner>}
      {locked && !archived && <Banner tone="info">This script is locked. {canLock ? "Unlock it to make changes." : "Ask a producer or director to unlock it."}</Banner>}
      {!canEdit && !locked && !archived && <Banner>You can read this script but not change it.</Banner>}
      {conflict && (
        <Banner tone="error" action={<Button onClick={loadLatest}>Load latest</Button>}>
          Someone else saved this script first. Your changes were kept in the version history. Load the latest version to keep working.
        </Banner>
      )}
      {status === "error" && statusMessage && !conflict && <Banner tone="error">{statusMessage}</Banner>}

      <div className={styles.details}>
        <Field label="Client or brand">
          <Input value={meta.client ?? ""} disabled={!editable} maxLength={200} onChange={(e) => commitMeta({ ...metaRef.current, client: e.target.value || undefined })} />
        </Field>
        <Field label="Target length" hint="For example 30s or 1:30">
          <Input
            value={targetText}
            disabled={!editable}
            inputMode="numeric"
            placeholder="0:30"
            onChange={(e) => {
              setTargetText(e.target.value);
              const secs = parseDuration(e.target.value);
              if (e.target.value.trim() === "" || secs !== null) commitMeta({ ...metaRef.current, targetSeconds: secs && secs > 0 ? Math.min(secs, 36000) : undefined });
            }}
          />
        </Field>
      </div>

      <table className={styles.table} ref={tableRef} data-testid="av-table">
        <caption className="sr-only">Two-column AV script</caption>
        <thead>
          <tr>
            <th scope="col" className={styles.numCol}>
              #
            </th>
            <th scope="col">Video</th>
            <th scope="col">Audio</th>
            <th scope="col" className={styles.secCol}>
              Time
            </th>
            {editable && (
              <th scope="col" className={styles.actCol}>
                <span className="sr-only">Row actions</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const t = rowSeconds(r);
            return (
              <tr key={r.id} data-row={r.id} onFocus={() => setActiveRow(r.id)}>
                <td className={styles.numCol}>{i + 1}</td>
                <td>
                  <AutoTextarea label={`Video, row ${i + 1}`} value={r.video} disabled={!editable} onChange={(v) => edit(r.id, { video: v })} />
                </td>
                <td>
                  <AutoTextarea label={`Audio, row ${i + 1}`} value={r.audio} disabled={!editable} onChange={(v) => edit(r.id, { audio: v })} />
                </td>
                <td className={styles.secCol}>
                  <input
                    className={cn(styles.secInput, t.estimated && !r.seconds && styles.estimated)}
                    aria-label={`Seconds, row ${i + 1}`}
                    inputMode="numeric"
                    disabled={!editable}
                    placeholder={t.seconds ? `~${t.seconds}s` : ""}
                    defaultValue={r.seconds ?? ""}
                    key={`${epoch}-${r.id}`}
                    onChange={(e) => {
                      const v = e.target.value.trim();
                      const secs = v === "" ? undefined : parseDuration(v);
                      if (v === "" || (secs !== null && secs !== undefined && secs <= 3600)) edit(r.id, { seconds: secs && secs > 0 ? secs : undefined });
                    }}
                  />
                </td>
                {editable && (
                  <td className={styles.actCol}>
                    <button type="button" aria-label={`Move row ${i + 1} up`} disabled={i === 0} onClick={() => commitRows(moveRow(rowsRef.current, r.id, -1))}>
                      ↑
                    </button>
                    <button type="button" aria-label={`Move row ${i + 1} down`} disabled={i === rows.length - 1} onClick={() => commitRows(moveRow(rowsRef.current, r.id, 1))}>
                      ↓
                    </button>
                    <button
                      type="button"
                      aria-label={`Add a row after row ${i + 1}`}
                      onClick={() => {
                        const ins = insertRowAfter(rowsRef.current, r.id);
                        focusRow.current = ins.id;
                        commitRows(ins.rows);
                      }}
                    >
                      +
                    </button>
                    <button type="button" aria-label={`Delete row ${i + 1}`} onClick={() => commitRows(deleteRow(rowsRef.current, r.id))}>
                      ×
                    </button>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {editable && (
        <p>
          <Button
            onClick={() => {
              const ins = insertRowAfter(rowsRef.current, null);
              focusRow.current = ins.id;
              commitRows(ins.rows);
            }}
          >
            Add row
          </Button>
        </p>
      )}
      <p className={styles.hint}>
        Row times in grey are estimated from the audio text (about 150 words a minute). Type a time to set it yourself.
        {target > 0 && total > target && <strong data-testid="over-target"> Over the target by {formatDuration(total - target)}.</strong>}
      </p>

      <HistoryDialog key={historyKey} kind="av" scriptId={scriptId} open={historyOpen} onClose={() => setHistoryOpen(false)} canRestore={canEdit && !locked && !archived} onRestored={adopt} />
      <Dialog
        open={versionOpen}
        onClose={() => setVersionOpen(false)}
        title="Save a version"
        actions={
          <>
            <Button onClick={() => setVersionOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={versionBusy} onClick={manualSave}>
              Save version
            </Button>
          </>
        }
      >
        <p>Your work is saved automatically. Save a named version to mark a point you may want to return to.</p>
        <Field label="Name (optional)">
          <Input value={versionLabel} maxLength={80} placeholder="Client review" onChange={(e) => setVersionLabel(e.target.value)} />
        </Field>
      </Dialog>
    </div>
  );
}

/** A textarea that grows with its text, so a whole beat is visible without scrolling inside the cell. */
function AutoTextarea({ value, onChange, disabled, label }: { value: string; onChange: (v: string) => void; disabled: boolean; label: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return <textarea ref={ref} className={styles.cell} aria-label={label} rows={2} value={value} disabled={disabled} maxLength={5000} onChange={(e) => onChange(e.target.value)} />;
}
