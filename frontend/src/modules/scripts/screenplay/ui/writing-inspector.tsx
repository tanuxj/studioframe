"use client";

import Link from "next/link";
import { ArrowRight, BookOpen, MapPin, Users, X } from "lucide-react";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import type { ScreenplayDoc } from "@/modules/scripts/screenplay/model";
import {
  extractCharacters,
  extractScenes,
  sceneCharacters,
} from "@/modules/scripts/screenplay/outline";
import {
  SCENE_COLORS,
  SCENE_PROGRESS,
  type SceneNote,
} from "@/modules/scripts/screenplay/workspace-model";
import { moveSceneToSection } from "@/modules/scripts/screenplay/workspace";
import { CORE_PROFILE_FIELDS, PROFILE_LABELS } from "./character-fields";
import { characterAppearances } from "@/modules/scripts/screenplay/workspace";
import styles from "./writing-workspace.module.css";

export function WritingInspector({
  doc,
  sceneId,
  character,
  mode,
  editable,
  projectId,
  scriptId,
  onMode,
  onCharacter,
  onChange,
  onJump,
  onClose,
}: {
  doc: ScreenplayDoc;
  sceneId: string | null;
  character: string | null;
  mode: "scene" | "character";
  editable: boolean;
  projectId: string;
  scriptId: string;
  onMode: (mode: "scene" | "character") => void;
  onCharacter: (name: string) => void;
  onChange: (doc: ScreenplayDoc) => void;
  onJump: (id: string) => void;
  onClose: () => void;
}) {
  const scene = extractScenes(doc).find((s) => s.blockId === sceneId),
    note = (sceneId && doc.workspace?.scenes?.[sceneId]) || {};
  const chars = sceneId ? sceneCharacters(doc.blocks, sceneId) : [];
  const profile = (character && doc.workspace?.characters?.[character]) || {};
  const appearances = character ? characterAppearances(doc, character) : [];
  const patchScene = (patch: Partial<SceneNote>) => {
    if (sceneId)
      onChange({
        ...doc,
        workspace: {
          ...doc.workspace,
          scenes: {
            ...doc.workspace?.scenes,
            [sceneId]: { ...note, ...patch },
          },
        },
      });
  };
  return (
    <aside className={styles.inspector} aria-label="Screenplay inspector">
      <header>
        <span>{mode === "scene" ? "Scene details" : "Character profile"}</span>
        <button type="button" aria-label="Close inspector" onClick={onClose}>
          <X size={16} />
        </button>
      </header>
      <div className={styles.inspectorTabs}>
        <button
          type="button"
          onClick={() => onMode("scene")}
          aria-pressed={mode === "scene"}
        >
          <BookOpen size={13} />
          Scene
        </button>
        <button
          type="button"
          onClick={() => onMode("character")}
          aria-pressed={mode === "character"}
        >
          <Users size={13} />
          Character
        </button>
      </div>
      {mode === "scene" ? (
        <div className={styles.inspectorContent}>
          {sceneId ? (
            <>
              <p className={styles.kicker}>
                SCENE {scene?.number ?? scene?.index ?? "—"} · PAGE{" "}
                {scene?.page ?? 1}
              </p>
              <h3>{scene?.heading || "Untitled scene"}</h3>
              {scene && (
                <p className={styles.inspectorFacts}>
                  <MapPin size={12} />
                  {[scene.setting, scene.location, scene.time]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
              <Field label="Synopsis">
                <Textarea
                  rows={3}
                  value={note.synopsis ?? ""}
                  maxLength={10000}
                  disabled={!editable}
                  onChange={(e) => patchScene({ synopsis: e.target.value })}
                  placeholder="What changes in this scene?"
                />
              </Field>
              <div className={styles.inspectorPair}>
                <Field label="Progress">
                  <Select
                    disabled={!editable}
                    value={note.status ?? "draft"}
                    onChange={(e) =>
                      patchScene({
                        status: e.target.value as SceneNote["status"],
                      })
                    }
                  >
                    {SCENE_PROGRESS.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Scene color">
                  <Select
                    disabled={!editable}
                    value={note.color ?? "neutral"}
                    onChange={(e) =>
                      patchScene({
                        color: e.target.value as SceneNote["color"],
                      })
                    }
                  >
                    {SCENE_COLORS.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Field label="Act or sequence">
                <Select
                  disabled={!editable}
                  value={note.sequenceId || note.actId || ""}
                  onChange={(e) => {
                    const id = e.target.value,
                      act = doc.workspace?.acts?.find(
                        (a) =>
                          a.id === id || a.sequences.some((s) => s.id === id),
                      );
                    onChange(
                      moveSceneToSection(
                        doc,
                        sceneId,
                        act?.id ?? "",
                        act?.sequences.some((s) => s.id === id) ? id : "",
                      ),
                    );
                  }}
                >
                  <option value="">Unassigned</option>
                  {doc.workspace?.acts?.flatMap((a) => [
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>,
                    ...a.sequences.map((s) => (
                      <option key={s.id} value={s.id}>
                        {a.title} / {s.title}
                      </option>
                    )),
                  ])}
                </Select>
              </Field>
              <Field label="Story beat">
                <Input
                  disabled={!editable}
                  maxLength={10000}
                  value={note.beat ?? ""}
                  onChange={(e) => patchScene({ beat: e.target.value })}
                  placeholder="The invitation, the reveal…"
                />
              </Field>
              <Field label="Plot point">
                <Input
                  disabled={!editable}
                  maxLength={10000}
                  value={note.plotPoint ?? ""}
                  onChange={(e) => patchScene({ plotPoint: e.target.value })}
                />
              </Field>
              <Field label="Character arc in this scene">
                <Textarea
                  disabled={!editable}
                  rows={2}
                  maxLength={10000}
                  value={note.arc ?? ""}
                  onChange={(e) => patchScene({ arc: e.target.value })}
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
                    patchScene({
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
              <Field
                label="Private writing notes"
                hint="Saved with the draft. Excluded from script exports."
              >
                <Textarea
                  disabled={!editable}
                  rows={4}
                  maxLength={10000}
                  value={note.notes ?? ""}
                  onChange={(e) => patchScene({ notes: e.target.value })}
                  placeholder="A thought for the next pass…"
                />
              </Field>
              <p className={styles.kicker}>CHARACTERS IN THIS SCENE</p>
              <div className={styles.characterChips}>
                {chars.map((name) => (
                  <button
                    type="button"
                    key={name}
                    onClick={() => onCharacter(name)}
                  >
                    {name}
                  </button>
                ))}
                {!chars.length && (
                  <p className={styles.muted}>No speaking characters yet.</p>
                )}
              </div>
              <Link
                href={`/projects/${projectId}/breakdown/${scriptId}`}
                className={styles.textLink}
              >
                Production breakdown
                <ArrowRight size={12} />
              </Link>
            </>
          ) : (
            <p className={styles.emptyView}>
              Select a scene or click inside the screenplay to see its details.
            </p>
          )}
        </div>
      ) : (
        <div className={styles.inspectorContent}>
          {character ? (
            <>
              <p className={styles.kicker}>CHARACTER</p>
              <h3>{character}</h3>
              <p className={styles.muted}>
                {appearances.length} scenes ·{" "}
                {extractCharacters(doc).find((c) => c.name === character)
                  ?.lines ?? 0}{" "}
                dialogue cues
              </p>
              {CORE_PROFILE_FIELDS.map((key) => (
                <Field key={key} label={PROFILE_LABELS[key]}>
                  <Textarea
                    rows={key === "description" ? 3 : 2}
                    disabled={!editable}
                    maxLength={10000}
                    value={profile[key] ?? ""}
                    onChange={(e) =>
                      onChange({
                        ...doc,
                        workspace: {
                          ...doc.workspace,
                          characters: {
                            ...doc.workspace?.characters,
                            [character]: { ...profile, [key]: e.target.value },
                          },
                        },
                      })
                    }
                  />
                </Field>
              ))}
              <p className={styles.kicker}>APPEARANCES</p>
              <div className={styles.inspectorAppearances}>
                {appearances.map((s) => (
                  <button
                    key={s.blockId}
                    type="button"
                    onClick={() => onJump(s.blockId)}
                  >
                    <span>{s.number}</span>
                    {s.heading}
                    <ArrowRight size={11} />
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className={styles.emptyView}>
              Select a character cue or choose a character from the navigator.
            </p>
          )}
        </div>
      )}
    </aside>
  );
}
