"use client";
import { useState } from "react";
import { Check, LockKeyhole, NotebookPen, RefreshCw } from "lucide-react";
import { Textarea } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import type { CharacterNotebook } from "./use-character-notebook";
import styles from "./character-studio.module.css";
const SECTIONS = [
  {
    key: "writing",
    label: "Free writing",
    prompt:
      "A line of dialogue. A memory. Something you haven’t figured out yet. This space is yours.",
  },
  {
    key: "research",
    label: "Research",
    prompt: "References, sources, and details worth coming back to.",
  },
  { key: "ideas", label: "Ideas", prompt: "What if they…" },
  {
    key: "observations",
    label: "Observations",
    prompt: "What are you discovering about this person?",
  },
  {
    key: "alternatives",
    label: "Other directions",
    prompt: "The paths you might explore in another draft.",
  },
] as const;
export function CharacterNotebookView({
  id,
  notebook,
}: {
  id: string;
  notebook: CharacterNotebook;
}) {
  const [section, setSection] =
    useState<(typeof SECTIONS)[number]["key"]>("writing");
  const current = SECTIONS.find((s) => s.key === section)!;
  const loaded =
    notebook.status !== "loading" &&
    !(notebook.error && !Object.keys(notebook.entries).length);
  return (
    <div className={styles.tabBody}>
      <div className={styles.sectionHeading}>
        <div>
          <p className={styles.eyebrow}>YOUR CHARACTER NOTEBOOK</p>
          <h2>Room for the unfinished thoughts.</h2>
          <p>Private to your account, saved separately from the screenplay.</p>
        </div>
        <span className={styles.privacyLabel}>
          <LockKeyhole size={13} />
          Only you
        </span>
      </div>
      <div className={styles.noteCategories}>
        {SECTIONS.map((s) => (
          <button
            type="button"
            key={s.key}
            aria-pressed={section === s.key}
            onClick={() => setSection(s.key)}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div className={styles.notebookSurface}>
        <div className={styles.notebookTitle}>
          <NotebookPen size={17} />
          <strong>{current.label}</strong>
          <span role="status">
            {notebook.status === "saved" ? (
              <>
                <Check size={12} />
                Saved
              </>
            ) : notebook.status === "loading" ? (
              "Loading…"
            ) : notebook.status === "saving" ? (
              "Saving…"
            ) : notebook.status === "error" ? (
              "Save failed"
            ) : (
              "Unsaved changes"
            )}
          </span>
        </div>
        <Textarea
          aria-label={`Private ${current.label.toLowerCase()}`}
          disabled={!loaded}
          value={notebook.entries[id]?.notes[section] ?? ""}
          maxLength={30000}
          rows={15}
          placeholder={current.prompt}
          onChange={(e) => notebook.update(id, section, e.target.value)}
        />
      </div>
      {notebook.error && (
        <div className={styles.errorMessage} role="alert">
          <p>{notebook.error}</p>
          <Button onClick={notebook.retry}>
            <RefreshCw size={14} />
            Retry
          </Button>
        </div>
      )}
      <p className={styles.footnote}>
        <LockKeyhole size={12} />
        These notes are visible only to you. Shared project notes are available
        in the character actions menu.
      </p>
    </div>
  );
}
