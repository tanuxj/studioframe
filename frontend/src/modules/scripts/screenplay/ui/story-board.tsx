"use client";

import { useState } from "react";
import {
  ArrowRight,
  GripVertical,
  Plus,
  Rows3,
  LayoutPanelTop,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input } from "@/components/forms/field";
import { newId, type ScreenplayDoc } from "@/modules/scripts/screenplay/model";
import { extractScenes } from "@/modules/scripts/screenplay/outline";
import { moveSceneToSection } from "@/modules/scripts/screenplay/workspace";
import styles from "./writing-workspace.module.css";

export function StoryBoard({
  doc,
  editable,
  onChange,
  onInspect,
  onWrite,
}: {
  doc: ScreenplayDoc;
  editable: boolean;
  onChange: (doc: ScreenplayDoc) => void;
  onInspect: (id: string) => void;
  onWrite: (id: string) => void;
}) {
  const [timeline, setTimeline] = useState(false),
    [add, setAdd] = useState<string | null>(null),
    [name, setName] = useState("");
  const scenes = extractScenes(doc),
    acts = doc.workspace?.acts ?? [];
  const notes = doc.workspace?.scenes ?? {};
  const lanes = [{ id: "", title: "Unassigned", sequences: [] }, ...acts];
  const patch = (workspace: ScreenplayDoc["workspace"]) =>
    onChange({ ...doc, workspace });
  const create = () => {
    if (!name.trim() || add === null) return;
    if (add === "act")
      patch({
        ...doc.workspace,
        acts: [...acts, { id: newId(), title: name.trim(), sequences: [] }],
      });
    else
      patch({
        ...doc.workspace,
        acts: acts.map((a) =>
          a.id === add
            ? {
                ...a,
                sequences: [
                  ...a.sequences,
                  { id: newId(), title: name.trim() },
                ],
              }
            : a,
        ),
      });
    setAdd(null);
    setName("");
  };
  const drop = (
    event: React.DragEvent,
    actId: string,
    sequenceId = "",
    beforeId?: string,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    if (!editable) return;
    const id = event.dataTransfer.getData("application/x-studioframe-scene");
    if (id) onChange(moveSceneToSection(doc, id, actId, sequenceId, beforeId));
  };
  const card = (scene: (typeof scenes)[number]) => (
    <article
      key={scene.blockId}
      className={styles.beatCard}
      data-tone={notes[scene.blockId]?.color ?? "neutral"}
      draggable={editable}
      onDragStart={(e) => {
        e.dataTransfer.setData(
          "application/x-studioframe-scene",
          scene.blockId,
        );
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => editable && e.preventDefault()}
      onDrop={(e) =>
        drop(
          e,
          notes[scene.blockId]?.actId ?? "",
          notes[scene.blockId]?.sequenceId ?? "",
          scene.blockId,
        )
      }
    >
      <div className={styles.beatMeta}>
        <span>SCENE {scene.number ?? scene.index}</span>
        <span>p. {scene.page}</span>
        {editable && <GripVertical size={12} />}
      </div>
      <button
        type="button"
        className={styles.beatTitle}
        onClick={() => onInspect(scene.blockId)}
      >
        {scene.heading}
      </button>
      <p>
        {notes[scene.blockId]?.synopsis ||
          "Add a synopsis, a story beat, or a note."}
      </p>
      {notes[scene.blockId]?.beat && (
        <span className={styles.beatTag}>{notes[scene.blockId].beat}</span>
      )}
      {editable && (
        <select
          aria-label={`Move scene ${scene.index} to section`}
          value={
            notes[scene.blockId]?.sequenceId ||
            notes[scene.blockId]?.actId ||
            ""
          }
          onChange={(e) => {
            const id = e.target.value;
            const act = acts.find(
              (a) => a.id === id || a.sequences.some((s) => s.id === id),
            );
            onChange(
              moveSceneToSection(
                doc,
                scene.blockId,
                act?.id ?? "",
                act?.sequences.some((s) => s.id === id) ? id : "",
              ),
            );
          }}
        >
          <option value="">Unassigned</option>
          {acts.flatMap((a) => [
            <option key={a.id} value={a.id}>
              {a.title}
            </option>,
            ...a.sequences.map((s) => (
              <option key={s.id} value={s.id}>
                {a.title} / {s.title}
              </option>
            )),
          ])}
        </select>
      )}
      <button
        className={styles.textLink}
        type="button"
        onClick={() => onWrite(scene.blockId)}
      >
        Open in screenplay
        <ArrowRight size={11} />
      </button>
    </article>
  );
  return (
    <section className={styles.authoringView} aria-label="Screenplay outline">
      <header className={styles.viewHeader}>
        <div>
          <p className={styles.kicker}>THE SHAPE OF YOUR STORY</p>
          <h2>One story. Every moving part.</h2>
          <p>
            Arrange the original scenes into acts and sequences. Notes stay off
            the page.
          </p>
        </div>
        <div className={styles.viewActions}>
          <Button variant="ghost" onClick={() => setTimeline((v) => !v)}>
            {timeline ? <LayoutPanelTop size={15} /> : <Rows3 size={15} />}{" "}
            {timeline ? "Board" : "Timeline"}
          </Button>
          {editable && (
            <Button
              onClick={() => {
                setAdd("act");
                setName("");
              }}
            >
              <Plus size={14} />
              Add act
            </Button>
          )}
        </div>
      </header>
      {!acts.length && editable && (
        <div className={styles.structureHint}>
          <span>Start freely, or give the story a little structure.</span>
          <Button
            variant="ghost"
            onClick={() =>
              patch({
                ...doc.workspace,
                acts: [
                  { id: newId(), title: "Act I · Setup", sequences: [] },
                  {
                    id: newId(),
                    title: "Act II · Confrontation",
                    sequences: [],
                  },
                  { id: newId(), title: "Act III · Resolution", sequences: [] },
                ],
              })
            }
          >
            Use three acts
            <ArrowRight size={13} />
          </Button>
        </div>
      )}
      {timeline ? (
        <ol className={styles.storyTimeline}>
          {scenes.map((scene) => (
            <li key={scene.blockId}>
              <span className={styles.timelineDot} />
              <div className={styles.timelineLabel}>
                {acts.find((a) => a.id === notes[scene.blockId]?.actId)
                  ?.title ?? "Unassigned"}
              </div>
              {card(scene)}
            </li>
          ))}
        </ol>
      ) : (
        <div className={styles.structureBoard}>
          {lanes.map((act) => (
            <section
              key={act.id}
              className={styles.actLane}
              onDragOver={(e) => editable && e.preventDefault()}
              onDrop={(e) => drop(e, act.id)}
            >
              <header>
                <span className={styles.kicker}>
                  {act.id ? "ACT" : "SCENES"}
                </span>
                {act.id && editable ? (
                  <input
                    aria-label={`Act title: ${act.title}`}
                    value={act.title}
                    maxLength={120}
                    onChange={(e) =>
                      patch({
                        ...doc.workspace,
                        acts: acts.map((a) =>
                          a.id === act.id ? { ...a, title: e.target.value } : a,
                        ),
                      })
                    }
                  />
                ) : (
                  <h3>{act.title}</h3>
                )}
                <span>
                  {
                    scenes.filter(
                      (s) => (notes[s.blockId]?.actId ?? "") === act.id,
                    ).length
                  }
                </span>
              </header>
              <div className={styles.sequenceDrop}>
                {scenes
                  .filter(
                    (s) =>
                      (notes[s.blockId]?.actId ?? "") === act.id &&
                      !notes[s.blockId]?.sequenceId,
                  )
                  .map(card)}
              </div>
              {act.sequences.map((seq) => (
                <section
                  key={seq.id}
                  className={styles.sequence}
                  onDragOver={(e) => editable && e.preventDefault()}
                  onDrop={(e) => drop(e, act.id, seq.id)}
                >
                  <input
                    aria-label={`Sequence title: ${seq.title}`}
                    disabled={!editable}
                    value={seq.title}
                    maxLength={120}
                    onChange={(e) =>
                      patch({
                        ...doc.workspace,
                        acts: acts.map((a) =>
                          a.id === act.id
                            ? {
                                ...a,
                                sequences: a.sequences.map((s) =>
                                  s.id === seq.id
                                    ? { ...s, title: e.target.value }
                                    : s,
                                ),
                              }
                            : a,
                        ),
                      })
                    }
                  />
                  {scenes
                    .filter((s) => notes[s.blockId]?.sequenceId === seq.id)
                    .map(card)}
                  {!scenes.some(
                    (s) => notes[s.blockId]?.sequenceId === seq.id,
                  ) && <p className={styles.dropHint}>Drop a scene here</p>}
                </section>
              ))}
              {act.id && editable && (
                <button
                  type="button"
                  className={styles.addInline}
                  onClick={() => {
                    setAdd(act.id);
                    setName("");
                  }}
                >
                  <Plus size={13} />
                  Add sequence
                </button>
              )}
              {!scenes.some(
                (s) => (notes[s.blockId]?.actId ?? "") === act.id,
              ) && (
                <p className={styles.dropHint}>
                  Drop scenes here or use a scene’s section menu.
                </p>
              )}
            </section>
          ))}
        </div>
      )}
      {!scenes.length && (
        <p className={styles.emptyView}>
          Scene headings in your screenplay will appear here. Add your first
          scene to begin.
        </p>
      )}
      <Dialog
        open={add !== null}
        title={add === "act" ? "Add an act" : "Add a sequence"}
        onClose={() => setAdd(null)}
        actions={
          <>
            <Button onClick={() => setAdd(null)}>
              <X size={13} />
              Cancel
            </Button>
            <Button variant="primary" disabled={!name.trim()} onClick={create}>
              Add {add === "act" ? "act" : "sequence"}
            </Button>
          </>
        }
      >
        <Field label="Name">
          <Input
            autoFocus
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") create();
            }}
            placeholder={
              add === "act" ? "Act I · Setup" : "The inciting incident"
            }
          />
        </Field>
      </Dialog>
    </section>
  );
}
