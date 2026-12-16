"use client";

import { useCallback, useId, useMemo, useState } from "react";
import Link from "next/link";
import { Banner } from "@/components/feedback/banner";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import {
  CATEGORIES,
  SCENE_STATUSES,
  SCENE_STATUS_LABELS,
  categoryInfo,
  elementKey,
  isCategory,
  type CategoryKey,
} from "@/modules/breakdown/categories";
import { ElementCatalogue } from "./element-catalogue";
import type { BreakdownView, ElementView } from "@/modules/breakdown/service";
import type { Suggestion } from "@/modules/breakdown/suggest";
import { ApiError, breakdownApi } from "./breakdown-api";
import styles from "./breakdown.module.css";

type Props = {
  projectId: string;
  scriptId: string;
  initial: BreakdownView;
  initialSuggestions: Suggestion[];
  canEdit: boolean;
  archived: boolean;
};

const sugKey = (s: Suggestion) =>
  `${s.sceneBlockId}|${s.category}|${elementKey(s.name)}`;

export function BreakdownWorkspace({
  projectId,
  scriptId,
  initial,
  initialSuggestions,
  canEdit,
  archived,
}: Props) {
  const api = useMemo(
    () => breakdownApi(projectId, scriptId),
    [projectId, scriptId],
  );
  const [view, setView] = useState(initial);
  const [suggestions, setSuggestions] = useState(initialSuggestions);
  const [selectedId, setSelectedId] = useState<string | null>(
    initial.scenes[0]?.blockId ?? null,
  );
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [addCategory, setAddCategory] = useState<CategoryKey>("props");
  const [addName, setAddName] = useState("");
  const [notesDraft, setNotesDraft] = useState<{
    id: string;
    text: string;
  } | null>(null);
  const [tab, setTab] = useState<"scenes" | "catalogue">("scenes");
  const listId = useId();

  const editable = canEdit && !archived;
  const scene =
    view.scenes.find((s) => s.blockId === selectedId) ?? view.scenes[0] ?? null;
  const elementById = useMemo(
    () => new Map(view.elements.map((e) => [e.id, e])),
    [view.elements],
  );
  const sceneItems = useMemo(
    () =>
      scene ? view.items.filter((i) => i.sceneBlockId === scene.blockId) : [],
    [view.items, scene],
  );
  const sceneSuggestions = useMemo(
    () =>
      scene
        ? suggestions.filter(
            (s) =>
              s.sceneBlockId === scene.blockId && !dismissed.has(sugKey(s)),
          )
        : [],
    [suggestions, scene, dismissed],
  );

  const refresh = useCallback(async () => {
    const [v, s] = await Promise.all([api.get(), api.suggestions()]);
    setView(v);
    setSuggestions(s);
    setPicked(
      (p) => new Set([...p].filter((k) => s.some((x) => sugKey(x) === k))),
    );
  }, [api]);

  /** Run a change, then reload from the server so the screen always shows what is stored. */
  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      await refresh();
      if (done) setNotice(done);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong.");
      try {
        await refresh();
      } catch {
        /* keep the first error */
      }
    } finally {
      setBusy(false);
    }
  };

  const addElement = () =>
    run(async () => {
      if (!scene) return;
      const name = addName.trim();
      if (!name) throw new ApiError("Enter a name.", 400);
      let el: ElementView | undefined = view.elements.find(
        (e) =>
          e.category === addCategory && elementKey(e.name) === elementKey(name),
      );
      if (!el) el = await api.createElement({ category: addCategory, name });
      await api.addItem({ sceneBlockId: scene.blockId, elementId: el.id });
      setAddName("");
    });

  const accept = (items: Suggestion[]) =>
    run(async () => {
      const r = await api.accept(
        items.map((s) => ({
          sceneBlockId: s.sceneBlockId,
          category: s.category,
          name: s.name,
        })),
      );
      setPicked(new Set());
      setNotice(`Added ${r.added} item${r.added === 1 ? "" : "s"}.`);
    });

  const grouped = useMemo(() => {
    const out = new Map<CategoryKey, typeof sceneItems>();
    for (const i of sceneItems) {
      const e = elementById.get(i.elementId);
      if (!e || !isCategory(e.category)) continue;
      out.set(e.category, [...(out.get(e.category) ?? []), i]);
    }
    return CATEGORIES.filter((c) => out.has(c.key)).map((c) => ({
      cat: c,
      items: out.get(c.key) ?? [],
    }));
  }, [sceneItems, elementById]);

  const safeAll = suggestions.filter(
    (s) => s.category === "cast" || s.category === "location",
  );
  const impactCount = view.impact.changed.length + view.impact.orphaned.length;

  return (
    <div>
      {archived && (
        <Banner tone="warning">
          This project is archived, so its breakdown is read-only.
        </Banner>
      )}
      {!canEdit && !archived && (
        <Banner>You can read this breakdown but not change it.</Banner>
      )}
      {error && (
        <Banner
          tone="error"
          action={<Button onClick={() => setError(null)}>Dismiss</Button>}
        >
          {error}
        </Banner>
      )}
      {notice && <Banner tone="info">{notice}</Banner>}

      {impactCount > 0 && (
        <Banner tone="warning">
          <strong>The script changed since this breakdown was made.</strong>{" "}
          Nothing was changed for you. Review each scene:
          <ul className={styles.impactList} data-testid="impact">
            {view.impact.changed.map((c) => (
              <li key={c.sceneBlockId}>
                <span>
                  Heading changed: {c.was} → <strong>{c.now}</strong> (
                  {c.itemCount} item{c.itemCount === 1 ? "" : "s"})
                </span>
                {editable && (
                  <Button
                    onClick={() =>
                      run(
                        () =>
                          api.resolve({
                            action: "confirm",
                            sceneBlockId: c.sceneBlockId,
                          }),
                        "Heading confirmed.",
                      )
                    }
                    disabled={busy}
                  >
                    Keep items
                  </Button>
                )}
              </li>
            ))}
            {view.impact.orphaned.map((o) => (
              <OrphanRow
                key={o.sceneBlockId}
                orphan={o}
                scenes={view.scenes}
                editable={editable}
                busy={busy}
                onResolve={(input) =>
                  run(
                    () => api.resolve(input),
                    input.action === "move" ? "Items moved." : "Items removed.",
                  )
                }
              />
            ))}
          </ul>
        </Banner>
      )}

      <div className={styles.tabs} role="tablist" aria-label="Breakdown views">
        <button
          type="button"
          role="tab"
          id="bd-tab-scenes"
          aria-selected={tab === "scenes"}
          aria-controls="bd-view"
          className={styles.tab}
          onClick={() => setTab("scenes")}
        >
          Scenes
        </button>
        <button
          type="button"
          role="tab"
          id="bd-tab-catalogue"
          aria-selected={tab === "catalogue"}
          aria-controls="bd-view"
          className={styles.tab}
          onClick={() => setTab("catalogue")}
        >
          Element catalogue ({view.elements.length})
        </button>
        <Link
          className={styles.tabsLink}
          href={`/projects/${projectId}/breakdown/${scriptId}/reports`}
        >
          Reports and exports
        </Link>
      </div>

      <div
        id="bd-view"
        role="tabpanel"
        aria-labelledby={
          tab === "scenes" ? "bd-tab-scenes" : "bd-tab-catalogue"
        }
      >
        {tab === "catalogue" ? (
          <ElementCatalogue
            view={view}
            api={api}
            editable={editable}
            busy={busy}
            run={run}
          />
        ) : view.scenes.length === 0 ? (
          <p className={styles.muted}>
            This screenplay has no scene headings yet. Write a heading such as
            “INT. KITCHEN - DAY” and the scenes will appear here.
          </p>
        ) : (
          <div className={styles.workspace}>
            <nav className={styles.sceneNav} aria-label="Scenes">
              <h2>
                Scenes ({view.scenes.length}) · {view.elements.length} element
                {view.elements.length === 1 ? "" : "s"}
              </h2>
              <ul className={styles.sceneList}>
                {view.scenes.map((s) => (
                  <li key={s.blockId}>
                    <button
                      type="button"
                      className={cn(
                        styles.sceneBtn,
                        scene?.blockId === s.blockId && styles.sceneActive,
                      )}
                      aria-current={
                        scene?.blockId === s.blockId ? "true" : undefined
                      }
                      onClick={() => setSelectedId(s.blockId)}
                    >
                      <span className={styles.sceneNum}>
                        {s.number ?? s.index}
                      </span>
                      <span className={styles.sceneHead}>{s.heading}</span>
                      <span className={styles.sceneCount}>
                        <span
                          className={styles.dot}
                          data-status={s.status}
                          title={
                            SCENE_STATUS_LABELS[
                              s.status as keyof typeof SCENE_STATUS_LABELS
                            ]
                          }
                        />
                        {s.itemCount}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>

            {scene && (
              <div className={styles.panel} data-testid="scene-panel">
                <h2 className={styles.sceneTitle}>
                  {scene.number ?? scene.index}. {scene.heading}
                </h2>
                <div className={styles.row}>
                  <Field label="Scene status">
                    <Select
                      value={scene.status}
                      disabled={!editable || busy}
                      onChange={(e) =>
                        run(() =>
                          api.setScene(scene.blockId, {
                            status: e.target.value,
                          }),
                        )
                      }
                    >
                      {SCENE_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {SCENE_STATUS_LABELS[s]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  {editable && safeAll.length > 0 && (
                    <Button onClick={() => accept(safeAll)} disabled={busy}>
                      Add all suggested cast and locations ({safeAll.length})
                    </Button>
                  )}
                </div>

                <section className={styles.card} aria-labelledby="bd-items">
                  <h3 id="bd-items">Breakdown for this scene</h3>
                  {grouped.length === 0 ? (
                    <p className={styles.muted}>
                      Nothing broken down yet.
                      {editable
                        ? " Add elements below or accept suggestions."
                        : ""}
                    </p>
                  ) : (
                    grouped.map(({ cat, items }) => (
                      <div
                        key={cat.key}
                        className={styles.group}
                        data-testid={`group-${cat.key}`}
                      >
                        <div className={styles.groupName}>
                          <span
                            className={styles.swatch}
                            style={{ background: cat.color }}
                            aria-hidden="true"
                          />
                          {cat.label}
                        </div>
                        <ul className={styles.chips}>
                          {items.map((i) => {
                            const e = elementById.get(i.elementId);
                            return (
                              <li
                                key={i.id}
                                className={styles.chip}
                                style={{ ["--chip" as string]: cat.color }}
                              >
                                <span>{e?.name}</span>
                                {editable ? (
                                  <>
                                    <input
                                      type="number"
                                      min={1}
                                      max={999}
                                      aria-label={`Quantity of ${e?.name}`}
                                      defaultValue={i.quantity}
                                      onBlur={(ev) => {
                                        const q = Math.round(
                                          Number(ev.target.value),
                                        );
                                        if (
                                          q >= 1 &&
                                          q <= 999 &&
                                          q !== i.quantity
                                        )
                                          void run(() =>
                                            api.updateItem(i.id, {
                                              quantity: q,
                                            }),
                                          );
                                        else
                                          ev.target.value = String(i.quantity);
                                      }}
                                    />
                                    <button
                                      type="button"
                                      aria-label={`Remove ${e?.name} from this scene`}
                                      onClick={() =>
                                        run(() => api.removeItem(i.id))
                                      }
                                      disabled={busy}
                                    >
                                      ×
                                    </button>
                                  </>
                                ) : (
                                  i.quantity > 1 && (
                                    <span className={styles.muted}>
                                      ×{i.quantity}
                                    </span>
                                  )
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))
                  )}
                  {editable && (
                    <form
                      className={styles.row}
                      onSubmit={(ev) => {
                        ev.preventDefault();
                        void addElement();
                      }}
                    >
                      <Field label="Category">
                        <Select
                          value={addCategory}
                          onChange={(e) =>
                            setAddCategory(e.target.value as CategoryKey)
                          }
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c.key} value={c.key}>
                              {c.label}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Element">
                        <Input
                          value={addName}
                          onChange={(e) => setAddName(e.target.value)}
                          maxLength={120}
                          list={listId}
                          placeholder="Red umbrella"
                        />
                      </Field>
                      <datalist id={listId}>
                        {view.elements
                          .filter((e) => e.category === addCategory)
                          .map((e) => (
                            <option key={e.id} value={e.name} />
                          ))}
                      </datalist>
                      <Button
                        type="submit"
                        variant="primary"
                        disabled={busy || !addName.trim()}
                      >
                        Add to scene
                      </Button>
                    </form>
                  )}
                </section>

                {editable && sceneSuggestions.length > 0 && (
                  <section className={styles.card} aria-labelledby="bd-sug">
                    <h3 id="bd-sug">Suggestions from the script</h3>
                    <p className={styles.muted}>
                      Found by reading the scene. Nothing is added until you
                      choose it.
                    </p>
                    <ul className={styles.suggest}>
                      {sceneSuggestions.map((s) => {
                        const k = sugKey(s);
                        return (
                          <li key={k}>
                            <label>
                              <input
                                type="checkbox"
                                checked={picked.has(k)}
                                onChange={(e) =>
                                  setPicked((p) => {
                                    const n = new Set(p);
                                    if (e.target.checked) n.add(k);
                                    else n.delete(k);
                                    return n;
                                  })
                                }
                              />
                              <span
                                className={styles.swatch}
                                style={{
                                  background: categoryInfo(s.category).color,
                                }}
                                aria-hidden="true"
                              />
                              <span>
                                {s.name}{" "}
                                <span className={styles.reason}>
                                  · {categoryInfo(s.category).label} ·{" "}
                                  {s.reason}
                                </span>
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                    <div className={styles.row}>
                      <Button
                        onClick={() =>
                          accept(
                            sceneSuggestions.filter((s) =>
                              picked.has(sugKey(s)),
                            ),
                          )
                        }
                        disabled={
                          busy ||
                          !sceneSuggestions.some((s) => picked.has(sugKey(s)))
                        }
                      >
                        Add selected
                      </Button>
                      <Button
                        onClick={() => accept(sceneSuggestions)}
                        disabled={busy}
                      >
                        Add all ({sceneSuggestions.length})
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={
                          busy ||
                          !sceneSuggestions.some((s) => picked.has(sugKey(s)))
                        }
                        onClick={() => {
                          setDismissed(
                            (old) =>
                              new Set([
                                ...old,
                                ...sceneSuggestions
                                  .filter((s) => picked.has(sugKey(s)))
                                  .map(sugKey),
                              ]),
                          );
                          setPicked(new Set());
                        }}
                      >
                        Dismiss selected
                      </Button>
                    </div>
                  </section>
                )}
                {editable && dismissed.size > 0 && (
                  <Button
                    variant="ghost"
                    onClick={() => setDismissed(new Set())}
                  >
                    Review dismissed suggestions ({dismissed.size})
                  </Button>
                )}

                <section className={styles.card} aria-labelledby="bd-notes">
                  <h3 id="bd-notes">Production notes for this scene</h3>
                  <Field label="Notes">
                    <Textarea
                      rows={3}
                      maxLength={2000}
                      disabled={!editable}
                      value={
                        notesDraft?.id === scene.blockId
                          ? notesDraft.text
                          : (scene.notes ?? "")
                      }
                      onChange={(e) =>
                        setNotesDraft({
                          id: scene.blockId,
                          text: e.target.value,
                        })
                      }
                      onBlur={() => {
                        if (
                          notesDraft?.id === scene.blockId &&
                          notesDraft.text !== (scene.notes ?? "")
                        )
                          void run(() =>
                            api.setScene(scene.blockId, {
                              notes: notesDraft.text.trim() || null,
                            }),
                          ).then(() => setNotesDraft(null));
                        else setNotesDraft(null);
                      }}
                    />
                  </Field>
                </section>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function OrphanRow({
  orphan,
  scenes,
  editable,
  busy,
  onResolve,
}: {
  orphan: { sceneBlockId: string; sceneHeading: string; itemCount: number };
  scenes: BreakdownView["scenes"];
  editable: boolean;
  busy: boolean;
  onResolve: (input: {
    action: "move" | "discard";
    sceneBlockId: string;
    toSceneBlockId?: string;
  }) => void;
}) {
  const [to, setTo] = useState("");
  return (
    <li>
      <span>
        Scene removed: <strong>{orphan.sceneHeading}</strong> (
        {orphan.itemCount} item{orphan.itemCount === 1 ? "" : "s"})
      </span>
      {editable && (
        <>
          <Select
            aria-label={`Move items from ${orphan.sceneHeading} to`}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          >
            <option value="">Move to…</option>
            {scenes.map((s) => (
              <option key={s.blockId} value={s.blockId}>
                {s.number ?? s.index}. {s.heading}
              </option>
            ))}
          </Select>
          <Button
            disabled={busy || !to}
            onClick={() =>
              onResolve({
                action: "move",
                sceneBlockId: orphan.sceneBlockId,
                toSceneBlockId: to,
              })
            }
          >
            Move
          </Button>
          <Button
            disabled={busy}
            onClick={() =>
              onResolve({
                action: "discard",
                sceneBlockId: orphan.sceneBlockId,
              })
            }
          >
            Remove items
          </Button>
        </>
      )}
    </li>
  );
}
