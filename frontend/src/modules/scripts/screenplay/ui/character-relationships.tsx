"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import { newId, type ScreenplayDoc } from "@/modules/scripts/screenplay/model";
import type { CharacterRelationship } from "@/modules/scripts/screenplay/workspace-model";
import { characterDirectory } from "@/modules/scripts/screenplay/characters";
import { RELATIONSHIP_TYPES } from "./character-fields";
import { RelationshipCanvas } from "./relationship-canvas";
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
  const latest = useRef(doc);
  useEffect(() => {
    latest.current = doc;
  }, [doc]);
  const [source, setSource] = useState(name);
  const [label, setLabel] = useState("");
  const [inspected, setInspected] = useState<string | null>(null);
  useEffect(() => {
    if (inspected)
      document
        .getElementById(`relationship-${inspected}`)
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [inspected]);
  const [adding, setAdding] = useState(false),
    [target, setTarget] = useState(""),
    [type, setType] = useState("Friends"),
    [description, setDescription] = useState("");
  const all = doc.workspace?.relationships ?? [],
    links = all.filter(
      (r) => r.from === name || r.to === name || r.id === inspected,
    );
  const characters = characterDirectory(doc);
  const openConnection = (from = name, to = "") => {
    const existing = all.find(
      (r) =>
        (r.from === from && r.to === to) || (r.from === to && r.to === from),
    );
    if (existing) {
      setInspected(existing.id);
      return;
    }
    setSource(from);
    setTarget(to);
    setLabel("");
    setDescription("");
    setAdding(true);
  };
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
      (r.from === source && r.to === target) ||
      (r.to === source && r.from === target),
  );
  const create = () => {
    if (!target || !source || source === target || duplicate) return;
    onChange({
      ...doc,
      workspace: {
        ...doc.workspace,
        relationships: [
          ...all,
          {
            id: newId(),
            from: source,
            to: target,
            label: label.trim() || type,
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
          <h2>Map the people in your story.</h2>
          <p>
            Arrange your cast. Connect characters. Explore what brings them
            together.
          </p>
        </div>
        {editable && (
          <Button onClick={() => openConnection()}>
            <Plus size={15} />
            Add relationship
          </Button>
        )}
      </div>
      <RelationshipCanvas
        characters={characters}
        active={name}
        relationships={all}
        layout={doc.workspace?.relationshipLayout ?? {}}
        editable={editable}
        onLayout={(id, point) => {
          const current = latest.current;
          onChange({
            ...current,
            workspace: {
              ...current.workspace,
              relationshipLayout: {
                ...current.workspace?.relationshipLayout,
                [id]: point,
              },
            },
          });
        }}
        onConnect={openConnection}
        onOpen={onSelect}
        onEdit={setInspected}
      />
      {links.length ? (
        <>
          <div className={styles.relationships}>
            {links.map((link) => {
              const other = link.from === name ? link.to : link.from;
              return (
                <details
                  id={`relationship-${link.id}`}
                  key={link.id}
                  open={inspected === link.id || undefined}
                  className={styles.relationshipRow}
                >
                  <summary>
                    <span className={styles.smallAvatar}>{other[0]}</span>
                    <strong>
                      {link.from === name || link.to === name
                        ? other
                        : `${link.from} & ${link.to}`}
                    </strong>
                    <span className={styles.tag}>
                      {link.label || link.type}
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
        <p className={styles.muted}>
          No connections for {name} yet. Choose a character’s link handle to
          make the first connection.
        </p>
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
              disabled={!target || !source || source === target || duplicate}
              onClick={create}
            >
              Connect characters
            </Button>
          </>
        }
      >
        <Field label="From character">
          <Select
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              if (e.target.value === target) setTarget("");
            }}
          >
            {characters.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="To character">
          <Select
            autoFocus
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          >
            <option value="">Choose a character</option>
            {characters
              .filter((c) => c.name !== source)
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
        <Field label="Connection label" hint="Optional ? shown on the canvas">
          <Input
            value={label}
            maxLength={500}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Childhood friends, hidden rivalry"
          />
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
