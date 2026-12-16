"use client";

import { ChevronDown, ListTree, MapPin, Users } from "lucide-react";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import type { ScreenplayDoc } from "@/modules/scripts/screenplay/model";
import {
  extractScenes,
  sceneCharacters,
} from "@/modules/scripts/screenplay/outline";
import {
  SCENE_COLORS,
  SCENE_PROGRESS,
  type SceneNote,
} from "@/modules/scripts/screenplay/workspace-model";
import { moveSceneToSection } from "@/modules/scripts/screenplay/workspace";
import type { ChangeStory } from "./writing-tools";
import styles from "./story-tools.module.css";

export function WritingScene({
  doc,
  sceneId,
  editable,
  onChange,
  onCharacter,
  onElements,
}: {
  doc: ScreenplayDoc;
  sceneId: string | null;
  editable: boolean;
  onChange: ChangeStory;
  onCharacter: (name: string) => void;
  onElements: () => void;
}) {
  const scene = extractScenes(doc).find((s) => s.blockId === sceneId);
  if (!sceneId || !scene)
    return (
      <div className={styles.empty}>
        <MapPin size={24} />
        <h3>Your scene, at a glance</h3>
        <p>
          Click inside a scene to keep its notes, characters, and production
          details beside the page.
        </p>
      </div>
    );
  const note = doc.workspace?.scenes?.[sceneId] ?? {};
  const chars = sceneCharacters(doc.blocks, sceneId);
  const patch = (values: Partial<SceneNote>) =>
    onChange((current) => ({
      ...current,
      workspace: {
        ...current.workspace,
        scenes: {
          ...current.workspace?.scenes,
          [sceneId]: { ...current.workspace?.scenes?.[sceneId], ...values },
        },
      },
    }));
  return (
    <div className={styles.fields}>
      <div className={styles.sceneHeading}>
        <span className={styles.eyebrow}>
          SCENE {scene.number ?? scene.index}
        </span>
        <h3>{scene.location || scene.heading || "Untitled scene"}</h3>
        <p>
          <MapPin size={11} />
          {[scene.setting, scene.time].filter(Boolean).join(" · ") ||
            "Scene heading"}
          <span>p. {scene.page}</span>
        </p>
      </div>
      <Field label="Synopsis">
        <Textarea
          rows={3}
          disabled={!editable}
          maxLength={10000}
          value={note.synopsis ?? ""}
          onChange={(e) => patch({ synopsis: e.target.value })}
          placeholder="What changes in this scene?"
        />
      </Field>
      <Field label="Story beat">
        <Input
          disabled={!editable}
          maxLength={10000}
          value={note.beat ?? ""}
          onChange={(e) => patch({ beat: e.target.value })}
          placeholder="The invitation, the reveal…"
        />
      </Field>
      <section className={styles.section}>
        <h4>
          <Users size={13} />
          In this scene <span>{chars.length}</span>
        </h4>
        <div className={styles.chips}>
          {chars.map((name) => (
            <button type="button" key={name} onClick={() => onCharacter(name)}>
              <span>{name[0]}</span>
              {name}
            </button>
          ))}
        </div>
        {!chars.length && (
          <p className={styles.muted}>
            Characters appear as you write their dialogue.
          </p>
        )}
      </section>
      <Field
        label="Private writing notes"
        hint="Saved with the draft. Excluded from script exports."
      >
        <Textarea
          rows={3}
          disabled={!editable}
          maxLength={10000}
          value={note.notes ?? ""}
          onChange={(e) => patch({ notes: e.target.value })}
          placeholder="A thought for the next pass…"
        />
      </Field>
      <details className={styles.details}>
        <summary>
          More scene details
          <ChevronDown size={13} />
        </summary>
        <div className={styles.fields}>
          <div className={styles.pair}>
            <Field label="Progress">
              <Select
                disabled={!editable}
                value={note.status ?? "draft"}
                onChange={(e) =>
                  patch({ status: e.target.value as SceneNote["status"] })
                }
              >
                {SCENE_PROGRESS.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </Select>
            </Field>
            <Field label="Scene color">
              <Select
                disabled={!editable}
                value={note.color ?? "neutral"}
                onChange={(e) =>
                  patch({ color: e.target.value as SceneNote["color"] })
                }
              >
                {SCENE_COLORS.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Act or sequence">
            <Select
              disabled={!editable}
              value={note.sequenceId || note.actId || ""}
              onChange={(e) => {
                const value = e.target.value;
                onChange((current) => {
                  const act = current.workspace?.acts?.find(
                    (a) =>
                      a.id === value || a.sequences.some((s) => s.id === value),
                  );
                  return moveSceneToSection(
                    current,
                    sceneId,
                    act?.id ?? "",
                    act?.sequences.some((s) => s.id === value) ? value : "",
                  );
                });
              }}
            >
              <option value="">Unassigned</option>
              {doc.workspace?.acts?.flatMap((act) => [
                <option key={act.id} value={act.id}>
                  {act.title}
                </option>,
                ...act.sequences.map((s) => (
                  <option key={s.id} value={s.id}>
                    {act.title} / {s.title}
                  </option>
                )),
              ])}
            </Select>
          </Field>
          <Field label="Plot point">
            <Input
              disabled={!editable}
              maxLength={10000}
              value={note.plotPoint ?? ""}
              onChange={(e) => patch({ plotPoint: e.target.value })}
            />
          </Field>
          <Field label="Character arc in this scene">
            <Textarea
              rows={2}
              disabled={!editable}
              maxLength={10000}
              value={note.arc ?? ""}
              onChange={(e) => patch({ arc: e.target.value })}
            />
          </Field>
          <Field label="Estimated duration (seconds)">
            <Input
              type="number"
              min={0}
              max={86400}
              disabled={!editable}
              value={note.durationSeconds ?? ""}
              onChange={(e) =>
                patch({
                  durationSeconds:
                    e.target.value === ""
                      ? undefined
                      : Math.max(
                          0,
                          Math.min(86400, Number(e.target.value) || 0),
                        ),
                })
              }
            />
          </Field>
        </div>
      </details>
      <button type="button" className={styles.inlineLink} onClick={onElements}>
        <ListTree size={14} />
        Manage this scene’s elements<span>→</span>
      </button>
    </div>
  );
}
