"use client";

import { useState } from "react";
import { ArrowUpRight, ChevronDown, Plus, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import type { ScreenplayDoc } from "@/modules/scripts/screenplay/model";
import {
  normalizeCue,
  sceneCharacters,
} from "@/modules/scripts/screenplay/outline";
import {
  characterDirectory,
  characterSceneAppearances,
  createCharacter,
  updateCharacter,
} from "@/modules/scripts/screenplay/characters";
import { PROFILE_LABELS, STORY_ROLES } from "./character-fields";
import type { ChangeStory } from "./writing-tools";
import styles from "./story-tools.module.css";

export function WritingCharacters({
  doc,
  sceneId,
  character,
  editable,
  onChange,
  onSelect,
  onJump,
}: {
  doc: ScreenplayDoc;
  sceneId: string | null;
  character: string | null;
  editable: boolean;
  onChange: ChangeStory;
  onSelect: (name: string) => void;
  onJump: (id: string) => void;
}) {
  const [query, setQuery] = useState(""),
    [name, setName] = useState(""),
    [error, setError] = useState("");
  const directory = characterDirectory(doc),
    cast = sceneId ? sceneCharacters(doc.blocks, sceneId) : [];
  const selected =
    directory.find((c) => c.name === character) ??
    directory.find((c) => cast.includes(c.name)) ??
    directory[0];
  const results = directory.filter((c) =>
    c.name.toLowerCase().includes(query.toLowerCase()),
  );
  const appearances = selected
    ? characterSceneAppearances(doc, selected.name)
    : [];
  const profile = selected?.profile ?? {};
  return (
    <div className={styles.fields}>
      <label className={styles.search}>
        <Search size={13} />
        <input
          type="search"
          aria-label="Search story characters"
          placeholder="Find someone in your story…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {query ? (
        <div className={styles.characterResults}>
          {results.map((c) => (
            <button
              type="button"
              key={c.id}
              onClick={() => {
                onSelect(c.name);
                setQuery("");
              }}
            >
              <span className={styles.avatar}>{c.name[0]}</span>
              <span>
                <strong>{c.name}</strong>
                <small>{c.profile.role || "Character"}</small>
              </span>
              <ArrowUpRight size={12} />
            </button>
          ))}
          {!results.length && (
            <p className={styles.muted}>No characters match your search.</p>
          )}
        </div>
      ) : (
        <>
          {cast.length > 0 && (
            <section className={styles.section}>
              <h4>In this scene</h4>
              <div className={styles.chips}>
                {cast
                  .filter((n) => directory.some((c) => c.name === n))
                  .map((n) => (
                    <button
                      type="button"
                      key={n}
                      aria-pressed={selected?.name === n}
                      onClick={() => onSelect(n)}
                    >
                      {n}
                    </button>
                  ))}
              </div>
            </section>
          )}
          {selected ? (
            <>
              <Field label="Character">
                <Select
                  value={selected.name}
                  onChange={(e) => onSelect(e.target.value)}
                >
                  {directory.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className={styles.characterHeading}>
                <span className={styles.avatar}>{selected.name[0]}</span>
                <div>
                  <h3>{selected.name}</h3>
                  <p>
                    {appearances.length} scenes · {selected.dialogueCount}{" "}
                    dialogue cues
                  </p>
                </div>
              </div>
              <Field label="Character description">
                <Textarea
                  rows={3}
                  disabled={!editable}
                  maxLength={10000}
                  value={profile.description ?? ""}
                  onChange={(e) =>
                    onChange((current) =>
                      updateCharacter(current, selected.name, {
                        description: e.target.value,
                      }),
                    )
                  }
                  placeholder="The person behind the dialogue…"
                />
              </Field>
              <div className={styles.pair}>
                <Field label="Story role">
                  <Select
                    disabled={!editable}
                    value={profile.role ?? ""}
                    onChange={(e) =>
                      onChange((current) =>
                        updateCharacter(current, selected.name, {
                          role: e.target.value,
                        }),
                      )
                    }
                  >
                    <option value="">Choose a role</option>
                    {profile.role && !STORY_ROLES.includes(profile.role) && (
                      <option>{profile.role}</option>
                    )}
                    {STORY_ROLES.map((role) => (
                      <option key={role}>{role}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Age range">
                  <Input
                    disabled={!editable}
                    maxLength={10000}
                    value={profile.ageRange ?? ""}
                    onChange={(e) =>
                      onChange((current) =>
                        updateCharacter(current, selected.name, {
                          ageRange: e.target.value,
                        }),
                      )
                    }
                    placeholder="Early 30s"
                  />
                </Field>
              </div>
              <details className={styles.details}>
                <summary>
                  More character details
                  <ChevronDown size={13} />
                </summary>
                <div className={styles.fields}>
                  {(
                    ["background", "personality", "motivation", "arc"] as const
                  ).map((key) => (
                    <Field key={key} label={PROFILE_LABELS[key]}>
                      <Textarea
                        rows={3}
                        disabled={!editable}
                        maxLength={10000}
                        value={profile[key] ?? ""}
                        onChange={(e) =>
                          onChange((current) =>
                            updateCharacter(current, selected.name, {
                              [key]: e.target.value,
                            }),
                          )
                        }
                      />
                    </Field>
                  ))}
                </div>
              </details>
              <details className={styles.details}>
                <summary>
                  Scene appearances <span>{appearances.length}</span>
                  <ChevronDown size={13} />
                </summary>
                <div className={styles.appearances}>
                  {appearances.map((scene) => (
                    <button
                      type="button"
                      key={scene.id}
                      onClick={() => onJump(scene.id)}
                    >
                      <span>{scene.number}</span>
                      <div>
                        {scene.location || scene.heading}
                        <small>{scene.participation}</small>
                      </div>
                      <ArrowUpRight size={12} />
                    </button>
                  ))}
                  {!appearances.length && (
                    <p className={styles.muted}>
                      Their story is ready for an entrance.
                    </p>
                  )}
                </div>
              </details>
            </>
          ) : (
            <div className={styles.empty}>
              <Users size={24} />
              <h3>Every story starts with someone</h3>
              <p>Write a character cue or add a character here.</p>
            </div>
          )}
        </>
      )}
      {editable && (
        <details className={styles.details}>
          <summary>
            <Plus size={13} />
            Add character
          </summary>
          <form
            className={styles.fields}
            onSubmit={(e) => {
              e.preventDefault();
              const clean = normalizeCue(name);
              if (!onChange((current) => createCharacter(current, clean))) {
                setError(
                  "Choose a unique name, up to 60 characters. The limit is 500 profiles.",
                );
                return;
              }
              onSelect(clean);
              setName("");
              setQuery("");
              setError("");
            }}
          >
            <Field label="New character name" error={error || undefined}>
              <Input
                required
                maxLength={60}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError("");
                }}
                placeholder="Who will we meet?"
              />
            </Field>
            <Button type="submit" disabled={!name.trim()}>
              <Plus size={13} />
              Create character
            </Button>
          </form>
        </details>
      )}
    </div>
  );
}
