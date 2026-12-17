"use client";
import { Check, ChevronDown, StickyNote } from "lucide-react";
import { Field, Textarea } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import styles from "./breakdown-workspace.module.css";

export function SceneNotes({
  value,
  dirty,
  editable,
  busy,
  onChange,
  onSave,
}: {
  value: string;
  dirty: boolean;
  editable: boolean;
  busy: boolean;
  onChange: (text: string) => void;
  onSave: () => void;
}) {
  return (
    <details className={styles.notes}>
      <summary>
        <StickyNote size={15} />
        <span className={styles.noteSummary}>
          <strong>Production notes</strong>
          {value && <small className={styles.notePreview}>{value}</small>}
        </span>
        <span className={styles.noteSaveStatus}>
          {dirty ? (
            "Unsaved"
          ) : value ? (
            <>
              <Check size={11} />
              Saved
            </>
          ) : (
            ""
          )}
        </span>
        <ChevronDown size={14} />
      </summary>
      <div className={styles.notesEditor}>
        <Field label="Scene production notes">
          <Textarea
            rows={4}
            maxLength={2000}
            value={value}
            disabled={!editable}
            onChange={(e) => onChange(e.target.value)}
            onBlur={() => {
              if (dirty && !busy) onSave();
            }}
            placeholder="Production considerations, reminders, or things to watch for…"
          />
        </Field>
        {editable && (
          <div className={styles.notesFooter}>
            <small>Saves when you leave the field.</small>
            <Button disabled={busy || !dirty} onClick={onSave}>
              Save notes
            </Button>
          </div>
        )}
      </div>
    </details>
  );
}
