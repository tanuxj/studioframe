"use client";
import { useState } from "react";
import { MoreHorizontal, Pencil, BookOpen, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { Field, Input, Textarea } from "@/components/forms/field";
import type { ElementView, ItemView } from "@/modules/breakdown/service";
import {
  ELEMENT_STATUS_LABELS,
  type ElementStatus,
} from "@/modules/breakdown/categories";
import styles from "./breakdown-workspace.module.css";

export function SceneElementRow({
  element,
  item,
  editable,
  busy,
  onCatalogue,
  onRemove,
  onSave,
}: {
  element: ElementView;
  item: ItemView;
  editable: boolean;
  busy: boolean;
  onCatalogue: () => void;
  onRemove: () => void;
  onSave: (patch: {
    quantity: number;
    notes: string | null;
  }) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false),
    [quantity, setQuantity] = useState(item.quantity),
    [notes, setNotes] = useState(item.notes ?? "");
  return (
    <li className={styles.elementRow} data-testid="scene-element">
      <div className={styles.elementLine}>
        <div className={styles.elementCopy}>
          <button
            type="button"
            className={styles.elementName}
            onClick={onCatalogue}
          >
            {element.name}
          </button>
          {element.notes && (
            <p className={styles.description}>{element.notes}</p>
          )}
          {item.notes && <p className={styles.itemNote}>{item.notes}</p>}
        </div>
        <span className={styles.elementStatus} data-status={element.status}>
          {ELEMENT_STATUS_LABELS[element.status as ElementStatus] ??
            element.status}
        </span>
        <span className={styles.quantity} title="Quantity">
          ×{item.quantity}
        </span>
        {editable && (
          <Menu
            label={`Actions for ${element.name}`}
            trigger={<MoreHorizontal size={16} />}
            triggerClassName={styles.iconButton}
            entries={[
              {
                kind: "item",
                label: "Edit scene details",
                icon: <Pencil size={13} />,
                disabled: busy,
                onSelect: () => {
                  setQuantity(item.quantity);
                  setNotes(item.notes ?? "");
                  setEditing(true);
                },
              },
              {
                kind: "item",
                label: "Open in catalogue",
                icon: <BookOpen size={13} />,
                onSelect: onCatalogue,
              },
              { kind: "separator" },
              {
                kind: "item",
                label: "Remove from scene",
                icon: <Trash2 size={13} />,
                disabled: busy,
                onSelect: onRemove,
              },
            ]}
          />
        )}
      </div>
      {editable && editing && (
        <form
          className={styles.itemEditor}
          aria-label={`Edit ${element.name} in this scene`}
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              quantity >= 1 &&
              quantity <= 999 &&
              (await onSave({ quantity, notes: notes.trim() || null }))
            )
              setEditing(false);
          }}
        >
          <Field label="Quantity">
            <Input
              type="number"
              min={1}
              max={999}
              required
              value={quantity}
              disabled={busy}
              onChange={(e) => setQuantity(Number(e.target.value))}
            />
          </Field>
          <Field label="Scene notes">
            <Textarea
              rows={2}
              maxLength={2000}
              value={notes}
              disabled={busy}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
          <div className={styles.actions}>
            <Button
              type="button"
              disabled={busy}
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              Save details
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}
