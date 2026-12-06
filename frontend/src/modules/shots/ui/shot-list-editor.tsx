"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { FrameThumb } from "@/modules/storyboards/ui/storyboard-editor";
import { SketchPanel } from "@/modules/sketch/ui/sketch-panel";
import type { Availability } from "@/modules/sketch/provider";
import type { SceneLink } from "@/modules/storyboards/service";
import { CAMERA_ANGLES, CAMERA_MOVES, MAX_SHOOTING_DAY, PRIORITIES, SHOT_SIZES, SHOT_STATUSES, angleLabel, clock, moveLabel, parseDuration, priorityLabel, sizeLabel, sizeShort, statusLabel } from "@/modules/shots/model";
import type { LinkTargets, ShotListView, ShotView } from "@/modules/shots/service";
import { DEFAULT_VIEW, arrange, isFiltered, sceneKey, totalSeconds, type GroupKey, type SortKey, type ViewOptions } from "@/modules/shots/view";
import { ShotApiError, shotApi, type ShotPatch } from "./shot-api";
import styles from "./shots.module.css";

type Props = {
  projectId: string;
  initial: ShotListView;
  targets: LinkTargets;
  canEdit: boolean;
  /** Making a frame also needs the storyboard edit permission. */
  canMakeFrames: boolean;
  archived: boolean;
  sketch: Availability;
};

const parseScene = (v: string): SceneLink => {
  const [scriptId, sceneBlockId] = v.split("|");
  return scriptId && sceneBlockId ? { scriptId, sceneBlockId } : null;
};

type Draft = {
  shotNumber: string;
  description: string;
  shotSize: string;
  cameraAngle: string;
  cameraMovement: string;
  lens: string;
  cameraSetup: string;
  framing: string;
  duration: string;
  equipment: string;
  lightingNotes: string;
  audioNotes: string;
  departmentNotes: string;
  priority: string;
  status: string;
  shootingDay: string;
  scene: string;
  frameId: string;
  floorPlanId: string;
};

const toDraft = (s: ShotView): Draft => ({
  shotNumber: s.number === String(s.position) ? "" : s.number,
  description: s.description ?? "",
  shotSize: s.shotSize ?? "",
  cameraAngle: s.cameraAngle ?? "",
  cameraMovement: s.cameraMovement ?? "",
  lens: s.lens ?? "",
  cameraSetup: s.cameraSetup ?? "",
  framing: s.framing ?? "",
  duration: clock(s.durationSeconds),
  equipment: s.equipment ?? "",
  lightingNotes: s.lightingNotes ?? "",
  audioNotes: s.audioNotes ?? "",
  departmentNotes: s.departmentNotes ?? "",
  priority: s.priority,
  status: s.status,
  shootingDay: s.shootingDay ? String(s.shootingDay) : "",
  scene: sceneKey(s.scene),
  frameId: s.frameId ?? "",
  floorPlanId: s.floorPlanId ?? "",
});

/** What changed between a shot and its draft, or an error message when a value cannot be read. */
function diff(shot: ShotView, d: Draft): { patch: ShotPatch } | { error: string } {
  const base = toDraft(shot);
  const patch: ShotPatch = {};
  const text = (k: "description" | "lens" | "cameraSetup" | "framing" | "equipment" | "lightingNotes" | "audioNotes" | "departmentNotes") => {
    if (d[k] !== base[k]) patch[k] = d[k].trim() || null;
  };
  (["description", "lens", "cameraSetup", "framing", "equipment", "lightingNotes", "audioNotes", "departmentNotes"] as const).forEach(text);
  if (d.shotNumber.trim() !== base.shotNumber) {
    if (d.shotNumber.trim() && !/^[A-Za-z0-9][A-Za-z0-9._-]{0,11}$/.test(d.shotNumber.trim())) return { error: "Use up to 12 letters, numbers, dots or dashes for the shot number, like 12A." };
    patch.shotNumber = d.shotNumber.trim() || null;
  }
  if (d.shotSize !== base.shotSize) patch.shotSize = d.shotSize || null;
  if (d.cameraAngle !== base.cameraAngle) patch.cameraAngle = d.cameraAngle || null;
  if (d.cameraMovement !== base.cameraMovement) patch.cameraMovement = d.cameraMovement || null;
  if (d.priority !== base.priority) patch.priority = d.priority;
  if (d.status !== base.status) patch.status = d.status;
  if (d.duration.trim() !== base.duration) {
    const secs = parseDuration(d.duration);
    if (d.duration.trim() && (secs === null || secs > 3600)) return { error: "Enter the length like 45, 1:05 or 2m 30s (an hour at most)." };
    patch.durationSeconds = d.duration.trim() ? secs : null;
  }
  if (d.shootingDay.trim() !== base.shootingDay) {
    const n = Number(d.shootingDay);
    if (d.shootingDay.trim() && (!Number.isInteger(n) || n < 1 || n > MAX_SHOOTING_DAY)) return { error: `Enter a day number from 1 to ${MAX_SHOOTING_DAY}.` };
    patch.shootingDay = d.shootingDay.trim() ? n : null;
  }
  if (d.scene !== base.scene) patch.scene = parseScene(d.scene);
  if (d.frameId !== base.frameId) patch.frameId = d.frameId || null;
  if (d.floorPlanId !== base.floorPlanId) patch.floorPlanId = d.floorPlanId || null;
  return { patch };
}

export function ShotListEditor({ projectId, initial, targets: initialTargets, canEdit, canMakeFrames, archived, sketch }: Props) {
  const api = useMemo(() => shotApi(projectId, initial.id), [projectId, initial.id]);
  const [list, setList] = useState(initial);
  const [targets, setTargets] = useState(initialTargets);
  const [title, setTitle] = useState(initial.title);
  const [opts, setOpts] = useState<ViewOptions>(DEFAULT_VIEW);
  const [mode, setMode] = useState<"table" | "visual">("table");
  const [openId, setOpenId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState({ status: "", priority: "", day: "" });
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const editable = canEdit && !archived;

  const sceneLabelOf = (l: SceneLink) => (l ? (list.scenes.find((s) => s.scriptId === l.scriptId && s.sceneBlockId === l.sceneBlockId)?.label ?? "") : "");
  const groups = arrange(list.shots, opts, sceneLabelOf);
  const shown = groups.reduce((n, g) => n + g.shots.length, 0);
  const filtered = isFiltered(opts);
  const canReorder = editable && !filtered && opts.sort === "order" && opts.group === "none";
  const open = list.shots.find((s) => s.id === openId) ?? null;
  const done = list.shots.filter((s) => s.status === "shot").length;
  const set = <K extends keyof ViewOptions>(k: K, v: ViewOptions[K]) => setOpts((o) => ({ ...o, [k]: v }));

  async function run<T>(fn: () => Promise<T>): Promise<T | null> {
    setBusy(true);
    setMessage(null);
    try {
      return await fn();
    } catch (e) {
      setMessage(e instanceof ShotApiError ? e.message : "Something went wrong. Please try again.");
      return null;
    } finally {
      setBusy(false);
    }
  }
  const reload = async () => {
    const fresh = await api.get();
    setList(fresh);
    return fresh;
  };
  const reloadTargets = async () => setTargets(await api.targets());

  const add = (afterShotId?: string) =>
    run(async () => {
      const s = await api.addShot({ afterShotId: afterShotId ?? null });
      await reload();
      setOpenId(s.id);
    });
  const duplicate = (id: string) =>
    run(async () => {
      const s = await api.duplicateShot(id);
      await reload();
      setOpenId(s.id);
    });
  const remove = (id: string) =>
    run(async () => {
      await api.deleteShot(id);
      if (openId === id) setOpenId(null);
      await reload();
    });
  const setStatus = (id: string, status: string) =>
    run(async () => {
      const s = await api.updateShot(id, { status });
      setList((l) => ({ ...l, shots: l.shots.map((x) => (x.id === s.id ? s : x)) }));
    });
  const move = (id: string, by: -1 | 1) =>
    run(async () => {
      const ids = list.shots.map((s) => s.id);
      const i = ids.indexOf(id);
      const j = i + by;
      if (i < 0 || j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      try {
        await api.reorder(ids);
      } finally {
        await reload();
      }
    });
  const togglePick = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const pickedIds = list.shots.filter((s) => picked.has(s.id)).map((s) => s.id);
  const allShownPicked = shown > 0 && groups.every((g) => g.shots.every((s) => picked.has(s.id)));
  const applyBulk = () => {
    const patch: Parameters<typeof api.bulkUpdate>[1] = {};
    if (bulk.status) patch.status = bulk.status;
    if (bulk.priority) patch.priority = bulk.priority;
    if (bulk.day.trim()) {
      const n = Number(bulk.day);
      if (!Number.isInteger(n) || n < 1 || n > MAX_SHOOTING_DAY) return setMessage(`Enter a day number from 1 to ${MAX_SHOOTING_DAY}.`);
      patch.shootingDay = n;
    }
    if (Object.keys(patch).length === 0) return setMessage("Choose a status, priority or day to apply.");
    void run(async () => {
      await api.bulkUpdate(pickedIds, patch);
      await reload();
      setBulk({ status: "", priority: "", day: "" });
      setMessage(`Updated ${pickedIds.length} ${pickedIds.length === 1 ? "shot" : "shots"}.`);
    });
  };
  const removePicked = () =>
    run(async () => {
      await api.bulkDelete(pickedIds);
      setPicked(new Set());
      if (openId && pickedIds.includes(openId)) setOpenId(null);
      await reload();
    });
  /** Drop the dragged shot in front of another one. */
  const dropBefore = (targetId: string) => {
    const from = dragId;
    setDragId(null);
    setOverId(null);
    if (!from || from === targetId) return;
    void run(async () => {
      const ids = list.shots.map((s) => s.id).filter((x) => x !== from);
      ids.splice(ids.indexOf(targetId), 0, from);
      try {
        await api.reorder(ids);
      } finally {
        await reload();
      }
    });
  };
  const rename = async () => {
    const next = title.trim();
    if (!editable || next === list.title) return;
    if (!next) return setTitle(list.title);
    const r = await run(() => api.rename(next));
    if (r) setList((l) => ({ ...l, title: r.title }));
    else setTitle(list.title);
  };
  const save = async (id: string, patch: ShotPatch): Promise<boolean> => {
    const ok = await run(async () => {
      await api.updateShot(id, patch);
      await reload();
      return true;
    });
    return !!ok;
  };
  const makeFrame = async (id: string, storyboardId: string | null) => {
    const ok = await run(async () => {
      await api.makeFrame(id, storyboardId);
      await Promise.all([reload(), reloadTargets()]);
      return true;
    });
    return !!ok;
  };

  const frameOf = (s: ShotView) => (s.frameId ? list.frames[s.frameId] : undefined);
  const statusSelect = (s: ShotView) => (
    <select className={cn(styles.status, styles[`s_${s.status}`])} aria-label={`Status of shot ${s.position}`} value={s.status} disabled={!editable || busy} onChange={(e) => void setStatus(s.id, e.target.value)}>
      {SHOT_STATUSES.map((o) => (
        <option key={o.key} value={o.key}>
          {o.label}
        </option>
      ))}
    </select>
  );

  return (
    <div>
      <div className={styles.topbar}>
        <input className={styles.titleInput} aria-label="Shot list title" value={title} disabled={!editable} maxLength={120} onChange={(e) => setTitle(e.target.value)} onBlur={() => void rename()} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
        <span className={styles.meta} data-testid="shot-summary">
          {list.shots.length} {list.shots.length === 1 ? "shot" : "shots"} · {done} shot · {clock(totalSeconds(list.shots)) || "0:00"} planned
        </span>
        <div className={styles.tools}>
          {editable && (
            <Button variant="primary" onClick={() => void add()} disabled={busy}>
              Add shot
            </Button>
          )}
          <div className={styles.toggle} role="group" aria-label="View">
            <button type="button" aria-pressed={mode === "table"} onClick={() => setMode("table")}>
              Table
            </button>
            <button type="button" aria-pressed={mode === "visual"} onClick={() => setMode("visual")}>
              Visual
            </button>
          </div>
          <a className={styles.linkBtn} href={api.exportHref} download>
            Export CSV
          </a>
          <Link className={styles.linkBtn} href={`/projects/${projectId}/shot-lists/${list.id}/print`}>
            Print
          </Link>
        </div>
      </div>

      {archived && <Banner tone="warning">This project is archived, so its shot lists are read-only.</Banner>}
      {!canEdit && !archived && <Banner>You can read this shot list but not change it.</Banner>}
      {message && <Banner tone="error">{message}</Banner>}

      <div className={styles.filters} role="search">
        <input className={styles.search} type="search" aria-label="Search shots" placeholder="Search shots" value={opts.q} onChange={(e) => set("q", e.target.value)} />
        <label>
          Status
          <select value={opts.status} onChange={(e) => set("status", e.target.value)}>
            <option value="">All</option>
            {SHOT_STATUSES.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Priority
          <select value={opts.priority} onChange={(e) => set("priority", e.target.value)}>
            <option value="">All</option>
            {PRIORITIES.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Scene
          <select value={opts.scene} onChange={(e) => set("scene", e.target.value)}>
            <option value="">All</option>
            <option value="none">No scene</option>
            {list.scenes.map((s) => (
              <option key={sceneKey(s)} value={sceneKey(s)}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Group by
          <select value={opts.group} onChange={(e) => set("group", e.target.value as GroupKey)}>
            <option value="none">Nothing</option>
            <option value="scene">Scene</option>
            <option value="day">Shooting day</option>
            <option value="status">Status</option>
            <option value="priority">Priority</option>
          </select>
        </label>
        <label>
          Sort
          <select value={opts.sort} onChange={(e) => set("sort", e.target.value as SortKey)}>
            <option value="order">Shot order</option>
            <option value="duration">Longest first</option>
            <option value="priority">Priority</option>
            <option value="status">Status</option>
          </select>
        </label>
        {(filtered || opts.sort !== "order" || opts.group !== "none") && (
          <Button variant="ghost" onClick={() => setOpts(DEFAULT_VIEW)}>
            Reset view
          </Button>
        )}
      </div>
      {filtered && (
        <p className={styles.muted} data-testid="shot-count">
          Showing {shown} of {list.shots.length} shots.
        </p>
      )}

      <div className={cn(styles.layout, open && styles.withPanel)}>
        <div className={styles.main}>
          {shown === 0 ? (
            <p className={styles.empty}>No shots match. Change the filters or reset the view.</p>
          ) : mode === "table" ? (
            <div className={styles.tableWrap}>
              {editable && pickedIds.length > 0 && (
                <div className={styles.bulkBar} role="group" aria-label="Change the selected shots" data-testid="bulk-bar">
                  <strong>{pickedIds.length} selected</strong>
                  <Select aria-label="Set status" value={bulk.status} onChange={(e) => setBulk((b) => ({ ...b, status: e.target.value }))}>
                    <option value="">Status…</option>
                    {SHOT_STATUSES.map((o) => (
                      <option key={o.key} value={o.key}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                  <Select aria-label="Set priority" value={bulk.priority} onChange={(e) => setBulk((b) => ({ ...b, priority: e.target.value }))}>
                    <option value="">Priority…</option>
                    {PRIORITIES.map((o) => (
                      <option key={o.key} value={o.key}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                  <Input aria-label="Set shooting day" className={styles.dayInput} inputMode="numeric" placeholder="Day" value={bulk.day} onChange={(e) => setBulk((b) => ({ ...b, day: e.target.value }))} />
                  <Button variant="primary" disabled={busy} onClick={applyBulk}>
                    Apply
                  </Button>
                  <Button variant="danger" disabled={busy || pickedIds.length >= list.shots.length} onClick={() => setConfirmBulkDelete(true)}>
                    Delete selected
                  </Button>
                  <Button variant="ghost" onClick={() => setPicked(new Set())}>
                    Clear
                  </Button>
                </div>
              )}
              <table className={styles.table} data-testid="shot-table">
                <thead>
                  <tr>
                    {editable && (
                      <th scope="col" className={styles.pick}>
                        <input type="checkbox" aria-label="Select all shown shots" checked={allShownPicked} onChange={(e) => setPicked(e.target.checked ? new Set(groups.flatMap((g) => g.shots.map((x) => x.id))) : new Set())} />
                      </th>
                    )}
                    <th scope="col">#</th>
                    <th scope="col">Frame</th>
                    <th scope="col">Scene</th>
                    <th scope="col">Description</th>
                    <th scope="col">Size</th>
                    <th scope="col">Angle</th>
                    <th scope="col">Movement</th>
                    <th scope="col">Length</th>
                    <th scope="col">Priority</th>
                    <th scope="col">Status</th>
                    <th scope="col">Day</th>
                    <th scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                {groups.map((g) => (
                  <tbody key={g.key}>
                    {g.label && (
                      <tr className={styles.groupRow}>
                        <th colSpan={13} scope="colgroup">
                          {g.label} <span className={styles.muted}>· {g.shots.length}</span>
                        </th>
                      </tr>
                    )}
                    {g.shots.map((s) => {
                      const f = frameOf(s);
                      return (
                        <tr
                          key={s.id}
                          className={cn(openId === s.id && styles.selected, picked.has(s.id) && styles.picked, overId === s.id && dragId !== s.id && styles.dropTarget, dragId === s.id && styles.dragging, canReorder && !busy && styles.grab)}
                          data-testid="shot-row"
                          draggable={canReorder && !busy}
                          onDragStart={(e) => {
                            e.dataTransfer.effectAllowed = "move";
                            setDragId(s.id);
                          }}
                          onDragOver={(e) => {
                            if (!dragId) return;
                            e.preventDefault();
                            if (overId !== s.id) setOverId(s.id);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            dropBefore(s.id);
                          }}
                          onDragEnd={() => {
                            setDragId(null);
                            setOverId(null);
                          }}
                        >
                          {editable && (
                            <td className={styles.pick}>
                              <input type="checkbox" aria-label={`Select shot ${s.number}`} checked={picked.has(s.id)} onChange={() => togglePick(s.id)} />
                            </td>
                          )}
                          <td className={styles.num}>{s.number}</td>
                          <td className={styles.frameCell}>{f ? <FrameThumb doc={f.drawing} /> : <span className={styles.noFrame}>None</span>}</td>
                          <td className={styles.sceneCell}>{sceneLabelOf(s.scene) || <span className={styles.muted}>No scene</span>}</td>
                          <td className={styles.desc}>{s.description || <span className={styles.muted}>No description</span>}</td>
                          <td title={sizeLabel(s.shotSize)}>{sizeShort(s.shotSize)}</td>
                          <td>{angleLabel(s.cameraAngle)}</td>
                          <td>{moveLabel(s.cameraMovement)}</td>
                          <td>{clock(s.durationSeconds)}</td>
                          <td>{priorityLabel(s.priority)}</td>
                          <td>{statusSelect(s)}</td>
                          <td title={s.scheduledDay ? "From the schedule" : undefined}>{s.scheduledDay?.number ?? s.shootingDay ?? ""}</td>
                          <td className={styles.rowActions}>
                            <Button variant="ghost" aria-label={`${editable ? "Edit" : "Open"} shot ${s.position}`} onClick={() => setOpenId(s.id)}>
                              {editable ? "Edit" : "Open"}
                            </Button>
                            {editable && (
                              <>
                                <Button variant="ghost" aria-label={`Move shot ${s.position} up`} disabled={!canReorder || busy || s.position === 1} title={canReorder ? undefined : "Reset the view to reorder shots"} onClick={() => void move(s.id, -1)}>
                                  ↑
                                </Button>
                                <Button variant="ghost" aria-label={`Move shot ${s.position} down`} disabled={!canReorder || busy || s.position === list.shots.length} title={canReorder ? undefined : "Reset the view to reorder shots"} onClick={() => void move(s.id, 1)}>
                                  ↓
                                </Button>
                                <Button variant="ghost" aria-label={`Duplicate shot ${s.position}`} disabled={busy} onClick={() => void duplicate(s.id)}>
                                  Copy
                                </Button>
                                <Button variant="ghost" aria-label={`Delete shot ${s.position}`} disabled={busy || list.shots.length <= 1} onClick={() => setConfirmDelete(s.id)}>
                                  Delete
                                </Button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                ))}
              </table>
            </div>
          ) : (
            <div data-testid="shot-cards">
              {groups.map((g) => (
                <section key={g.key} className={styles.cardGroup}>
                  {g.label && <h2 className={styles.groupTitle}>{g.label}</h2>}
                  <ul className={styles.cards}>
                    {g.shots.map((s) => {
                      const f = frameOf(s);
                      return (
                        <li key={s.id} className={cn(styles.card, openId === s.id && styles.selected)} data-testid="shot-card">
                          <button type="button" className={styles.cardOpen} aria-label={`Open shot ${s.position}`} onClick={() => setOpenId(s.id)}>
                            <div className={styles.cardPic}>{f ? <FrameThumb doc={f.drawing} /> : <span className={styles.noFrame}>No frame yet</span>}</div>
                            <div className={styles.cardHead}>
                              <strong>Shot {s.number}</strong>
                              <span className={cn(styles.badge, styles[`s_${s.status}`])}>{statusLabel(s.status)}</span>
                            </div>
                            <div className={styles.chips}>{[sizeShort(s.shotSize), angleLabel(s.cameraAngle), moveLabel(s.cameraMovement), clock(s.durationSeconds)].filter(Boolean).join(" · ") || "No camera details"}</div>
                            <p className={styles.cardText}>{s.description || "No description"}</p>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
          {editable && shown > 0 && (
            <div className={styles.addRow}>
              <Button onClick={() => void add()} disabled={busy}>
                Add shot
              </Button>
            </div>
          )}
        </div>

        {open && (
          <ShotPanel
            shot={open}
            projectId={projectId}
            list={list}
            targets={targets}
            editable={editable}
            canMakeFrames={canMakeFrames && !archived}
            sketch={sketch}
            busy={busy}
            onClose={() => setOpenId(null)}
            onSave={save}
            onMakeFrame={makeFrame}
            onSketched={async () => void (await run(reload))}
          />
        )}
      </div>

      <Dialog
        open={confirmBulkDelete}
        onClose={() => setConfirmBulkDelete(false)}
        title={`Delete ${pickedIds.length} shots?`}
        actions={
          <>
            <Button onClick={() => setConfirmBulkDelete(false)}>Keep them</Button>
            <Button
              variant="danger"
              onClick={() => {
                setConfirmBulkDelete(false);
                void removePicked();
              }}
            >
              Delete shots
            </Button>
          </>
        }
      >
        <p>The selected shots are removed and the rest are renumbered. Their storyboard frames and floor plans are not deleted.</p>
      </Dialog>
      <Dialog
        open={confirmDelete !== null}
        onClose={() => setConfirmDelete(null)}
        title="Delete this shot?"
        actions={
          <>
            <Button onClick={() => setConfirmDelete(null)}>Keep it</Button>
            <Button
              variant="danger"
              onClick={() => {
                const id = confirmDelete;
                setConfirmDelete(null);
                if (id) void remove(id);
              }}
            >
              Delete shot
            </Button>
          </>
        }
      >
        <p>
          Shot {list.shots.find((s) => s.id === confirmDelete)?.position} is removed and the later shots are renumbered. Its storyboard frame and floor plan are not deleted.
        </p>
      </Dialog>
    </div>
  );
}

type PanelProps = {
  shot: ShotView;
  projectId: string;
  list: ShotListView;
  targets: LinkTargets;
  editable: boolean;
  canMakeFrames: boolean;
  sketch: Availability;
  busy: boolean;
  onClose: () => void;
  onSave: (id: string, patch: ShotPatch) => Promise<boolean>;
  onMakeFrame: (id: string, storyboardId: string | null) => Promise<boolean>;
  onSketched: () => Promise<void>;
};

function ShotPanel({ shot, projectId, list, targets, editable, canMakeFrames, sketch, busy, onClose, onSave, onMakeFrame, onSketched }: PanelProps) {
  const [draft, setDraft] = useState(() => toDraft(shot));
  const [seen, setSeen] = useState(shot.id);
  const [error, setError] = useState<string | null>(null);
  const [board, setBoard] = useState("");
  // Another shot was opened: start from its values.
  if (seen !== shot.id) {
    setSeen(shot.id);
    setDraft(toDraft(shot));
    setError(null);
  }
  const d = (k: keyof Draft, v: string) => setDraft((x) => ({ ...x, [k]: v }));
  const result = diff(shot, draft);
  // An unreadable value counts as a change too, so Save stays available and explains the problem.
  const dirty = "error" in result || Object.keys(result.patch).length > 0;
  const frame = shot.frameId ? list.frames[shot.frameId] : undefined;
  const frameKnown = draft.frameId === "" || targets.storyboards.some((b) => b.frames.some((f) => f.id === draft.frameId));
  const plan = shot.floorPlanId ? list.floorPlans[shot.floorPlanId] : undefined;

  async function submit() {
    if ("error" in result) return setError(result.error);
    if (!dirty) return;
    setError(null);
    await onSave(shot.id, result.patch);
  }
  const dis = !editable;

  return (
    <aside className={styles.panel} aria-label={`Shot ${shot.position}`} data-testid="shot-panel">
      <div className={styles.panelHead}>
        <h2>Shot {shot.number}</h2>
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
      {error && <Banner tone="error">{error}</Banner>}

      <Field label="Shot number" hint={`Leave empty to use ${shot.position}. Use your own, like 12A, to keep numbers steady while shots move.`}>
        <Input value={draft.shotNumber} disabled={dis} maxLength={12} placeholder={String(shot.position)} onChange={(e) => d("shotNumber", e.target.value)} />
      </Field>
      <Field label="Description">
        <Textarea rows={3} value={draft.description} disabled={dis} maxLength={2000} onChange={(e) => d("description", e.target.value)} />
      </Field>
      <div className={styles.row3}>
        <Field label="Shot size">
          <Select value={draft.shotSize} disabled={dis} onChange={(e) => d("shotSize", e.target.value)}>
            <option value="">Not set</option>
            {SHOT_SIZES.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Camera angle">
          <Select value={draft.cameraAngle} disabled={dis} onChange={(e) => d("cameraAngle", e.target.value)}>
            <option value="">Not set</option>
            {CAMERA_ANGLES.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Camera movement">
          <Select value={draft.cameraMovement} disabled={dis} onChange={(e) => d("cameraMovement", e.target.value)}>
            <option value="">Not set</option>
            {CAMERA_MOVES.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className={styles.row3}>
        <Field label="Lens">
          <Input value={draft.lens} disabled={dis} maxLength={200} placeholder="35mm" onChange={(e) => d("lens", e.target.value)} />
        </Field>
        <Field label="Camera setup">
          <Input value={draft.cameraSetup} disabled={dis} maxLength={200} placeholder="A camera, sticks" onChange={(e) => d("cameraSetup", e.target.value)} />
        </Field>
        <Field label="Framing">
          <Input value={draft.framing} disabled={dis} maxLength={200} placeholder="Tight on hands" onChange={(e) => d("framing", e.target.value)} />
        </Field>
      </div>
      <div className={styles.row3}>
        <Field label="Estimated length" hint="Like 45, 1:05 or 2m 30s">
          <Input value={draft.duration} disabled={dis} onChange={(e) => d("duration", e.target.value)} />
        </Field>
        <Field label="Shooting day">
          <Input type="number" min={1} max={MAX_SHOOTING_DAY} value={draft.shootingDay} disabled={dis} onChange={(e) => d("shootingDay", e.target.value)} />
        </Field>
        <Field label="Priority">
          <Select value={draft.priority} disabled={dis} onChange={(e) => d("priority", e.target.value)}>
            {PRIORITIES.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Status">
        <Select value={draft.status} disabled={dis} onChange={(e) => d("status", e.target.value)}>
          {SHOT_STATUSES.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </Select>
      </Field>

      <h3 className={styles.sub}>Linked to</h3>
      <Field label="Scene" hint={list.scenes.length === 0 ? "Write a screenplay with scene headings to link shots to scenes." : undefined}>
        <Select value={draft.scene} disabled={dis || list.scenes.length === 0} onChange={(e) => d("scene", e.target.value)}>
          <option value="">Not linked</option>
          {list.scenes.map((s) => (
            <option key={sceneKey(s)} value={sceneKey(s)}>
              {s.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Storyboard frame" hint={targets.storyboards.length === 0 ? "Create a storyboard to link frames." : undefined}>
        <Select value={draft.frameId} disabled={dis || targets.storyboards.length === 0} onChange={(e) => d("frameId", e.target.value)}>
          <option value="">Not linked</option>
          {!frameKnown && <option value={draft.frameId}>Linked frame</option>}
          {targets.storyboards.map((b) => (
            <optgroup key={b.id} label={b.title}>
              {b.frames.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </Field>
      {frame && (
        <p className={styles.linkLine}>
          <Link href={`/projects/${projectId}/storyboards/${frame.storyboardId}`}>Open “{frame.storyboardTitle}” storyboard</Link>
        </p>
      )}
      <Field label="Floor plan" hint={targets.floorPlans.length === 0 ? "Draw a floor plan to link it here." : undefined}>
        <Select value={draft.floorPlanId} disabled={dis || targets.floorPlans.length === 0} onChange={(e) => d("floorPlanId", e.target.value)}>
          <option value="">Not linked</option>
          {targets.floorPlans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </Select>
      </Field>
      {plan && (
        <p className={styles.linkLine}>
          <Link href={`/projects/${projectId}/floor-plans/${plan.id}`}>Open the “{plan.title}” floor plan</Link>
        </p>
      )}

      <h3 className={styles.sub}>Notes</h3>
      <Field label="Equipment">
        <Textarea rows={2} value={draft.equipment} disabled={dis} maxLength={2000} onChange={(e) => d("equipment", e.target.value)} />
      </Field>
      <Field label="Lighting notes">
        <Textarea rows={2} value={draft.lightingNotes} disabled={dis} maxLength={2000} onChange={(e) => d("lightingNotes", e.target.value)} />
      </Field>
      <Field label="Audio notes">
        <Textarea rows={2} value={draft.audioNotes} disabled={dis} maxLength={2000} onChange={(e) => d("audioNotes", e.target.value)} />
      </Field>
      <Field label="Department notes">
        <Textarea rows={2} value={draft.departmentNotes} disabled={dis} maxLength={2000} onChange={(e) => d("departmentNotes", e.target.value)} />
      </Field>

      {editable && (
        <div className={styles.saveRow}>
          <Button variant="primary" onClick={() => void submit()} disabled={!dirty || busy} loading={busy}>
            Save shot
          </Button>
          {dirty && (
            <Button
              variant="ghost"
              onClick={() => {
                setDraft(toDraft(shot));
                setError(null);
              }}
            >
              Discard changes
            </Button>
          )}
        </div>
      )}

      {editable && canMakeFrames && (
        <section className={styles.sketch} aria-label="Sketch reference">
          <h3 className={styles.sub}>Sketch reference</h3>
          {shot.frameId && frame ? (
            draft.frameId === shot.frameId ? (
              <SketchPanel key={shot.frameId} projectId={projectId} storyboardId={frame.storyboardId} frameId={shot.frameId} availability={sketch} beforeAccept={async () => {}} onAccepted={onSketched} initialText={shot.description ?? ""} />
            ) : (
              <p className={styles.muted}>Save the shot to sketch on its new frame.</p>
            )
          ) : (
            <>
              <p className={styles.muted}>Give this shot a storyboard frame to draw on it, or to speak or type a description and get a sketch.</p>
              {targets.storyboards.length > 1 && (
                <Field label="Storyboard">
                  <Select value={board} onChange={(e) => setBoard(e.target.value)}>
                    <option value="">Most recent</option>
                    {targets.storyboards.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
              {targets.storyboards.length === 0 ? (
                <p className={styles.muted}>
                  There is no storyboard yet. <Link href={`/projects/${projectId}/storyboards`}>Create one</Link> first.
                </p>
              ) : (
                <Button
                  disabled={busy || dirty}
                  title={dirty ? "Save the shot first" : undefined}
                  onClick={async () => {
                    if (await onMakeFrame(shot.id, board || null)) setBoard("");
                  }}
                >
                  Add a storyboard frame for this shot
                </Button>
              )}
            </>
          )}
        </section>
      )}
    </aside>
  );
}
