"use client";
import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  FileText,
  Layers,
  LoaderCircle,
  MoreHorizontal,
  PanelLeftOpen,
  Plus,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { Dialog } from "@/components/dialogs/dialog";
import {
  CATEGORIES,
  SCENE_STATUSES,
  SCENE_STATUS_LABELS,
  elementKey,
  type CategoryKey,
  type SceneStatus,
} from "@/modules/breakdown/categories";
import type { BreakdownView, ElementView } from "@/modules/breakdown/service";
import type { Suggestion } from "@/modules/breakdown/suggest";
import { ElementCatalogue } from "./element-catalogue";
import { ApiError, breakdownApi } from "./breakdown-api";
import { BreakdownChanges } from "./breakdown-changes";
import { SceneNavigator } from "./scene-navigator";
import {
  SceneElementComposer,
  EMPTY_ELEMENT,
  type ElementDraft,
} from "./scene-element-composer";
import { SceneElementRow } from "./scene-element-row";
import { ScriptSuggestions, suggestionKey } from "./script-suggestions";
import { SceneNotes } from "./scene-notes";
import styles from "./breakdown-workspace.module.css";

type Props = {
  projectId: string;
  projectTitle?: string;
  embedded?: boolean;
  scriptId: string;
  initial: BreakdownView;
  initialSuggestions: Suggestion[];
  canEdit: boolean;
  archived: boolean;
};
export function BreakdownWorkspace({
  projectId,
  projectTitle,
  embedded = false,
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
  const [view, setView] = useState(initial),
    [suggestions, setSuggestions] = useState(initialSuggestions);
  const [selectedId, setSelectedId] = useState<string | null>(
    initial.scenes[0]?.blockId ?? null,
  );
  const [tab, setTab] = useState<"scenes" | "catalogue">("scenes"),
    [catalogueFocus, setCatalogueFocus] = useState<string | null>(null);
  const [search, setSearch] = useState(""),
    [sceneFilter, setSceneFilter] = useState("");
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set()),
    [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false),
    lock = useRef(false);
  const [stale, setStale] = useState(false),
    [error, setError] = useState<string | null>(null),
    [notice, setNotice] = useState<string | null>(null);
  const [category, setCategory] = useState<CategoryKey | "">("");
  const [composing, setComposing] = useState<string | null>(null),
    [drafts, setDrafts] = useState<Record<string, ElementDraft>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const editable = canEdit && !archived,
    blocked = busy || stale;
  const scene =
    view.scenes.find((s) => s.blockId === selectedId) ?? view.scenes[0] ?? null;
  const elementById = useMemo(
    () => new Map(view.elements.map((e) => [e.id, e])),
    [view.elements],
  );
  const itemsByScene = useMemo(() => {
    const map = new Map<string, BreakdownView["items"]>();
    for (const item of view.items)
      map.set(item.sceneBlockId, [...(map.get(item.sceneBlockId) ?? []), item]);
    return map;
  }, [view.items]);
  const sceneItems = scene ? (itemsByScene.get(scene.blockId) ?? []) : [];
  const sceneSuggestions = scene
    ? suggestions.filter(
        (s) =>
          s.sceneBlockId === scene.blockId && !dismissed.has(suggestionKey(s)),
      )
    : [];
  const safeAll = suggestions.filter(
    (s) =>
      (s.category === "cast" || s.category === "location") &&
      !dismissed.has(suggestionKey(s)),
  );
  const grouped = CATEGORIES.map((cat) => ({
    cat,
    items: sceneItems.filter(
      (item) => elementById.get(item.elementId)?.category === cat.key,
    ),
  })).filter((group) => group.items.length);
  const reviewed = view.scenes.filter((s) => s.status === "done").length;
  const refresh = useCallback(async () => {
    const [next, nextSuggestions] = await Promise.all([
      api.get(),
      api.suggestions(),
    ]);
    setView(next);
    setSuggestions(nextSuggestions);
    setStale(false);
    const available = new Set(nextSuggestions.map(suggestionKey));
    setPicked(
      (previous) => new Set([...previous].filter((key) => available.has(key))),
    );
  }, [api]);
  async function reload() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await refresh();
      setError(null);
      setNotice("Workspace refreshed.");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not refresh the workspace.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function run(
    fn: () => Promise<unknown>,
    done?: string,
  ): Promise<boolean> {
    if (lock.current || !editable || stale) return false;
    lock.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    let saved = false;
    try {
      await fn();
      saved = true;
      await refresh();
      if (done) setNotice(done);
      return true;
    } catch (e) {
      try {
        await refresh();
        if (saved) {
          setNotice(done ?? "Changes saved.");
          return true;
        }
      } catch {
        setStale(true);
      }
      setError(
        saved
          ? "Changes were saved, but the workspace could not refresh. Reload before continuing."
          : e instanceof Error
            ? e.message
            : "Something went wrong. Your draft is still here.",
      );
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function selectScene(id: string) {
    setSelectedId(id);
    setCategory("");
    setTab("scenes");
    setNavigatorOpen(false);
  }
  function openCatalogue(id: string) {
    setCatalogueFocus(id);
    setTab("catalogue");
  }
  async function addElement() {
    if (!scene) return;
    const id = scene.blockId,
      draft = drafts[id] ?? EMPTY_ELEMENT,
      name = draft.name.trim();
    if (!name) return;
    const ok = await run(
      async () => {
        let element: ElementView | undefined = view.elements.find(
          (e) =>
            e.category === draft.category &&
            elementKey(e.name) === elementKey(name),
        );
        if (!element) {
          try {
            element = await api.createElement({
              category: draft.category,
              name,
              ...(draft.description.trim()
                ? { notes: draft.description.trim() }
                : {}),
            });
          } catch (e) {
            if (!(e instanceof ApiError) || e.code !== "conflict") throw e;
            element = (await api.get()).elements.find(
              (el) =>
                el.category === draft.category &&
                elementKey(el.name) === elementKey(name),
            );
            if (!element) throw e;
          }
        }
        await api.addItem({
          sceneBlockId: id,
          elementId: element.id,
          ...(draft.notes.trim() ? { notes: draft.notes.trim() } : {}),
        });
      },
      `Added ${name} to scene ${scene.number ?? scene.index}.`,
    );
    if (ok) {
      setDrafts((all) => ({
        ...all,
        [id]: { ...EMPTY_ELEMENT, category: draft.category },
      }));
      setComposing(null);
      setCategory("");
    }
  }
  async function accept(items: Suggestion[]) {
    if (!items.length) return;
    let added = 0;
    const ok = await run(async () => {
      for (let index = 0; index < items.length; index += 500) {
        const result = await api.accept(
          items
            .slice(index, index + 500)
            .map(({ sceneBlockId, category, name }) => ({
              sceneBlockId,
              category,
              name,
            })),
        );
        added += result.added;
      }
    });
    if (ok) setNotice(`Added ${added} item${added === 1 ? "" : "s"}.`);
  }
  function dismiss(items: Suggestion[]) {
    const keys = new Set(items.map(suggestionKey));
    setDismissed((previous) => new Set([...previous, ...keys]));
    setPicked(
      (previous) => new Set([...previous].filter((key) => !keys.has(key))),
    );
  }
  async function saveNote(id: string) {
    const text = noteDrafts[id];
    if (
      text === undefined ||
      text.trim() === (view.scenes.find((s) => s.blockId === id)?.notes ?? "")
    )
      return;
    if (
      await run(
        () => api.setScene(id, { notes: text.trim() || null }),
        "Production notes saved.",
      )
    ) {
      setNoteDrafts((all) => {
        if (all[id] !== text) return all;
        const next = { ...all };
        delete next[id];
        return next;
      });
    }
  }
  const navigator = (
    <SceneNavigator
      scenes={view.scenes}
      selectedId={scene?.blockId ?? null}
      search={search}
      status={sceneFilter}
      onSearch={setSearch}
      onStatus={setSceneFilter}
      onSelect={selectScene}
    />
  );
  const noteValue = scene
    ? (noteDrafts[scene.blockId] ?? scene.notes ?? "")
    : "";
  const hasDirtyNotes = Object.entries(noteDrafts).some(
    ([id, text]) =>
      text.trim() !== (view.scenes.find((s) => s.blockId === id)?.notes ?? ""),
  );
  const dirtyNote = !!scene && noteValue.trim() !== (scene.notes ?? "");
  return (
    <div
      className={styles.root}
      data-testid="breakdown-workspace"
      data-embedded={embedded}
    >
      <header className={styles.topbar}>
        <div className={styles.workspaceTitle}>
          <h1>Breakdown</h1>
          <span
            title={[projectTitle, view.scriptTitle].filter(Boolean).join(" / ")}
          >
            {projectTitle && projectTitle !== view.scriptTitle && (
              <>
                {projectTitle} <small>/</small>{" "}
              </>
            )}
            {view.scriptTitle}
          </span>
        </div>
        <div className={styles.topActions}>
          <span className={styles.reviewProgress}>
            {reviewed}/{view.scenes.length} scenes reviewed
            <progress
              max={view.scenes.length || 1}
              value={reviewed}
              aria-label="Scenes reviewed"
            />
          </span>
          <Menu
            label="Breakdown actions"
            trigger={<MoreHorizontal size={17} />}
            entries={[
              {
                kind: "item",
                label: "Refresh workspace",
                icon: <RefreshCw size={14} />,
                disabled: busy,
                onSelect: () => void reload(),
              },
              ...(editable && safeAll.length
                ? [
                    {
                      kind: "item" as const,
                      label: `Add cast & locations across script (${safeAll.length})`,
                      disabled: blocked,
                      onSelect: () => void accept(safeAll),
                    },
                  ]
                : []),
              ...(editable && dismissed.size
                ? [
                    {
                      kind: "item" as const,
                      label: `Review dismissed suggestions (${dismissed.size})`,
                      onSelect: () => setDismissed(new Set()),
                    },
                  ]
                : []),
            ]}
          />
        </div>
      </header>
      {(archived || !canEdit) && (
        <p className={styles.readOnly}>
          {archived
            ? "Archived project. This breakdown is read-only."
            : "You can read this breakdown but cannot change it."}
        </p>
      )}
      <BreakdownChanges
        view={view}
        editable={editable}
        busy={blocked}
        onResolve={(input) =>
          void run(
            () => api.resolve(input),
            input.action === "confirm"
              ? "Heading confirmed. Existing items kept."
              : input.action === "move"
                ? "Items moved."
                : "Items removed.",
          )
        }
      />
      {error && (
        <div className={styles.error} role="alert">
          <span>{error}</span>
          <Button onClick={() => void reload()} disabled={busy}>
            Reload workspace
          </Button>
          <button
            type="button"
            className={styles.textButton}
            onClick={() => setError(null)}
          >
            Dismiss
          </button>
        </div>
      )}
      <div
        className={styles.tabs}
        role="tablist"
        aria-label="Breakdown views"
        onKeyDown={(e) => {
          if (
            !(e.target instanceof HTMLButtonElement) ||
            !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)
          )
            return;
          e.preventDefault();
          const next =
            e.key === "Home"
              ? "scenes"
              : e.key === "End"
                ? "catalogue"
                : tab === "scenes"
                  ? "catalogue"
                  : "scenes";
          setTab(next);
          document.getElementById(`bd-tab-${next}`)?.focus();
        }}
      >
        <button
          type="button"
          role="tab"
          id="bd-tab-scenes"
          aria-controls="bd-scenes"
          aria-selected={tab === "scenes"}
          tabIndex={tab === "scenes" ? 0 : -1}
          onClick={() => setTab("scenes")}
        >
          <FileText size={14} />
          Scenes <span>{view.scenes.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          id="bd-tab-catalogue"
          aria-controls="bd-catalogue"
          aria-selected={tab === "catalogue"}
          tabIndex={tab === "catalogue" ? 0 : -1}
          onClick={() => {
            setCatalogueFocus(null);
            setTab("catalogue");
          }}
        >
          <Layers size={14} />
          Element catalogue <span>{view.elements.length}</span>
        </button>
        <Link href={`/projects/${projectId}/breakdown/${scriptId}/reports`}>
          Reports &amp; exports <ArrowUpRight size={12} />
        </Link>
      </div>
      <div
        id="bd-catalogue"
        role="tabpanel"
        aria-labelledby="bd-tab-catalogue"
        hidden={tab !== "catalogue"}
        className={styles.catalogueWrap}
      >
        <button
          type="button"
          className={styles.backToScene}
          onClick={() => setTab("scenes")}
        >
          <ArrowLeft size={13} />
          Back to {scene ? `scene ${scene.number ?? scene.index}` : "scenes"}
        </button>
        <ElementCatalogue
          view={view}
          api={api}
          editable={editable}
          busy={blocked}
          run={async (fn, done) => {
            await run(fn, done);
          }}
          focusElementId={catalogueFocus}
          onFocusElement={setCatalogueFocus}
          onSelectScene={selectScene}
        />
      </div>
      <div
        id="bd-scenes"
        role="tabpanel"
        aria-labelledby="bd-tab-scenes"
        hidden={tab !== "scenes"}
        className={styles.sceneView}
      >
        {!scene ? (
          <div className={styles.noScenes}>
            <FileText size={28} strokeWidth={1.3} />
            <h2>Your breakdown starts with a scene.</h2>
            <p>
              Add screenplay headings such as “INT. KITCHEN - DAY” to begin.
            </p>
            <Link href={`/projects/${projectId}/screenplay/${scriptId}`}>
              Open screenplay <ArrowUpRight size={13} />
            </Link>
          </div>
        ) : (
          <div className={styles.workspace}>
            <aside className={styles.navigator}>{navigator}</aside>
            <div className={styles.sceneWorkspace} data-testid="scene-panel">
              <header className={styles.sceneHeader}>
                <div className={styles.sceneHeading}>
                  <button
                    type="button"
                    className={styles.chooseScene}
                    aria-label="Choose scene"
                    onClick={() => setNavigatorOpen(true)}
                  >
                    <PanelLeftOpen size={16} />
                  </button>
                  <div>
                    <p className={styles.eyebrow}>
                      Scene {scene.number ?? scene.index}{" "}
                      <span>of {view.scenes.length}</span>
                    </p>
                    <h2 title={scene.heading}>{scene.heading}</h2>
                  </div>
                </div>
                <div className={styles.sceneMeta}>
                  <label>
                    <span className={styles.srOnly}>Scene status</span>
                    <select
                      aria-label="Scene status"
                      value={scene.status}
                      disabled={!editable || blocked}
                      onChange={(e) =>
                        void run(
                          () =>
                            api.setScene(scene.blockId, {
                              status: e.target.value,
                            }),
                          "Scene status updated.",
                        )
                      }
                    >
                      {SCENE_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {SCENE_STATUS_LABELS[status]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <span>Page {scene.page}</span>
                  <span>{sceneItems.length} elements</span>
                  <span className={styles.grow} />
                  {editable && (
                    <Button
                      variant="primary"
                      disabled={blocked}
                      onClick={() => setComposing(scene.blockId)}
                    >
                      <Plus size={14} />
                      Add element
                    </Button>
                  )}
                </div>
              </header>
              <div className={styles.sceneLayout}>
                <div className={styles.sceneMain}>
                  {editable && composing === scene.blockId && (
                    <SceneElementComposer
                      key={scene.blockId}
                      draft={drafts[scene.blockId] ?? EMPTY_ELEMENT}
                      elements={view.elements}
                      addedIds={new Set(sceneItems.map((i) => i.elementId))}
                      busy={blocked}
                      onChange={(draft) =>
                        setDrafts((all) => ({ ...all, [scene.blockId]: draft }))
                      }
                      onSubmit={() => void addElement()}
                      onClose={() => setComposing(null)}
                    />
                  )}
                  <section
                    className={styles.elements}
                    aria-labelledby="bd-elements"
                  >
                    <div className={styles.sectionHeading}>
                      <h3 id="bd-elements">
                        Scene elements <span>{sceneItems.length}</span>
                      </h3>
                      <small>Added to this scene</small>
                    </div>
                    {!!grouped.length && (
                      <div
                        className={styles.categoryFilters}
                        role="group"
                        aria-label="Filter scene elements"
                      >
                        <button
                          type="button"
                          aria-pressed={!category}
                          onClick={() => setCategory("")}
                        >
                          All elements
                        </button>
                        {grouped.map(({ cat, items }) => (
                          <button
                            type="button"
                            key={cat.key}
                            aria-pressed={category === cat.key}
                            onClick={() => setCategory(cat.key)}
                          >
                            <span
                              className={styles.categoryDot}
                              style={{ background: cat.color }}
                            />
                            {cat.label}
                            <small>{items.length}</small>
                          </button>
                        ))}
                      </div>
                    )}
                    {!sceneItems.length ? (
                      <div className={styles.emptyElements}>
                        <Layers size={22} strokeWidth={1.4} />
                        <h4>No elements added to this scene yet.</h4>
                        <p>
                          Start with cast, props or locations, or review the
                          script suggestions below.
                        </p>
                        {editable && (
                          <button
                            type="button"
                            className={styles.textButton}
                            disabled={blocked}
                            onClick={() => setComposing(scene.blockId)}
                          >
                            <Plus size={13} />
                            Add your first element
                          </button>
                        )}
                      </div>
                    ) : (
                      grouped
                        .filter(({ cat }) => !category || category === cat.key)
                        .map(({ cat, items }) => (
                          <section
                            key={cat.key}
                            className={styles.elementGroup}
                            data-testid={`group-${cat.key}`}
                          >
                            <h4>
                              <span
                                className={styles.categoryDot}
                                style={{ background: cat.color }}
                              />
                              {cat.label}
                              <small>{items.length}</small>
                            </h4>
                            <ul>
                              {items.map((item) => {
                                const element = elementById.get(item.elementId);
                                return (
                                  element && (
                                    <SceneElementRow
                                      key={item.id}
                                      element={element}
                                      item={item}
                                      editable={editable}
                                      busy={blocked}
                                      onCatalogue={() =>
                                        openCatalogue(element.id)
                                      }
                                      onRemove={() =>
                                        void run(
                                          () => api.removeItem(item.id),
                                          `${element.name} removed from this scene.`,
                                        )
                                      }
                                      onSave={(patch) =>
                                        run(
                                          () => api.updateItem(item.id, patch),
                                          "Scene element updated.",
                                        )
                                      }
                                    />
                                  )
                                );
                              })}
                            </ul>
                          </section>
                        ))
                    )}
                    {sceneItems.length > 0 &&
                      category &&
                      !grouped.some((group) => group.cat.key === category) && (
                        <p className={styles.hint}>
                          No elements in this category.
                          <button
                            type="button"
                            className={styles.textButton}
                            onClick={() => setCategory("")}
                          >
                            Show all elements
                          </button>
                        </p>
                      )}
                  </section>
                  {editable && (
                    <ScriptSuggestions
                      suggestions={sceneSuggestions}
                      picked={picked}
                      busy={blocked}
                      onPick={(key, value) =>
                        setPicked((old) => {
                          const next = new Set(old);
                          if (value) next.add(key);
                          else next.delete(key);
                          return next;
                        })
                      }
                      onAccept={(items) => void accept(items)}
                      onDismiss={dismiss}
                    />
                  )}
                </div>
                <aside
                  className={styles.sceneInspector}
                  aria-label="Scene inspector"
                >
                  <section className={styles.sceneFacts}>
                    <h3>Scene details</h3>
                    <dl>
                      <div>
                        <dt>Setting</dt>
                        <dd>{scene.setting ?? "Not specified"}</dd>
                      </div>
                      <div>
                        <dt>Location</dt>
                        <dd>{scene.location || "Not specified"}</dd>
                      </div>
                      <div>
                        <dt>Time</dt>
                        <dd>{scene.time ?? "Not specified"}</dd>
                      </div>
                      <div>
                        <dt>Breakdown</dt>
                        <dd>
                          {SCENE_STATUS_LABELS[scene.status as SceneStatus]}
                        </dd>
                      </div>
                    </dl>
                  </section>
                  <SceneNotes
                    value={noteValue}
                    dirty={dirtyNote}
                    editable={editable && !stale}
                    busy={blocked}
                    onChange={(text) =>
                      setNoteDrafts((all) => ({
                        ...all,
                        [scene.blockId]: text,
                      }))
                    }
                    onSave={() => void saveNote(scene.blockId)}
                  />
                </aside>
              </div>
            </div>
          </div>
        )}
      </div>
      <footer className={styles.statusbar} aria-live="polite">
        {busy ? (
          <>
            <LoaderCircle size={12} className={styles.spinner} />
            Updating workspace…
          </>
        ) : stale ? (
          <>Refresh needed</>
        ) : hasDirtyNotes ? (
          <>Unsaved production notes</>
        ) : error ? (
          <>Some changes could not be saved</>
        ) : notice ? (
          <>
            <Check size={12} />
            {notice}
          </>
        ) : (
          <>
            <Check size={12} />
            {editable ? "All changes saved" : "Read-only breakdown"}
          </>
        )}
        <span>{view.elements.length} catalogue elements</span>
      </footer>
      <Dialog
        open={navigatorOpen}
        title="Choose a scene"
        onClose={() => setNavigatorOpen(false)}
      >
        <div className={styles.navigatorDialog}>{navigator}</div>
      </Dialog>
    </div>
  );
}
