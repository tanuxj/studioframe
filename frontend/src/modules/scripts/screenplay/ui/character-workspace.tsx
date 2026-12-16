"use client";

import { useState } from "react";
import { Plus, Search, Users, Network, ArrowRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import { newId, type ScreenplayDoc } from "@/modules/scripts/screenplay/model";
import {
  extractCharacters,
  normalizeCue,
} from "@/modules/scripts/screenplay/outline";
import {
  PROFILE_FIELDS,
  type CharacterProfile,
} from "@/modules/scripts/screenplay/workspace-model";
import { characterAppearances } from "@/modules/scripts/screenplay/workspace";
import { SharedCharacterNote } from "./shared-character-note";
import styles from "./writing-workspace.module.css";

export const PROFILE_LABELS: Record<keyof CharacterProfile, string> = {
  description: "Description",
  ageRange: "Age range",
  role: "Role in the story",
  background: "Background",
  personality: "Personality",
  motivation: "Motivation",
  arc: "Character arc",
};

export function CharacterWorkspace({
  doc,
  editable,
  onChange,
  onWrite,
  selected,
  onSelect,
  projectId,
}: {
  doc: ScreenplayDoc;
  editable: boolean;
  onChange: (doc: ScreenplayDoc) => void;
  onWrite: (id: string) => void;
  selected: string | null;
  projectId: string;
  onSelect: (name: string) => void;
}) {
  const [query, setQuery] = useState(""),
    [map, setMap] = useState(false),
    [adding, setAdding] = useState(false),
    [name, setName] = useState("");
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [relation, setRelation] = useState("");
  const detected = extractCharacters(doc),
    profiles = doc.workspace?.characters ?? {},
    relationships = doc.workspace?.relationships ?? [];
  const characters = [
    ...new Set([...detected.map((c) => c.name), ...Object.keys(profiles)]),
  ].sort((a, b) => a.localeCompare(b));
  const active =
    selected && characters.includes(selected) ? selected : characters[0];
  const appearances = active ? characterAppearances(doc, active) : [];
  const profile = profiles[active] ?? {};
  const patch = (key: keyof CharacterProfile, value: string) =>
    onChange({
      ...doc,
      workspace: {
        ...doc.workspace,
        characters: { ...profiles, [active]: { ...profile, [key]: value } },
      },
    });
  const create = () => {
    const clean = normalizeCue(name);
    if (!clean || characters.includes(clean)) return;
    onChange({
      ...doc,
      workspace: {
        ...doc.workspace,
        characters: { ...profiles, [clean]: { description: "" } },
      },
    });
    onSelect(clean);
    setAdding(false);
    setName("");
  };
  const addRelationship = () => {
    if (!from || !to || from === to || !relation.trim()) return;
    onChange({
      ...doc,
      workspace: {
        ...doc.workspace,
        relationships: [
          ...relationships,
          { id: newId(), from, to, label: relation.trim() },
        ],
      },
    });
    setRelation("");
  };
  const points = characters.map((n, i) => ({
    name: n,
    x:
      450 +
      Math.cos(
        (i / Math.max(1, characters.length)) * Math.PI * 2 - Math.PI / 2,
      ) *
        Math.min(310, characters.length * 65),
    y:
      230 +
      Math.sin(
        (i / Math.max(1, characters.length)) * Math.PI * 2 - Math.PI / 2,
      ) *
        155,
  }));
  return (
    <section className={styles.authoringView} aria-label="Character workspace">
      <header className={styles.viewHeader}>
        <div>
          <p className={styles.kicker}>THE PEOPLE IN YOUR PICTURE</p>
          <h2>Characters with somewhere to go.</h2>
          <p>
            Profiles, appearances, and relationships, connected to the actual
            screenplay.
          </p>
        </div>
        <div className={styles.viewActions}>
          <Button variant="ghost" onClick={() => setMap((v) => !v)}>
            {map ? <Users size={15} /> : <Network size={15} />}{" "}
            {map ? "Profiles" : "Relationships"}
          </Button>
          {editable && (
            <Button onClick={() => setAdding(true)}>
              <Plus size={14} />
              Add character
            </Button>
          )}
        </div>
      </header>
      {map ? (
        <>
          <div className={styles.relationshipMap}>
            <svg
              viewBox="0 0 900 470"
              role="img"
              aria-label="Character relationships"
            >
              {relationships.map((r) => {
                const a = points.find((p) => p.name === r.from),
                  b = points.find((p) => p.name === r.to);
                return a && b ? (
                  <g key={r.id}>
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke="#cad5c0"
                    />
                    <text
                      x={(a.x + b.x) / 2}
                      y={(a.y + b.y) / 2 - 7}
                      textAnchor="middle"
                      fill="#77816b"
                      fontSize="11"
                    >
                      {r.label.slice(0, 36)}
                    </text>
                  </g>
                ) : null;
              })}
              {points.map((p) => (
                <g
                  key={p.name}
                  role="button"
                  tabIndex={0}
                  aria-label={`Open profile for ${p.name}`}
                  onClick={() => {
                    onSelect(p.name);
                    setMap(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect(p.name);
                      setMap(false);
                    }
                  }}
                >
                  <rect
                    x={p.x - 67}
                    y={p.y - 24}
                    width="134"
                    height="48"
                    rx="10"
                    fill="#fff"
                    stroke="#d8e1cf"
                  />
                  <text
                    x={p.x}
                    y={p.y + 4}
                    textAnchor="middle"
                    fill="#35482d"
                    fontSize="11"
                  >
                    {p.name.length > 17 ? p.name.slice(0, 16) + "…" : p.name}
                  </text>
                </g>
              ))}
            </svg>
            {!characters.length && (
              <p className={styles.emptyView}>
                Add characters or write character cues to start building their
                relationships.
              </p>
            )}
          </div>
          {editable && characters.length > 1 && (
            <div className={styles.relationshipForm}>
              <Select
                aria-label="Relationship from"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              >
                <option value="">From character</option>
                {characters.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </Select>
              <Input
                aria-label="Relationship"
                placeholder="Sister, rival, mentor…"
                maxLength={500}
                value={relation}
                onChange={(e) => setRelation(e.target.value)}
              />
              <Select
                aria-label="Relationship to"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              >
                <option value="">To character</option>
                {characters
                  .filter((n) => n !== from)
                  .map((n) => (
                    <option key={n}>{n}</option>
                  ))}
              </Select>
              <Button
                disabled={!from || !to || from === to || !relation.trim()}
                onClick={addRelationship}
              >
                <Plus size={14} />
                Connect
              </Button>
            </div>
          )}
          <ul className={styles.relationshipList}>
            {relationships.map((r) => (
              <li key={r.id}>
                <strong>{r.from}</strong>
                <span>{r.label}</span>
                <strong>{r.to}</strong>
                {editable && (
                  <button
                    type="button"
                    aria-label={`Remove relationship between ${r.from} and ${r.to}`}
                    onClick={() =>
                      onChange({
                        ...doc,
                        workspace: {
                          ...doc.workspace,
                          relationships: relationships.filter(
                            (x) => x.id !== r.id,
                          ),
                        },
                      })
                    }
                  >
                    <X size={13} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className={styles.characterLayout}>
          <aside className={styles.characterList}>
            <label className={styles.searchField}>
              <Search size={14} />
              <input
                aria-label="Search character profiles"
                placeholder="Find a character…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {characters
              .filter((n) => n.toLowerCase().includes(query.toLowerCase()))
              .map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => onSelect(n)}
                  aria-pressed={active === n}
                >
                  <span className={styles.characterAvatar}>
                    {n.slice(0, 1)}
                  </span>
                  <span>
                    <strong>{n}</strong>
                    <small>
                      {detected.find((c) => c.name === n)?.lines ?? 0} dialogue
                      cues
                    </small>
                  </span>
                </button>
              ))}
            {!characters.length && (
              <p className={styles.emptyView}>
                Character cues become profiles automatically. You can also add
                one before they enter the story.
              </p>
            )}
          </aside>
          {active && (
            <article className={styles.characterProfile}>
              <header>
                <span className={styles.characterAvatar}>{active[0]}</span>
                <div>
                  <h3>{active}</h3>
                  <p>
                    {appearances.length} scenes ·{" "}
                    {detected.find((c) => c.name === active)?.lines ?? 0}{" "}
                    dialogue cues
                    {appearances[0]
                      ? ` · First appearance: scene ${appearances[0].number}`
                      : ""}
                  </p>
                </div>
              </header>
              <div className={styles.profileFields}>
                {PROFILE_FIELDS.map((key) => (
                  <Field key={key} label={PROFILE_LABELS[key]}>
                    {["ageRange", "role"].includes(key) ? (
                      <Input
                        value={profile[key] ?? ""}
                        maxLength={10000}
                        disabled={!editable}
                        onChange={(e) => patch(key, e.target.value)}
                        placeholder={
                          key === "ageRange"
                            ? "Early 30s"
                            : "Protagonist, antagonist, supporting…"
                        }
                      />
                    ) : (
                      <Textarea
                        rows={key === "description" ? 3 : 2}
                        value={profile[key] ?? ""}
                        maxLength={10000}
                        disabled={!editable}
                        onChange={(e) => patch(key, e.target.value)}
                        placeholder={
                          key === "arc"
                            ? "Where do they begin, and what changes?"
                            : "Add what matters to the story…"
                        }
                      />
                    )}
                  </Field>
                ))}
              </div>
              <SharedCharacterNote
                key={active}
                projectId={projectId}
                name={active}
                editable={editable}
              />
              <h4 className={styles.kicker}>SCENE APPEARANCES</h4>
              <div className={styles.appearances}>
                {appearances.map((s) => (
                  <button
                    key={s.blockId}
                    type="button"
                    onClick={() => onWrite(s.blockId)}
                  >
                    <span>{s.number}</span>
                    <strong>{s.heading}</strong>
                    <small>{s.lines} cues</small>
                    <ArrowRight size={13} />
                  </button>
                ))}
                {!appearances.length && (
                  <p className={styles.muted}>
                    No speaking appearance yet. This profile is ready for their
                    entrance.
                  </p>
                )}
              </div>
            </article>
          )}
        </div>
      )}
      <Dialog
        open={adding}
        title="Meet a new character"
        onClose={() => setAdding(false)}
        actions={
          <>
            <Button onClick={() => setAdding(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={
                !normalizeCue(name) || characters.includes(normalizeCue(name))
              }
              onClick={create}
            >
              Create profile
            </Button>
          </>
        }
      >
        <Field
          label="Character name"
          hint="Their name will be available while you write character cues."
        >
          <Input
            autoFocus
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") create();
            }}
            placeholder="MARA"
          />
        </Field>
      </Dialog>
    </section>
  );
}
