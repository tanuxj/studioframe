"use client";

import { useEffect, useRef, useState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { CollabPanel, type CollabAccess } from "@/modules/collab/ui/collab-panel";
import type { ScriptView } from "@/modules/scripts/service";
import { HistoryDialog } from "../../screenplay/ui/history-dialog";
import { ExportMenu } from "../../ui/export-menu";
import { useScriptDocument } from "../../ui/use-script-document";
import { docTypeLabel, documentWords, validateDocument, type DocumentDoc } from "@/modules/scripts/document/model";
import styles from "./document.module.css";

type Props = {
  projectId: string;
  scriptId: string;
  initial: { title: string; version: number; locked: boolean; doc: DocumentDoc };
  canEdit: boolean;
  canLock: boolean;
  archived: boolean;
  collab: CollabAccess | null;
};

/** A plain writing page for development material: autosave, version history, comments, tasks and text export. */
export function DocumentEditor({ projectId, scriptId, initial, canEdit, canLock, archived, collab }: Props) {
  const s = useScriptDocument<DocumentDoc>({ scriptId, initial, parse: validateDocument, canEdit, archived });
  const { doc, editable, update } = s;
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyKey, setHistoryKey] = useState(0);
  const [versionOpen, setVersionOpen] = useState(false);
  const [versionLabel, setVersionLabel] = useState("");
  const [versionBusy, setVersionBusy] = useState(false);
  const words = documentWords(doc);
  // The textarea is uncontrolled so typing is never fought by a re-render; when the whole document is replaced
  // (restore, "Load latest") the new text is written into it here.
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    // Runs only when the document was replaced wholesale (the epoch changes with the new text in the same render).
    if (bodyRef.current && bodyRef.current.value !== doc.body) bodyRef.current.value = doc.body;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.epoch]);

  return (
    <div>
      <div className={styles.topbar}>
        <input className={styles.titleInput} aria-label="Document title" value={s.title} disabled={!editable} maxLength={120} onChange={(e) => s.setTitle(e.target.value)} />
        <span className={styles.meta} data-testid="doc-meta">
          {docTypeLabel(doc.docType)} · {words} {words === 1 ? "word" : "words"}
        </span>
        <span className={cn(styles.status, (s.status === "error" || s.status === "conflict" || s.status === "offline") && styles.statusError)} role="status" data-testid="save-status">
          {s.statusText}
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
          {collab && <CollabPanel scriptId={scriptId} access={collab} archived={archived} anchor={null} pinnable={false} />}
          {editable && <Button onClick={() => setVersionOpen(true)}>Save version</Button>}
          {canLock && !archived && <Button onClick={s.toggleLock}>{s.locked ? "Unlock" : "Lock document"}</Button>}
          <ExportMenu
            items={[
              { label: "Text file (.txt)", hint: "Title, type and text", href: `/api/scripts/${scriptId}/export?format=txt`, download: true },
              { label: "Print or save as PDF", href: `/projects/${projectId}/development/${scriptId}/print` },
            ]}
          />
        </div>
      </div>

      {archived && <Banner tone="warning">This project is archived, so its documents are read-only.</Banner>}
      {s.locked && !archived && <Banner tone="info">This document is locked. {canLock ? "Unlock it to make changes." : "Ask a producer or director to unlock it."}</Banner>}
      {!canEdit && !s.locked && !archived && <Banner>You can read this document but not change it.</Banner>}
      {s.conflict && (
        <Banner tone="error" action={<Button onClick={s.loadLatest}>Load latest</Button>}>
          Someone else saved this document first. Your changes were kept in the version history. Load the latest version to keep working.
        </Banner>
      )}
      {s.status === "error" && s.statusMessage && !s.conflict && <Banner tone="error">{s.statusMessage}</Banner>}

      <textarea
        ref={bodyRef}
        className={styles.page}
        aria-label={`${docTypeLabel(doc.docType)} text`}
        data-testid="doc-body"
        defaultValue={doc.body}
        readOnly={!editable}
        spellCheck
        placeholder="Start writing…"
        onChange={(e) => update((d) => ({ ...d, body: e.target.value }))}
      />

      <HistoryDialog key={historyKey} kind="document" scriptId={scriptId} open={historyOpen} onClose={() => setHistoryOpen(false)} canRestore={canEdit && !s.locked && !archived} onRestored={(v: ScriptView) => s.adopt(v)} />
      <Dialog
        open={versionOpen}
        onClose={() => setVersionOpen(false)}
        title="Save a version"
        actions={
          <>
            <Button onClick={() => setVersionOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              loading={versionBusy}
              onClick={async () => {
                setVersionBusy(true);
                const ok = await s.saveVersion(versionLabel.trim() || undefined);
                setVersionBusy(false);
                if (ok) {
                  setVersionOpen(false);
                  setVersionLabel("");
                }
              }}
            >
              Save version
            </Button>
          </>
        }
      >
        <p>Your work is saved automatically. Save a named version to mark a point you may want to return to.</p>
        <Field label="Name (optional)">
          <Input value={versionLabel} maxLength={80} placeholder="Sent to the producer" onChange={(e) => setVersionLabel(e.target.value)} />
        </Field>
      </Dialog>
    </div>
  );
}
