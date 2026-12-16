"use client";
import { useState } from "react";
import { ArrowUpRight, Network, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import { newId, type ScreenplayDoc } from "@/modules/scripts/screenplay/model";
import type { CharacterRelationship } from "@/modules/scripts/screenplay/workspace-model";
import { characterDirectory } from "@/modules/scripts/screenplay/characters";
import { RELATIONSHIP_TYPES } from "./character-fields";
import styles from "./character-studio.module.css";

export function CharacterRelationships({
  doc,
  name,
  editable,
  onChange,
  onSelect,
}: {
  doc: ScreenplayDoc;
  name: string;
  editable: boolean;
  onChange: (doc: ScreenplayDoc) => void;
  onSelect: (name: string) => void;
}) {
  const [adding, setAdding] = useState(false),
    [target, setTarget] = useState(""),
    [type, setType] = useState("Friends"),
    [description, setDescription] = useState("");
  const all = doc.workspace?.relationships ?? [],
    links = all.filter((r) => r.from === name || r.to === name);
  const characters = characterDirectory(doc),
    neighbors = [
      ...new Set(links.map((r) => (r.from === name ? r.to : r.from))),
    ];
  const visible = neighbors.slice(0, 10);
  const points = visible.map((other, index) => ({
    name: other,
    x:
      340 +
      Math.cos((index / visible.length) * Math.PI * 2 - Math.PI / 2) * 238,
    y:
      205 +
      Math.sin((index / visible.length) * Math.PI * 2 - Math.PI / 2) * 147,
  }));
  const update = (id: string, patch: Partial<CharacterRelationship>) =>
    onChange({
      ...doc,
      workspace: {
        ...doc.workspace,
        relationships: all.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      },
    });
  const duplicate = all.some(
    (r) =>
      (r.from === name && r.to === target) ||
      (r.to === name && r.from === target),
  );
  const create = () => {
    if (!target || duplicate) return;
    onChange({
      ...doc,
      workspace: {
        ...doc.workspace,
        relationships: [
          ...all,
          {
            id: newId(),
            from: name,
            to: target,
            label: type,
            type,
            description,
          },
        ],
      },
    });
    setAdding(false);
    setTarget("");
    setDescription("");
  };
  return (
    <div className={styles.tabBody}>
      <div className={styles.sectionHeading}>
        <div>
          <p className={styles.eyebrow}>THE SPACE BETWEEN PEOPLE</p>
          <h2>Every connection changes them.</h2>
          <p>One relationship, seen from both sides.</p>
        </div>
        {editable && (
          <Button onClick={() => setAdding(true)}>
            <Plus size={15} />
            Add relationship
          </Button>
        )}
      </div>
      {links.length ? (
        <>
          <div className={styles.mapSurface}>
            <span className={styles.mapLabel}>
              <Network size={14} />
              Relationship map
            </span>
            <svg
              viewBox="0 0 680 410"
              role="img"
              aria-label="Character relationships"
            >
              {points.map((point) => (
                <g key={point.name}>
                  <path
                    d={`M340 205 Q${point.x} 205 ${point.x} ${point.y}`}
                    fill="none"
                    stroke="#ced5c5"
                    strokeWidth="1.5"
                  />
                  <text
                    x={(340 + point.x) / 2 + 12}
                    y={(205 + point.y) / 2}
                    fill="#87956f"
                    fontSize="10"
                  >
                    {(() => {
                      const link = links.find(
                        (r) => r.from === point.name || r.to === point.name,
                      );
                      return (link?.type || link?.label || "").slice(0, 28);
                    })()}
                  </text>
                  <g
                    role="button"
                    tabIndex={0}
                    aria-label={`Open profile for ${point.name}`}
                    onClick={() => onSelect(point.name)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelect(point.name);
                      }
                    }}
                  >
                    <rect
                      x={point.x - 66}
                      y={point.y - 24}
                      width="132"
                      height="48"
                      rx="8"
                      fill="white"
                      stroke="#dce1d5"
                    />
                    <text
                      x={point.x}
                      y={point.y + 4}
                      textAnchor="middle"
                      fill="#384333"
                      fontSize="12"
                    >
                      {point.name.length > 17
                        ? point.name.slice(0, 16) + "…"
                        : point.name}
                    </text>
                  </g>
                </g>
              ))}
              <circle
                cx="340"
                cy="205"
                r="45"
                fill="#edf1e5"
                stroke="#cbd5ba"
              />
              <text
                x="340"
                y="201"
                textAnchor="middle"
                fill="#4e653c"
                fontSize="20"
              >
                {name[0]}
              </text>
              <text
                x="340"
                y="220"
                textAnchor="middle"
                fill="#4e653c"
                fontSize="9"
              >
                {name.length > 15 ? name.slice(0, 14) + "…" : name}
              </text>
            </svg>
            {neighbors.length > 10 && (
              <p>
                Showing ten connections. Every relationship is listed below.
              </p>
            )}
          </div>
          <div className={styles.relationships}>
            {links.map((link) => {
              const other = link.from === name ? link.to : link.from;
              return (
                <details key={link.id} className={styles.relationshipRow}>
                  <summary>
                    <span className={styles.smallAvatar}>{other[0]}</span>
                    <strong>{other}</strong>
                    <span className={styles.tag}>
                      {link.type || link.label}
                    </span>
                    <ArrowUpRight size={15} />
                  </summary>
                  <div className={styles.relationshipDetail}>
                    <button
                      className={styles.textButton}
                      onClick={() => onSelect(other)}
                    >
                      Open {other}’s profile <ArrowUpRight size={13} />
                    </button>
                    <div className={styles.fieldGrid}>
                      <Field label="Relationship type">
                        <Select
                          disabled={!editable}
                          value={link.type ?? "Other"}
                          onChange={(e) =>
                            update(link.id, { type: e.target.value })
                          }
                        >
                          {RELATIONSHIP_TYPES.map((t) => (
                            <option key={t}>{t}</option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Relationship label">
                        <Input
                          disabled={!editable}
                          value={link.label}
                          maxLength={500}
                          onChange={(e) =>
                            update(link.id, { label: e.target.value })
                          }
                        />
                      </Field>
                    </div>
                    {(
                      [
                        [
                          "description",
                          "Their connection",
                          "How did they come into each other’s lives?",
                        ],
                        [
                          "dynamics",
                          "Emotional dynamics",
                          "What draws them together, and pushes them apart?",
                        ],
                        [
                          "conflict",
                          "Conflict",
                          "What lies unresolved between them?",
                        ],
                        [
                          "progression",
                          "How it changes",
                          "Where does this relationship begin and end?",
                        ],
                      ] as const
                    ).map(([key, label, prompt]) => (
                      <Field key={key} label={label}>
                        <Textarea
                          rows={3}
                          disabled={!editable}
                          value={link[key] ?? ""}
                          maxLength={10000}
                          placeholder={prompt}
                          onChange={(e) =>
                            update(link.id, { [key]: e.target.value })
                          }
                        />
                      </Field>
                    ))}
                    {editable && (
                      <Button
                        variant="ghost"
                        onClick={() =>
                          onChange({
                            ...doc,
                            workspace: {
                              ...doc.workspace,
                              relationships: all.filter(
                                (r) => r.id !== link.id,
                              ),
                            },
                          })
                        }
                      >
                        <Trash2 size={14} />
                        Remove relationship
                      </Button>
                    )}
                  </div>
                </details>
              );
            })}
          </div>
        </>
      ) : (
        <div className={styles.emptyPanel}>
          <Network size={30} strokeWidth={1.3} />
          <h3>No one exists in isolation.</h3>
          <p>Connect {name} to someone who shapes their story.</p>
          {editable && (
            <Button onClick={() => setAdding(true)}>
              <Plus size={14} />
              Add a relationship
            </Button>
          )}
        </div>
      )}
      <Dialog
        open={adding}
        title="A new connection"
        onClose={() => setAdding(false)}
        actions={
          <>
            <Button onClick={() => setAdding(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!target || duplicate}
              onClick={create}
            >
              Connect characters
            </Button>
          </>
        }
      >
        <Field label="Related character">
          <Select
            autoFocus
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          >
            <option value="">Choose a character</option>
            {characters
              .filter((c) => c.name !== name)
              .map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
          </Select>
        </Field>
        {characters.length < 2 && (
          <p className={styles.muted}>
            Create another character to connect them.
          </p>
        )}
        {duplicate && (
          <p role="alert">
            These characters already share a relationship. Edit their existing
            connection below the map.
          </p>
        )}
        <Field label="Relationship type">
          <Select value={type} onChange={(e) => setType(e.target.value)}>
            {RELATIONSHIP_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </Field>
        <Field label="Their connection" hint="Optional">
          <Textarea
            rows={3}
            value={description}
            maxLength={10000}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What ties these two people together?"
          />
        </Field>
      </Dialog>
    </div>
  );
}
