"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Layers,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Field, Input } from "@/components/forms/field";
import { newId, type ScreenplayDoc } from "@/modules/scripts/screenplay/model";
import { extractScenes } from "@/modules/scripts/screenplay/outline";
import type { ChangeStory } from "./writing-tools";
import styles from "./story-tools.module.css";

export function WritingOutline({
  doc,
  sceneId,
  editable,
  onChange,
  onInspect,
  onJump,
  onMove,
  onReorder,
  onAddScene,
}: {
  doc: ScreenplayDoc;
  sceneId: string | null;
  editable: boolean;
  onChange: ChangeStory;
  onInspect: (id: string) => void;
  onJump: (id: string) => void;
  onMove: (id: string, direction: "up" | "down") => void;
  onReorder: (id: string, beforeId: string) => void;
  onAddScene: () => void;
}) {
  const [query, setQuery] = useState(""),
    [actName, setActName] = useState(""),
    [notice, setNotice] = useState("");
  const scenes = extractScenes(doc);
  const visible = scenes.filter((scene) =>
    `${scene.heading} ${doc.workspace?.scenes?.[scene.blockId]?.synopsis ?? ""} ${doc.workspace?.scenes?.[scene.blockId]?.beat ?? ""}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <div className={styles.fields}>
      <div className={styles.intro}>
        <h3>Your story, scene by scene</h3>
        <p>Jump to a scene or shape its notes without leaving the page.</p>
      </div>
      <label className={styles.search}>
        <Search size={13} />
        <input
          type="search"
          aria-label="Search story outline"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a scene or story beat…"
        />
      </label>
      <ol className={styles.outlineList}>
        {visible.map((scene, index) => {
          const note = doc.workspace?.scenes?.[scene.blockId];
          const act = doc.workspace?.acts?.find((a) => a.id === note?.actId);
          const previous =
            index > 0
              ? doc.workspace?.scenes?.[visible[index - 1].blockId]?.actId
              : undefined;
          return (
            <li key={scene.blockId}>
              {(index === 0 || previous !== note?.actId) && (
                <p className={styles.groupLabel}>
                  {act?.title || "Unassigned"}
                </p>
              )}
              <article
                className={styles.outlineCard}
                data-active={scene.blockId === sceneId}
                draggable={editable && !query}
                onDragStart={(e) => {
                  e.dataTransfer.setData(
                    "application/x-studioframe-scene",
                    scene.blockId,
                  );
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(e) => editable && e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData(
                    "application/x-studioframe-scene",
                  );
                  if (editable && id && !query) onReorder(id, scene.blockId);
                }}
              >
                <button
                  type="button"
                  className={styles.outlineJump}
                  onClick={() => onJump(scene.blockId)}
                  aria-label={`Write scene ${scene.number ?? scene.index}: ${scene.location || scene.heading}`}
                >
                  <span>{scene.number ?? scene.index}</span>
                  <div>
                    <strong>
                      {scene.location || scene.heading || "Untitled scene"}
                    </strong>
                    <small>
                      {[scene.setting, scene.time].filter(Boolean).join(" · ")}
                    </small>
                  </div>
                  <ChevronRight size={12} />
                </button>
                {note?.synopsis && <p>{note.synopsis}</p>}
                {note?.beat && <span className={styles.beat}>{note.beat}</span>}
                <div className={styles.cardActions}>
                  <button
                    type="button"
                    className={styles.inlineLink}
                    onClick={() => onInspect(scene.blockId)}
                    aria-label={`Edit scene ${scene.number ?? scene.index} notes`}
                  >
                    <SlidersHorizontal size={11} />
                    Scene notes
                  </button>
                  {editable && (
                    <span>
                      <IconButton
                        label={`Move scene ${scene.index} up`}
                        disabled={scene.index === 1}
                        onClick={() => onMove(scene.blockId, "up")}
                      >
                        <ArrowUp size={12} />
                      </IconButton>
                      <IconButton
                        label={`Move scene ${scene.index} down`}
                        disabled={scene.index === scenes.length}
                        onClick={() => onMove(scene.blockId, "down")}
                      >
                        <ArrowDown size={12} />
                      </IconButton>
                    </span>
                  )}
                </div>
              </article>
            </li>
          );
        })}
      </ol>
      {!visible.length && (
        <div className={styles.empty}>
          <Layers size={24} />
          <h3>
            {scenes.length ? "No matching scenes" : "Make room for your story"}
          </h3>
          <p>
            {scenes.length
              ? "Try another search."
              : "Your scenes and story beats will appear here as you write."}
          </p>
        </div>
      )}
      {editable && (
        <>
          <Button onClick={onAddScene}>
            <Plus size={13} />
            Add scene
          </Button>
          <details className={styles.details}>
            <summary>
              Add an act
              <Plus size={13} />
            </summary>
            <form
              className={styles.fields}
              onSubmit={(e) => {
                e.preventDefault();
                if (!actName.trim()) return;
                if ((doc.workspace?.acts?.length ?? 0) >= 30) return;
                const changed = onChange((current) => ({
                  ...current,
                  workspace: {
                    ...current.workspace,
                    acts: [
                      ...(current.workspace?.acts ?? []),
                      { id: newId(), title: actName.trim(), sequences: [] },
                    ],
                  },
                }));
                if (changed) {
                  setActName("");
                  setNotice(
                    "Act added. Assign scenes using More scene details.",
                  );
                }
              }}
            >
              <Field label="Act name">
                <Input
                  maxLength={120}
                  value={actName}
                  onChange={(e) => setActName(e.target.value)}
                  placeholder="Act IV · The return"
                  required
                />
              </Field>
              <Button
                type="submit"
                disabled={
                  !actName.trim() || (doc.workspace?.acts?.length ?? 0) >= 30
                }
              >
                Add act
              </Button>
            </form>
            {notice && (
              <p className={styles.notice} role="status">
                {notice}
              </p>
            )}
          </details>
        </>
      )}
    </div>
  );
}
