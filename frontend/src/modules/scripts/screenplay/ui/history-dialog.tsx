"use client";

import { useEffect, useMemo, useState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Spinner } from "@/components/feedback/spinner";
import { Dialog } from "@/components/dialogs/dialog";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/formatters/date";
import { cn } from "@/lib/utils/cn";
import type { RevisionSummary, ScriptView } from "@/modules/scripts/service";
import { formatDuration, rowSeconds, validateAv, type AvDoc } from "@/modules/scripts/av/model";
import avStyles from "../../av/ui/av.module.css";
import { formatDuration as formatShort, beatSeconds, platformLabel, sectionLabel, validateShortForm, type ShortDoc } from "@/modules/scripts/short-form/model";
import { docTypeLabel, validateDocument, type DocumentDoc } from "@/modules/scripts/document/model";
import { validateScreenplay, type ScreenplayDoc } from "@/modules/scripts/screenplay/model";
import { paginate } from "@/modules/scripts/screenplay/paginate";
import { PageView } from "./page-view";
import { ApiError, scriptApi } from "./script-api";
import styles from "./screenplay.module.css";

const KIND_LABEL: Record<string, string> = { initial: "Created", autosave: "Autosave", manual: "Saved version", conflict: "Unsaved changes (conflict)", restore: "Restore", lock: "Lock" };

/** Version history: pick a snapshot, see it exactly as it was written, restore it as a new version. The parent remounts this (via `key`) on every open so state starts fresh. */
export function HistoryDialog({ kind = "screenplay", scriptId, open, onClose, canRestore, onRestored }: { kind?: "screenplay" | "av" | "short_form" | "document"; scriptId: string; open: boolean; onClose: () => void; canRestore: boolean; onRestored: (v: ScriptView) => void }) {
  const [list, setList] = useState<RevisionSummary[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [doc, setDoc] = useState<ScreenplayDoc | null>(null);
  const [avDoc, setAvDoc] = useState<AvDoc | null>(null);
  const [sfDoc, setSfDoc] = useState<ShortDoc | null>(null);
  const [textDoc, setTextDoc] = useState<DocumentDoc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let live = true;
    scriptApi.revisions(scriptId).then(
      (r) => live && setList(r),
      (e) => live && setError(e instanceof ApiError ? e.message : "Could not load the history."),
    );
    return () => {
      live = false;
    };
  }, [open, scriptId]);

  useEffect(() => {
    if (!selected) return;
    let live = true;
    scriptApi.revision(scriptId, selected).then(
      (r) => {
        if (!live) return;
        if (kind === "av") {
          const a = validateAv(r.content);
          if (a.ok) setAvDoc(a.doc);
          else setError(a.error);
          return;
        }
        if (kind === "document") {
          const a = validateDocument(r.content);
          if (a.ok) setTextDoc(a.doc);
          else setError(a.error);
          return;
        }
        if (kind === "short_form") {
          const a = validateShortForm(r.content);
          if (a.ok) setSfDoc(a.doc);
          else setError(a.error);
          return;
        }
        const v = validateScreenplay(r.content);
        if (v.ok) setDoc(v.doc);
        else setError(v.error);
      },
      (e) => live && setError(e instanceof ApiError ? e.message : "Could not load that version."),
    );
    return () => {
      live = false;
    };
  }, [selected, scriptId, kind]);

  const pages = useMemo(() => (doc ? new Map(paginate(doc).blocks.map((b) => [b.id, b.startPage])) : undefined), [doc]);

  async function restore() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      onRestored(await scriptApi.restore(scriptId, selected));
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not restore that version.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Version history"
      actions={
        <>
          <Button onClick={onClose}>Close</Button>
          {canRestore && (
            <Button variant="primary" disabled={!selected || !(doc || avDoc || sfDoc || textDoc)} loading={busy} onClick={restore}>
              Restore this version
            </Button>
          )}
        </>
      }
    >
      <div className={styles.history}>
        <div>
          {!list && !error && <Spinner label="Loading history" />}
          <ul className={styles.historyList} aria-label="Versions">
            {list?.map((r) => (
              <li key={r.id}>
                <button type="button" className={cn(styles.historyItem, selected === r.id && styles.historyItemActive)} aria-pressed={selected === r.id} onClick={() => {
                    setDoc(null);
                    setAvDoc(null);
                    setSfDoc(null);
                    setTextDoc(null);
                    setError(null);
                    setSelected(r.id);
                  }}>
                  <strong>{r.label ?? KIND_LABEL[r.kind] ?? r.kind}</strong>
                  <span>
                    {formatDateTime(new Date(r.createdAt))}
                    {r.authorName ? ` · ${r.authorName}` : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className={styles.historyPreview}>
          {error && <Banner tone="error">{error}</Banner>}
          {!selected && !error && <p className={styles.empty}>Choose a version to preview it. Restoring keeps everything: your current script is saved in the history first.</p>}
          {selected && !doc && !avDoc && !sfDoc && !error && <Spinner label="Loading version" />}
          {doc && <PageView doc={doc} pages={pages} />}
          {sfDoc && (
            <div>
              <p className={avStyles.hint}>
                {platformLabel(sfDoc.meta.platform)} · {sfDoc.meta.aspect}
                {sfDoc.meta.targetSeconds ? ` · target ${formatShort(sfDoc.meta.targetSeconds)}` : ""}
              </p>
              <table className={avStyles.preview}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Section</th>
                    <th>Spoken</th>
                    <th>Visual</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {sfDoc.beats.map((b, i) => (
                    <tr key={b.id}>
                      <td>{i + 1}</td>
                      <td>{sectionLabel(b.section)}</td>
                      <td>{b.spoken}</td>
                      <td>{b.visual}</td>
                      <td>{beatSeconds(b).seconds ? formatShort(beatSeconds(b).seconds) : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {textDoc && (
            <div data-testid="history-preview-document">
              <p className={styles.empty}>{docTypeLabel(textDoc.docType)}</p>
              <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", font: "inherit", lineHeight: 1.6, margin: 0 }}>{textDoc.body}</pre>
            </div>
          )}
          {avDoc && (
            <table className={avStyles.preview}>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Video</th>
                  <th>Audio</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {avDoc.rows.map((r, i) => (
                  <tr key={r.id}>
                    <td>{i + 1}</td>
                    <td>{r.video}</td>
                    <td>{r.audio}</td>
                    <td>{rowSeconds(r).seconds ? formatDuration(rowSeconds(r).seconds) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </Dialog>
  );
}
