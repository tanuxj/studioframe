"use client";

import Link from "next/link";
import { ListTree, PanelRightClose } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import type { SceneEntry } from "@/modules/scripts/screenplay/outline";
import styles from "./context-panel.module.css";

export type SceneContext = { entry: SceneEntry; characters: string[]; words: number };
export type CharacterContext = { name: string; lines: number; scenes: { blockId: string; number: string; heading: string; lines: number }[] };

type Props = {
  scene: SceneContext | null;
  character: CharacterContext | null;
  breakdownHref: string;
  /** The writer's note about the character in focus, and whether it can be changed. */
  note: string;
  canEditNote: boolean;
  onSaveNote: (name: string, notes: string) => void;
  onJumpScene: (blockId: string) => void;
  onJumpCharacter: (name: string) => void;
  onClose: () => void;
};

/**
 * What the writer is looking at, and nothing else: the scene around the caret, and the character when the caret is in
 * their cue or speech. Everything here is read from the script itself.
 */
export function ContextPanel({ scene, character, breakdownHref, note, canEditNote, onSaveNote, onJumpScene, onJumpCharacter, onClose }: Props) {
  return (
    <aside className={styles.panel} aria-label="Details">
      <div className={styles.top}>
        <h2>Details</h2>
        <IconButton label="Hide details" onClick={onClose}>
          <PanelRightClose size={18} strokeWidth={1.75} aria-hidden="true" />
        </IconButton>
      </div>

      {!scene && !character && (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>Nothing selected</p>
          <p>Click into the screenplay to see the scene and characters you are working on.</p>
        </div>
      )}

      {character && (
        <section aria-labelledby="ctx-character">
          <p className={styles.kicker}>Character</p>
          <h3 id="ctx-character">{character.name}</h3>
          <p className={styles.muted}>
            {character.lines} {character.lines === 1 ? "speech" : "speeches"} in {character.scenes.length} {character.scenes.length === 1 ? "scene" : "scenes"}
          </p>
          {(canEditNote || note) && (
            <label className={styles.noteLabel}>
              <span className={styles.kicker}>Notes</span>
              <textarea
                key={`${character.name}:${note}`}
                className={styles.note}
                rows={4}
                maxLength={4000}
                defaultValue={note}
                readOnly={!canEditNote}
                placeholder="Who they are, how they speak, what they want."
                aria-label={`Notes about ${character.name}`}
                onBlur={(e) => {
                  if (canEditNote && e.target.value.trim() !== note) onSaveNote(character.name, e.target.value);
                }}
              />
            </label>
          )}
          <ul className={styles.list}>
            {character.scenes.map((s) => (
              <li key={s.blockId}>
                <button type="button" onClick={() => onJumpScene(s.blockId)} title={s.heading}>
                  <span className={styles.num}>{s.number}</span>
                  <span className={styles.label}>{s.heading || "Untitled scene"}</span>
                  <span className={styles.muted}>{s.lines}×</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {scene && (
        <section aria-labelledby="ctx-scene">
          <p className={styles.kicker}>Scene</p>
          <h3 id="ctx-scene">{scene.entry.heading || "Untitled scene"}</h3>
          <p className={styles.muted}>
            Scene {scene.entry.number ?? scene.entry.index} · page {scene.entry.page} · {scene.words} {scene.words === 1 ? "word" : "words"}
          </p>
          {(scene.entry.setting || scene.entry.time) && (
            <dl className={styles.facts}>
              {scene.entry.setting && (
                <div>
                  <dt>Setting</dt>
                  <dd>{scene.entry.setting === "INT" ? "Interior" : scene.entry.setting === "EXT" ? "Exterior" : "Interior / exterior"}</dd>
                </div>
              )}
              {scene.entry.location && (
                <div>
                  <dt>Location</dt>
                  <dd>{scene.entry.location}</dd>
                </div>
              )}
              {scene.entry.time && (
                <div>
                  <dt>Time</dt>
                  <dd>{scene.entry.time}</dd>
                </div>
              )}
            </dl>
          )}
          <p className={styles.kicker}>In this scene</p>
          {scene.characters.length === 0 ? (
            <p className={styles.muted}>No one speaks yet.</p>
          ) : (
            <ul className={styles.chips}>
              {scene.characters.map((n) => (
                <li key={n}>
                  <button type="button" onClick={() => onJumpCharacter(n)} title={`Go to ${n}'s next line`}>
                    {n}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Link href={breakdownHref} className={styles.link}>
            <ListTree size={16} strokeWidth={1.75} aria-hidden="true" /> Breakdown for this script
          </Link>
        </section>
      )}
    </aside>
  );
}
