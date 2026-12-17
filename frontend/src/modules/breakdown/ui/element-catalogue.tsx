"use client";

import { useMemo, useState } from "react";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import {
  CATEGORIES,
  DEPARTMENTS,
  ELEMENT_STATUSES,
  ELEMENT_STATUS_LABELS,
  categoryInfo,
  isCategory,
} from "@/modules/breakdown/categories";
import type { BreakdownView, ElementView } from "@/modules/breakdown/service";
import type { breakdownApi } from "./breakdown-api";
import styles from "./breakdown.module.css";

type Props = {
  view: BreakdownView;
  api: ReturnType<typeof breakdownApi>;
  editable: boolean;
  busy: boolean;
  run: (fn: () => Promise<unknown>, done?: string) => Promise<void>;
  focusElementId?: string | null;
  onFocusElement?: (id: string | null) => void;
  onSelectScene?: (id: string) => void;
};

const ALL = "";

/** Every element in the project, with filters, department ownership, editing, merging and bulk changes. */
export function ElementCatalogue({
  view,
  api,
  editable,
  busy,
  run,
  focusElementId,
  onFocusElement,
  onSelectScene,
}: Props) {
  const [q, setQ] = useState("");
  const [sceneId, setSceneId] = useState(ALL);
  const [department, setDepartment] = useState(ALL);
  const [category, setCategory] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const [byDepartment, setByDepartment] = useState(false);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    name: "",
    category: "props",
    department: "Props",
    status: "needed",
    notes: "",
  });
  const [bulkDept, setBulkDept] = useState("");
  const [bulkStatus, setBulkStatus] = useState("");
  const [mergeInto, setMergeInto] = useState("");

  const sceneLabel = useMemo(
    () =>
      new Map(view.scenes.map((s) => [s.blockId, String(s.number ?? s.index)])),
    [view.scenes],
  );
  const scenesOf = useMemo(() => {
    const m = new Map<string, { blockId: string; quantity: number }[]>();
    for (const i of view.items)
      m.set(i.elementId, [
        ...(m.get(i.elementId) ?? []),
        { blockId: i.sceneBlockId, quantity: i.quantity },
      ]);
    return m;
  }, [view.items]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return view.elements.filter((e) => {
      if (needle && !e.name.toLowerCase().includes(needle)) return false;
      if (department && e.department !== department) return false;
      if (category && e.category !== category) return false;
      if (status && e.status !== status) return false;
      if (
        sceneId &&
        !(scenesOf.get(e.id) ?? []).some((s) => s.blockId === sceneId)
      )
        return false;
      return true;
    });
  }, [view.elements, q, department, category, status, sceneId, scenesOf]);

  const departments = useMemo(() => {
    const m = new Map<string, ElementView[]>();
    for (const e of rows)
      m.set(e.department, [...(m.get(e.department) ?? []), e]);
    return DEPARTMENTS.filter((d) => m.has(d)).map((d) => ({
      name: d,
      elements: m.get(d) ?? [],
    }));
  }, [rows]);

  const visibleChecked = rows.filter((e) => checked.has(e.id));
  const mergePair =
    visibleChecked.length === 2 &&
    visibleChecked[0].category === visibleChecked[1].category
      ? visibleChecked
      : null;
  const editing = view.elements.find((e) => e.id === editId) ?? null;

  const open = (e: ElementView) => {
    setEditId(e.id);
    setDraft({
      name: e.name,
      category: e.category,
      department: e.department,
      status: e.status,
      notes: e.notes ?? "",
    });
  };
  const toggle = (id: string, on: boolean) =>
    setChecked((p) => {
      const n = new Set(p);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  const clearFilters = () => {
    setQ("");
    setSceneId(ALL);
    setDepartment(ALL);
    setCategory(ALL);
    setStatus(ALL);
  };
  const filtered = q || sceneId || department || category || status;

  const table = (list: ElementView[]) => (
    <div className={styles.tableScroll}>
      <table className={styles.table}>
        <thead>
          <tr>
            {editable && <th scope="col" aria-label="Select" />}
            <th scope="col">Element</th>
            <th scope="col">Category</th>
            <th scope="col">Department</th>
            <th scope="col">Status</th>
            <th scope="col">Scenes</th>
            <th scope="col" aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {list.map((e) => {
            const info = isCategory(e.category)
              ? categoryInfo(e.category)
              : null;
            const sc = scenesOf.get(e.id) ?? [];
            const total = sc.reduce((n, s) => n + s.quantity, 0);
            return (
              <tr key={e.id} data-testid="element-row">
                {editable && (
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Select ${e.name}`}
                      checked={checked.has(e.id)}
                      onChange={(ev) => toggle(e.id, ev.target.checked)}
                    />
                  </td>
                )}
                <th scope="row">
                  <button
                    type="button"
                    className={styles.link}
                    onClick={() => onFocusElement?.(e.id)}
                  >
                    {e.name}
                  </button>
                </th>
                <td>
                  <span
                    className={styles.swatch}
                    style={{ background: info?.color }}
                    aria-hidden="true"
                  />{" "}
                  {info?.label ?? e.category}
                </td>
                <td>{e.department}</td>
                <td>
                  {editable ? (
                    <Select
                      aria-label={`Status of ${e.name}`}
                      value={e.status}
                      disabled={busy}
                      onChange={(ev) =>
                        run(() =>
                          api.updateElement(e.id, { status: ev.target.value }),
                        )
                      }
                    >
                      {ELEMENT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {ELEMENT_STATUS_LABELS[s]}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    ELEMENT_STATUS_LABELS[
                      e.status as keyof typeof ELEMENT_STATUS_LABELS
                    ]
                  )}
                </td>
                <td>
                  {sc.length === 0 ? (
                    <span className={styles.muted}>Not in a scene</span>
                  ) : (
                    <>
                      <span className={styles.sceneLinks}>
                        {sc.map((s) => (
                          <button
                            key={s.blockId}
                            type="button"
                            className={styles.link}
                            disabled={!sceneLabel.has(s.blockId)}
                            onClick={() => onSelectScene?.(s.blockId)}
                            title={
                              view.scenes.find(
                                (scene) => scene.blockId === s.blockId,
                              )?.heading
                            }
                          >
                            Scene {sceneLabel.get(s.blockId) ?? "?"}
                          </button>
                        ))}
                      </span>
                      {total > sc.length && (
                        <span className={styles.muted}> · {total} in all</span>
                      )}
                    </>
                  )}
                </td>
                <td>
                  {editable && (
                    <Button
                      onClick={() => open(e)}
                      disabled={busy}
                      aria-label={`Edit ${e.name}`}
                    >
                      Edit
                    </Button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div
      className={`${styles.panel} ${styles.catalogue}`}
      data-testid="catalogue"
    >
      {focusElementId &&
        (() => {
          const element = view.elements.find((e) => e.id === focusElementId);
          if (!element) return null;
          const appearances = scenesOf.get(element.id) ?? [];
          return (
            <section
              className={styles.catalogueContext}
              aria-label="Element usage"
            >
              <div>
                <strong>{element.name}</strong>
                <button
                  type="button"
                  className={styles.link}
                  onClick={() => onFocusElement?.(null)}
                >
                  Close details
                </button>
              </div>
              {element.notes && <p>{element.notes}</p>}
              <span>
                {appearances.length} scene{appearances.length === 1 ? "" : "s"}{" "}
                in this screenplay
              </span>
              <div className={styles.sceneLinks}>
                {appearances.map((appearance) => (
                  <button
                    type="button"
                    key={appearance.blockId}
                    className={styles.link}
                    disabled={!sceneLabel.has(appearance.blockId)}
                    onClick={() => onSelectScene?.(appearance.blockId)}
                  >
                    Scene {sceneLabel.get(appearance.blockId) ?? "?"} ·{" "}
                    {view.scenes.find((s) => s.blockId === appearance.blockId)
                      ?.heading ?? "Removed from screenplay"}
                  </button>
                ))}
              </div>
            </section>
          );
        })()}
      <div className={styles.row}>
        <Field label="Search">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Element name"
          />
        </Field>
        <Field label="Scene">
          <Select value={sceneId} onChange={(e) => setSceneId(e.target.value)}>
            <option value={ALL}>All scenes</option>
            {view.scenes.map((s) => (
              <option key={s.blockId} value={s.blockId}>
                {s.number ?? s.index}. {s.heading}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Department">
          <Select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
          >
            <option value={ALL}>All departments</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Category">
          <Select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value={ALL}>All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status">
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value={ALL}>Any status</option>
            {ELEMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {ELEMENT_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
        </Field>
        <label className={styles.inline}>
          <input
            type="checkbox"
            checked={byDepartment}
            onChange={(e) => setByDepartment(e.target.checked)}
          />{" "}
          Group by department
        </label>
      </div>
      <p className={styles.muted} role="status" data-testid="catalogue-count">
        Showing {rows.length} of {view.elements.length} element
        {view.elements.length === 1 ? "" : "s"}.{" "}
        {filtered && (
          <button type="button" className={styles.link} onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </p>

      {editable && visibleChecked.length > 0 && (
        <section
          className={styles.card}
          aria-label="Change selected elements"
          data-testid="bulk-bar"
        >
          <h3>{visibleChecked.length} selected</h3>
          <div className={styles.row}>
            <Field label="Department">
              <Select
                value={bulkDept}
                onChange={(e) => setBulkDept(e.target.value)}
              >
                <option value="">Keep</option>
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select
                value={bulkStatus}
                onChange={(e) => setBulkStatus(e.target.value)}
              >
                <option value="">Keep</option>
                {ELEMENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {ELEMENT_STATUS_LABELS[s]}
                  </option>
                ))}
              </Select>
            </Field>
            <Button
              variant="primary"
              disabled={busy || (!bulkDept && !bulkStatus)}
              onClick={() =>
                run(async () => {
                  await api.bulkElements(
                    visibleChecked.map((e) => e.id),
                    {
                      ...(bulkDept ? { department: bulkDept } : {}),
                      ...(bulkStatus ? { status: bulkStatus } : {}),
                    },
                  );
                  setBulkDept("");
                  setBulkStatus("");
                }, "Elements updated.")
              }
            >
              Apply
            </Button>
            {mergePair && (
              <>
                <Field label="Merge the two into">
                  <Select
                    value={mergeInto}
                    onChange={(e) => setMergeInto(e.target.value)}
                  >
                    <option value="">Choose the one to keep…</option>
                    {mergePair.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Button
                  disabled={busy || !mergePair.some((e) => e.id === mergeInto)}
                  onClick={() => {
                    const keep = mergePair.find((e) => e.id === mergeInto);
                    const drop = mergePair.find((e) => e.id !== mergeInto);
                    if (!keep || !drop) return;
                    void run(async () => {
                      await api.mergeElements(drop.id, keep.id);
                      setChecked(new Set());
                      setMergeInto("");
                    }, `Merged “${drop.name}” into “${keep.name}”.`);
                  }}
                >
                  Merge
                </Button>
              </>
            )}
            <Button onClick={() => setChecked(new Set())}>
              Clear selection
            </Button>
          </div>
          {visibleChecked.length === 2 && !mergePair && (
            <p className={styles.muted}>
              Only elements in the same category can be merged.
            </p>
          )}
        </section>
      )}

      {editable && editing && (
        <section
          className={styles.card}
          aria-label={`Edit ${editing.name}`}
          data-testid="element-editor"
        >
          <h3>Edit element</h3>
          <div className={styles.row}>
            <Field label="Name">
              <Input
                value={draft.name}
                maxLength={120}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </Field>
            <Field label="Category">
              <Select
                value={draft.category}
                onChange={(e) =>
                  setDraft({ ...draft, category: e.target.value })
                }
              >
                {CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Department">
              <Select
                value={draft.department}
                onChange={(e) =>
                  setDraft({ ...draft, department: e.target.value })
                }
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select
                value={draft.status}
                onChange={(e) => setDraft({ ...draft, status: e.target.value })}
              >
                {ELEMENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {ELEMENT_STATUS_LABELS[s]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Notes">
            <Textarea
              rows={3}
              maxLength={2000}
              value={draft.notes}
              onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
            />
          </Field>
          <div className={styles.row}>
            <Button
              variant="primary"
              disabled={busy || !draft.name.trim()}
              onClick={() =>
                run(async () => {
                  await api.updateElement(editing.id, {
                    name: draft.name,
                    category: draft.category,
                    department: draft.department,
                    status: draft.status,
                    notes: draft.notes.trim() || null,
                  });
                  setEditId(null);
                }, "Element saved.")
              }
            >
              Save
            </Button>
            <Button onClick={() => setEditId(null)}>Cancel</Button>
            <Button
              disabled={busy}
              onClick={() => {
                const n = (scenesOf.get(editing.id) ?? []).length;
                if (
                  !window.confirm(
                    `Delete “${editing.name}”${n ? ` and remove it from ${n} scene${n === 1 ? "" : "s"}` : ""}?`,
                  )
                )
                  return;
                void run(async () => {
                  await api.deleteElement(editing.id);
                  setEditId(null);
                  setChecked((p) => {
                    const c = new Set(p);
                    c.delete(editing.id);
                    return c;
                  });
                }, "Element deleted.");
              }}
            >
              Delete
            </Button>
          </div>
        </section>
      )}

      {view.elements.length === 0 ? (
        <p className={styles.muted}>
          No elements yet. Break down a scene and its elements will be collected
          here.
        </p>
      ) : rows.length === 0 ? (
        <p className={styles.muted}>No elements match these filters.</p>
      ) : byDepartment ? (
        departments.map((d) => {
          const done = d.elements.filter(
            (e) => e.status === "confirmed",
          ).length;
          return (
            <section
              key={d.name}
              className={styles.card}
              data-testid={`dept-${d.name}`}
            >
              <h3>
                {d.name} · {done} of {d.elements.length} confirmed
              </h3>
              <progress
                className={styles.progress}
                max={d.elements.length}
                value={done}
                aria-label={`${d.name} confirmed`}
              />
              {table(d.elements)}
            </section>
          );
        })
      ) : (
        <section className={styles.card}>{table(rows)}</section>
      )}
    </div>
  );
}
