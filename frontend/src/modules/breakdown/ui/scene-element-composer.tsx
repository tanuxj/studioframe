"use client";
import { useId } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import {
  CATEGORIES,
  elementKey,
  type CategoryKey,
} from "@/modules/breakdown/categories";
import type { ElementView } from "@/modules/breakdown/service";
import styles from "./breakdown-workspace.module.css";

export type ElementDraft = {
  category: CategoryKey;
  name: string;
  description: string;
  notes: string;
};
export const EMPTY_ELEMENT: ElementDraft = {
  category: "props",
  name: "",
  description: "",
  notes: "",
};
export function SceneElementComposer({
  draft,
  elements,
  addedIds,
  busy,
  onChange,
  onSubmit,
  onClose,
}: {
  draft: ElementDraft;
  elements: ElementView[];
  addedIds: Set<string>;
  busy: boolean;
  onChange: (draft: ElementDraft) => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  const id = useId();
  const existing = elements.find(
    (el) =>
      el.category === draft.category &&
      elementKey(el.name) === elementKey(draft.name),
  );
  const duplicate = existing && addedIds.has(existing.id);
  return (
    <form
      className={styles.composer}
      aria-label="Add an element"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && draft.name.trim() && !duplicate) onSubmit();
      }}
    >
      <div className={styles.sectionHeading}>
        <h3>Add an element</h3>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Close element composer"
          onClick={onClose}
        >
          <X size={15} />
        </button>
      </div>
      <div className={styles.composerFields}>
        <Field label="Category">
          <Select
            value={draft.category}
            disabled={busy}
            onChange={(e) =>
              onChange({ ...draft, category: e.target.value as CategoryKey })
            }
          >
            {CATEGORIES.map((cat) => (
              <option key={cat.key} value={cat.key}>
                {cat.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Element name">
          <Input
            autoFocus
            list={id}
            value={draft.name}
            maxLength={120}
            disabled={busy}
            onChange={(e) => onChange({ ...draft, name: e.target.value })}
            placeholder="e.g. Red umbrella"
          />
        </Field>
        <Button
          type="submit"
          variant="primary"
          disabled={busy || !draft.name.trim() || !!duplicate}
        >
          <Plus size={13} />
          Add
        </Button>
      </div>
      <datalist id={id}>
        {elements
          .filter((el) => el.category === draft.category)
          .map((el) => (
            <option key={el.id} value={el.name} />
          ))}
      </datalist>
      {duplicate ? (
        <p className={styles.hint} role="status">
          Already added to this scene. Edit its quantity or scene notes below.
        </p>
      ) : existing ? (
        <p className={styles.hint}>
          Using the existing catalogue element. Its shared description stays in
          the catalogue.
        </p>
      ) : null}
      <details className={styles.composerDetails}>
        <summary>Additional details</summary>
        <div>
          {!existing && (
            <Field label="Description" hint="Shared in the element catalogue">
              <Textarea
                rows={2}
                maxLength={2000}
                disabled={busy}
                value={draft.description}
                onChange={(e) =>
                  onChange({ ...draft, description: e.target.value })
                }
              />
            </Field>
          )}
          <Field label="Scene notes" hint="Only for this scene">
            <Textarea
              rows={2}
              maxLength={2000}
              disabled={busy}
              value={draft.notes}
              onChange={(e) => onChange({ ...draft, notes: e.target.value })}
            />
          </Field>
        </div>
      </details>
    </form>
  );
}
