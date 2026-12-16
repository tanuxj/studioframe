"use client";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Ellipsis,
  GripVertical,
  Mic2,
  Plus,
  StickyNote,
  Trash2,
  Type,
  Video,
} from "lucide-react";
import { Menu, menuSeparator } from "@/components/ui/menu";
import {
  beatSeconds,
  formatDuration,
  SECTIONS,
  type Beat,
  type Section,
} from "@/modules/scripts/short-form/model";
import { DurationInput, WritingArea } from "./writing-controls";
import { cn } from "@/lib/utils/cn";
import styles from "./short-workspace.module.css";

export function ShortScene({
  beat,
  index,
  count,
  start,
  editable,
  active,
  epoch,
  onChange,
  onFocus,
  onMove,
  onAdd,
  onDuplicate,
  onDelete,
  onDrag,
  onDrop,
}: {
  beat: Beat;
  index: number;
  count: number;
  start: number;
  editable: boolean;
  active: boolean;
  epoch: number;
  onChange: (patch: Partial<Beat>) => void;
  onFocus: () => void;
  onMove: (direction: -1 | 1) => void;
  onAdd: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDrag: (id: string) => void;
  onDrop: (sourceId: string) => void;
}) {
  const duration = beatSeconds(beat),
    scene = index + 1,
    full = count >= 200;
  return (
    <li
      className={cn(styles.scene, active && styles.sceneActive)}
      data-beat={beat.id}
      data-section={beat.section}
      onFocus={onFocus}
      onClick={onFocus}
      onDragOver={(e) => {
        if (
          editable &&
          e.dataTransfer.types.includes("application/studioframe-short-scene")
        )
          e.preventDefault();
      }}
      onDrop={(e) => {
        if (!editable) return;
        e.preventDefault();
        onDrop(e.dataTransfer.getData("application/studioframe-short-scene"));
      }}
    >
      <div className={styles.sceneHeader}>
        {editable && (
          <span
            className={styles.dragHandle}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(
                "application/studioframe-short-scene",
                beat.id,
              );
              e.dataTransfer.effectAllowed = "move";
              onDrag(beat.id);
            }}
            title="Drag to reorder; use the scene menu to move with a keyboard"
            aria-hidden="true"
          >
            <GripVertical size={15} />
          </span>
        )}
        <span className={styles.sceneNumber}>
          {String(scene).padStart(2, "0")}
        </span>
        <span className={styles.sceneType}>
          <span />
          <select
            aria-label={`Scene type, scene ${scene}`}
            disabled={!editable}
            value={beat.section}
            onChange={(e) => onChange({ section: e.target.value as Section })}
          >
            {SECTIONS.map((section) => (
              <option key={section.key} value={section.key}>
                {section.label}
              </option>
            ))}
          </select>
        </span>
        <span className={styles.sceneStart} title="Start time">
          {formatDuration(start)}
        </span>
        <span className={styles.timeSeparator}>→</span>
        <span className={styles.sceneEnd}>
          {formatDuration(start + duration.seconds)}
        </span>
        <div className={styles.sceneRight}>
          <span className={styles.durationLabel}>
            {duration.estimated ? "Est." : "Duration"}
          </span>
          <DurationInput
            key={`${epoch}-${beat.id}`}
            seconds={beat.seconds}
            estimate={duration.seconds}
            label={`Duration, scene ${scene}`}
            disabled={!editable}
            compact
            onChange={(seconds) => onChange({ seconds })}
          />
          {editable && (
            <Menu
              label={`Scene ${scene} actions`}
              trigger={<Ellipsis size={17} />}
              entries={[
                {
                  kind: "item",
                  label: "Add scene below",
                  icon: <Plus size={14} />,
                  disabled: full,
                  onSelect: onAdd,
                },
                {
                  kind: "item",
                  label: "Duplicate scene",
                  icon: <Copy size={14} />,
                  disabled: full,
                  onSelect: onDuplicate,
                },
                menuSeparator,
                {
                  kind: "item",
                  label: "Move scene up",
                  icon: <ArrowUp size={14} />,
                  disabled: index === 0,
                  onSelect: () => onMove(-1),
                },
                {
                  kind: "item",
                  label: "Move scene down",
                  icon: <ArrowDown size={14} />,
                  disabled: index === count - 1,
                  onSelect: () => onMove(1),
                },
                menuSeparator,
                {
                  kind: "item",
                  label: "Delete scene",
                  icon: <Trash2 size={14} />,
                  onSelect: onDelete,
                },
              ]}
            />
          )}
        </div>
      </div>
      <div className={styles.sceneWriting}>
        <label className={styles.spoken}>
          <span>
            <Mic2 size={13} />
            Spoken dialogue
          </span>
          <WritingArea
            aria-label={`Spoken line, scene ${scene}`}
            data-field="spoken"
            value={beat.spoken}
            disabled={!editable}
            placeholder="Write what the creator will say…"
            onChange={(e) => onChange({ spoken: e.target.value })}
          />
        </label>
        <label className={styles.visual}>
          <span>
            <Video size={14} />
            Visual direction
          </span>
          <WritingArea
            aria-label={`Visual, scene ${scene}`}
            data-field="visual"
            value={beat.visual}
            disabled={!editable}
            placeholder="Describe what viewers should see…"
            onChange={(e) => onChange({ visual: e.target.value })}
          />
        </label>
      </div>
      <div className={styles.secondaryFields}>
        <details>
          <summary>
            <Type size={14} />
            <span>On-screen text</span>
            {beat.onScreen ? (
              <>
                <span className={styles.contentDot} />
                <small>{beat.onScreen.replace(/\n/g, " ")}</small>
              </>
            ) : (
              <Plus size={12} />
            )}
          </summary>
          <WritingArea
            aria-label={`On-screen text, scene ${scene}`}
            data-field="onScreen"
            disabled={!editable}
            value={beat.onScreen}
            placeholder="Add text that appears in the video…"
            onChange={(e) => onChange({ onScreen: e.target.value })}
          />
        </details>
        <details>
          <summary>
            <StickyNote size={13} />
            <span>Production notes</span>
            {beat.notes ? (
              <>
                <span className={styles.contentDot} />
                <small>{beat.notes.replace(/\n/g, " ")}</small>
              </>
            ) : (
              <Plus size={12} />
            )}
          </summary>
          <WritingArea
            aria-label={`Notes, scene ${scene}`}
            data-field="notes"
            disabled={!editable}
            value={beat.notes}
            placeholder="Add production instructions…"
            onChange={(e) => onChange({ notes: e.target.value })}
          />
        </details>
      </div>
      {editable && !full && (
        <div className={styles.insertScene}>
          <button
            type="button"
            aria-label={`Add scene after scene ${scene}`}
            onClick={onAdd}
          >
            <Plus size={12} />
            <span>Add scene</span>
          </button>
        </div>
      )}
    </li>
  );
}
