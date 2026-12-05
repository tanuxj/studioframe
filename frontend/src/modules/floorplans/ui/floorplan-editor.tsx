"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { download, safeFileName } from "@/modules/drawing/ui/export";
import { COLORS, FURNITURE, GRID, LIGHT_KINDS, PLAN_H, PLAN_W, SNAP, cameraLetter, clampToPlan, defaultLabel, duplicateElement, elementBox, elementSvg, hasRotation, moveElement, newElementId, planToSvg, rotateElement, snap, type Element, type FurnitureKind, type LightKind, type PlanDoc } from "@/modules/floorplans/model";
import type { FloorPlanView } from "@/modules/floorplans/service";
import { ApiError, floorPlanApi } from "./floorplan-api";
import styles from "./floorplan.module.css";

export type SceneOption = { scriptId: string; sceneBlockId: string; label: string };
type Props = { projectId: string; initial: FloorPlanView; scenes: SceneOption[]; canEdit: boolean; archived: boolean };
type Status = "saved" | "dirty" | "saving" | "offline" | "conflict" | "error";
type Tool = "select" | "wall" | "room" | "door" | "window" | "furniture" | "character" | "camera" | "light" | "path" | "label";
type Draft = { kind: "wall" | "room"; from: [number, number]; to: [number, number] } | { kind: "path"; points: [number, number][]; cursor: [number, number] } | null;
type Move = { id: string; x: number; y: number; base: PlanDoc } | null;

const TOOLS: { key: Tool; label: string; hint: string }[] = [
  { key: "select", label: "Select", hint: "Click to select and drag to move" },
  { key: "room", label: "Room", hint: "Drag to draw a room" },
  { key: "wall", label: "Wall", hint: "Drag to draw a wall (hold Shift for straight)" },
  { key: "door", label: "Door", hint: "Click to place a door" },
  { key: "window", label: "Window", hint: "Click to place a window" },
  { key: "furniture", label: "Furniture", hint: "Click to place the chosen furniture" },
  { key: "character", label: "Person", hint: "Click to place a character" },
  { key: "camera", label: "Camera", hint: "Click to place a camera, then rotate it" },
  { key: "light", label: "Light", hint: "Click to place a light" },
  { key: "path", label: "Path", hint: "Click points, double-click to finish" },
  { key: "label", label: "Label", hint: "Click to place text" },
];
const SAVE_DELAY_MS = 800;
const statusText: Record<Status, string> = { saved: "Saved", dirty: "Unsaved changes", saving: "Saving…", offline: "Offline. Will retry", conflict: "Not saved: conflict", error: "Could not save" };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const sceneKey = (l: { scriptId: string; sceneBlockId: string } | null) => (l ? `${l.scriptId}|${l.sceneBlockId}` : "");

async function pngFromSvg(svg: string, w: number, h: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not render the plan."));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")!.drawImage(img, 0, 0, w, h);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not export the plan."))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function FloorPlanEditor({ projectId, initial, scenes, canEdit, archived }: Props) {
  const editable = canEdit && !archived;
  const api = useMemo(() => floorPlanApi(projectId, initial.id), [projectId, initial.id]);
  const [doc, setDoc] = useState<PlanDoc>(initial.doc);
  const [title, setTitle] = useState(initial.title);
  const [scene, setScene] = useState(sceneKey(initial.scene));
  const [status, setStatus] = useState<Status>("saved");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tool, setTool] = useState<Tool>("select");
  const [furniture, setFurniture] = useState<FurnitureKind>("sofa");
  const [lightKind, setLightKind] = useState<LightKind>("key");
  const [pen, setPen] = useState<string>(COLORS[6]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0.6);
  const [showGrid, setShowGrid] = useState(true);
  const [snapOn, setSnapOn] = useState(true);
  const [draft, setDraft] = useState<Draft>(null);
  const [undoCount, setUndoCount] = useState(0);
  const [redoCount, setRedoCount] = useState(0);

  const docRef = useRef<PlanDoc>(initial.doc);
  const version = useRef(initial.version);
  const dirty = useRef(false);
  const saving = useRef(false);
  const conflict = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoStack = useRef<PlanDoc[]>([]);
  const redoStack = useRef<PlanDoc[]>([]);
  const move = useRef<Move>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const runSave = useRef<() => Promise<void>>(async () => {});

  // ---------------------------------------------------------------- saving
  const save = useCallback(async () => {
    if (saving.current || !dirty.current || conflict.current) return;
    saving.current = true;
    setStatus("saving");
    const sent = docRef.current;
    try {
      const r = await api.save(version.current, sent);
      version.current = r.version;
      if (docRef.current === sent) dirty.current = false;
      setMessage(null);
    } catch (e) {
      saving.current = false;
      if (e instanceof ApiError && e.status === 409) {
        conflict.current = true;
        setStatus("conflict");
        return;
      }
      if (e instanceof ApiError && e.status > 0 && e.status < 500) {
        dirty.current = false;
        setStatus("error");
        setMessage(e.message);
        return;
      }
      setStatus("offline");
      timer.current = setTimeout(() => void runSave.current(), 5000);
      return;
    }
    saving.current = false;
    if (dirty.current) timer.current = setTimeout(() => void runSave.current(), 0);
    else setStatus("saved");
  }, [api]);

  useEffect(() => {
    runSave.current = save;
  }, [save]);

  const markDirty = useCallback(() => {
    dirty.current = true;
    setStatus((s) => (s === "conflict" ? s : "dirty"));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void runSave.current(), SAVE_DELAY_MS);
  }, []);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current && !conflict.current) {
        void api.save(version.current, docRef.current, true).catch(() => {});
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const onHidden = () => document.visibilityState === "hidden" && void runSave.current();
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("visibilitychange", onHidden);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [api]);

  // ---------------------------------------------------------------- changing the document
  const setLive = (next: PlanDoc) => {
    docRef.current = next;
    setDoc(next);
  };
  const pushUndo = (base: PlanDoc) => {
    undoStack.current.push(base);
    if (undoStack.current.length > 100) undoStack.current.shift();
    redoStack.current = [];
    setUndoCount(undoStack.current.length);
    setRedoCount(0);
  };
  const commit = (next: PlanDoc) => {
    if (!editable) return;
    pushUndo(docRef.current);
    setLive(next);
    markDirty();
  };
  const patch = (id: string, p: Partial<Element>, live = false) => {
    if (!editable) return;
    const next = { ...docRef.current, elements: docRef.current.elements.map((e) => (e.id === id ? ({ ...e, ...p } as Element) : e)) };
    if (live) {
      setLive(next);
      markDirty();
    } else commit(next);
  };
  const replace = (id: string, fn: (e: Element) => Element) => commit({ ...docRef.current, elements: docRef.current.elements.map((e) => (e.id === id ? fn(e) : e)) });
  const undo = () => {
    const prev = undoStack.current.pop();
    if (!prev || !editable) return;
    redoStack.current.push(docRef.current);
    setLive(prev);
    setUndoCount(undoStack.current.length);
    setRedoCount(redoStack.current.length);
    if (selectedId && !prev.elements.some((e) => e.id === selectedId)) setSelectedId(null);
    markDirty();
  };
  const redo = () => {
    const next = redoStack.current.pop();
    if (!next || !editable) return;
    undoStack.current.push(docRef.current);
    setLive(next);
    setUndoCount(undoStack.current.length);
    setRedoCount(redoStack.current.length);
    markDirty();
  };

  const selected = doc.elements.find((e) => e.id === selectedId) ?? null;
  const deleteSelected = () => {
    if (!selected) return;
    commit({ ...docRef.current, elements: docRef.current.elements.filter((e) => e.id !== selected.id) });
    setSelectedId(null);
  };
  const add = (e: Element) => {
    commit({ ...docRef.current, elements: [...docRef.current.elements, clampToPlan(e)] });
    setSelectedId(e.id);
  };
  const full = () => docRef.current.elements.length >= 500;

  // ---------------------------------------------------------------- pointer
  const pt = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = (svgRef.current as SVGSVGElement).getBoundingClientRect();
    const x = clamp((e.clientX - r.left) / zoom, 0, PLAN_W);
    const y = clamp((e.clientY - r.top) / zoom, 0, PLAN_H);
    return snapOn ? [snap(x), snap(y)] : [Math.round(x), Math.round(y)];
  };

  const placeAt = (p: [number, number]) => {
    if (full()) {
      setMessage("A floor plan can hold up to 500 elements.");
      return;
    }
    const id = newElementId();
    switch (tool) {
      case "door":
        return add({ id, type: "door", x: p[0], y: p[1], rot: 0 });
      case "window":
        return add({ id, type: "window", x: p[0], y: p[1], rot: 0 });
      case "furniture": {
        const f = FURNITURE.find((x) => x.kind === furniture)!;
        return add({ id, type: "furniture", kind: f.kind, x: p[0], y: p[1], rot: 0, w: f.w, h: f.h, label: "" });
      }
      case "character": {
        const n = docRef.current.elements.filter((e) => e.type === "character").length + 1;
        return add({ id, type: "character", x: p[0], y: p[1], rot: 0, label: `Person ${n}`, color: pen });
      }
      case "camera": {
        const n = docRef.current.elements.filter((e) => e.type === "camera").length;
        return add({ id, type: "camera", x: p[0], y: p[1], rot: 0, label: cameraLetter(n) });
      }
      case "light":
        return add({ id, type: "light", kind: lightKind, x: p[0], y: p[1], rot: 0, label: "" });
      case "label":
        return add({ id, type: "label", x: p[0], y: p[1], text: "Label" });
    }
  };

  const finishPath = (points: [number, number][]) => {
    setDraft(null);
    if (points.length < 2) return;
    add({ id: newElementId(), type: "path", points: points.slice(0, 60), label: "", color: pen });
  };

  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!editable) {
      setSelectedId(null);
      return;
    }
    if (e.button !== 0) return;
    const p = pt(e);
    if (tool === "select") {
      setSelectedId(null);
      return;
    }
    if (tool === "wall" || tool === "room") {
      (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
      setDraft({ kind: tool, from: p, to: p });
      return;
    }
    if (tool === "path") {
      if (draft?.kind === "path") {
        const last = draft.points[draft.points.length - 1];
        if (last[0] === p[0] && last[1] === p[1]) return;
        setDraft({ kind: "path", points: [...draft.points, p], cursor: p });
      } else setDraft({ kind: "path", points: [p], cursor: p });
      return;
    }
    placeAt(p);
  };
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const m = move.current;
    if (m) {
      const p = pt(e);
      const base = m.base.elements.find((x) => x.id === m.id);
      if (!base) return;
      const dx = p[0] - m.x;
      const dy = p[1] - m.y;
      const moved = clampToPlan(moveElement(base, dx, dy));
      setLive({ ...m.base, elements: m.base.elements.map((x) => (x.id === m.id ? moved : x)) });
      return;
    }
    if (!draft) return;
    let p = pt(e);
    if (draft.kind === "path") {
      setDraft({ ...draft, cursor: p });
      return;
    }
    if (draft.kind === "wall" && e.shiftKey) p = Math.abs(p[0] - draft.from[0]) > Math.abs(p[1] - draft.from[1]) ? [p[0], draft.from[1]] : [draft.from[0], p[1]];
    setDraft({ ...draft, to: p });
  };
  const onUp = () => {
    const m = move.current;
    if (m) {
      move.current = null;
      if (docRef.current !== m.base) {
        pushUndo(m.base);
        markDirty();
      }
      return;
    }
    if (!draft || draft.kind === "path") return;
    const d = draft;
    setDraft(null);
    if (full()) return;
    if (d.kind === "wall") {
      if (Math.hypot(d.to[0] - d.from[0], d.to[1] - d.from[1]) < 20) return;
      add({ id: newElementId(), type: "wall", x1: d.from[0], y1: d.from[1], x2: d.to[0], y2: d.to[1] });
    } else {
      const x = Math.min(d.from[0], d.to[0]);
      const y = Math.min(d.from[1], d.to[1]);
      const w = Math.abs(d.to[0] - d.from[0]);
      const h = Math.abs(d.to[1] - d.from[1]);
      if (w < 40 || h < 40) return;
      add({ id: newElementId(), type: "room", x, y, w, h, label: "" });
    }
  };
  const onElementDown = (e: React.PointerEvent, el: Element) => {
    if (tool !== "select" || e.button !== 0) return;
    e.stopPropagation();
    setSelectedId(el.id);
    if (!editable) return;
    (svgRef.current as SVGSVGElement).setPointerCapture(e.pointerId);
    const p = pt(e);
    move.current = { id: el.id, x: p[0], y: p[1], base: docRef.current };
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest?.("input, textarea, select, [contenteditable], [role=dialog], dialog")) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedId && editable) {
        e.preventDefault();
        deleteSelected();
      } else if (e.key === "Escape") {
        setDraft(null);
      } else if (e.key === "Enter" && draft?.kind === "path") {
        e.preventDefault();
        finishPath(draft.points);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ---------------------------------------------------------------- misc
  const reload = async () => {
    setBusy(true);
    try {
      const fresh = await api.get();
      version.current = fresh.version;
      conflict.current = false;
      dirty.current = false;
      undoStack.current = [];
      redoStack.current = [];
      setUndoCount(0);
      setRedoCount(0);
      setLive(fresh.doc);
      setStatus("saved");
      setMessage(null);
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : "Could not reload.");
    } finally {
      setBusy(false);
    }
  };
  const renameTitle = async (t: string) => {
    const next = t.trim();
    if (!next || next === initial.title) return;
    try {
      await api.update({ title: next });
      setMessage(null);
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : "Could not rename.");
    }
  };
  const changeScene = async (value: string) => {
    setScene(value);
    const [scriptId, sceneBlockId] = value.split("|");
    try {
      await api.update({ scene: scriptId && sceneBlockId ? { scriptId, sceneBlockId } : null });
      setMessage(null);
    } catch (e) {
      setScene(sceneKey(initial.scene));
      setMessage(e instanceof ApiError ? e.message : "Could not link the scene.");
    }
  };
  const fit = () => {
    const v = viewport.current;
    if (v) setZoom(clamp(Math.min(v.clientWidth / PLAN_W, v.clientHeight / PLAN_H), 0.2, 2));
  };
  const exportSvg = () => download(new Blob([planToSvg(docRef.current)], { type: "image/svg+xml" }), `${safeFileName(title)}.svg`);
  const exportPng = async () => {
    setBusy(true);
    try {
      download(await pngFromSvg(planToSvg(docRef.current), PLAN_W, PLAN_H), `${safeFileName(title)}.png`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Export failed.");
    } finally {
      setBusy(false);
    }
  };

  const label = selected ? defaultLabel(selected) : "";
  const cursor = !editable || tool === "select" ? "default" : "crosshair";

  return (
    <div className={styles.editor}>
      {archived && <Banner tone="warning">This project is archived, so its floor plans are read-only.</Banner>}
      {!canEdit && !archived && <Banner>You can look at this floor plan but not change it.</Banner>}
      {status === "conflict" && (
        <Banner tone="error">
          Someone else changed this floor plan, so your latest edits were not saved.{" "}
          <button type="button" onClick={() => void reload()} disabled={busy}>
            Load their version
          </button>
        </Banner>
      )}
      {message && <Banner tone="error">{message}</Banner>}

      <div className={styles.topbar}>
        {editable ? <input aria-label="Floor plan title" className={styles.titleInput} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} onBlur={() => void renameTitle(title)} /> : <strong>{title}</strong>}
        <span className={cn(styles.status, (status === "error" || status === "conflict" || status === "offline") && styles.statusError)} role="status" data-testid="save-status">
          {statusText[status]}
        </span>
        <label className={styles.sceneField}>
          Scene{" "}
          <select aria-label="Linked scene" value={scene} disabled={!editable || scenes.length === 0} onChange={(e) => void changeScene(e.target.value)}>
            <option value="">Not linked</option>
            {scenes.map((s) => (
              <option key={`${s.scriptId}|${s.sceneBlockId}`} value={`${s.scriptId}|${s.sceneBlockId}`}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <span className={styles.spacer} />
        <Button onClick={exportPng} disabled={busy}>
          Export PNG
        </Button>
        <Button onClick={exportSvg}>Export SVG</Button>
        <a className={styles.linkBtn} href={`/projects/${projectId}/floor-plans/${initial.id}/print`} target="_blank" rel="noreferrer">
          Print or save as PDF
        </a>
      </div>

      <div className={styles.layout}>
        <div className={styles.palette} role="toolbar" aria-label="Plan tools">
          {TOOLS.map((t) => (
            <button key={t.key} type="button" className={cn(styles.toolBtn, tool === t.key && styles.toolActive)} aria-pressed={tool === t.key} title={t.hint} disabled={!editable && t.key !== "select"} onClick={() => (setTool(t.key), setDraft(null))}>
              {t.label}
            </button>
          ))}
          {editable && tool === "furniture" && (
            <select aria-label="Furniture type" value={furniture} onChange={(e) => setFurniture(e.target.value as FurnitureKind)}>
              {FURNITURE.map((f) => (
                <option key={f.kind} value={f.kind}>
                  {f.label}
                </option>
              ))}
            </select>
          )}
          {editable && tool === "light" && (
            <select aria-label="Light type" value={lightKind} onChange={(e) => setLightKind(e.target.value as LightKind)}>
              {LIGHT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {k[0].toUpperCase() + k.slice(1)} light
                </option>
              ))}
            </select>
          )}
          {editable && (tool === "character" || tool === "path") && (
            <div className={styles.colors} role="group" aria-label="Colour">
              {COLORS.map((c) => (
                <button key={c} type="button" className={cn(styles.swatch, pen === c && styles.swatchActive)} style={{ background: c }} aria-label={`Colour ${c}`} aria-pressed={pen === c} onClick={() => setPen(c)} />
              ))}
            </div>
          )}
          <hr />
          <button type="button" className={styles.toolBtn} onClick={undo} disabled={!editable || undoCount === 0} aria-label="Undo">
            Undo
          </button>
          <button type="button" className={styles.toolBtn} onClick={redo} disabled={!editable || redoCount === 0} aria-label="Redo">
            Redo
          </button>
          <hr />
          <button type="button" className={styles.toolBtn} onClick={() => setZoom((z) => clamp(z / 1.25, 0.2, 2))} aria-label="Zoom out">
            −
          </button>
          <button type="button" className={styles.toolBtn} onClick={fit} aria-label="Fit to screen" data-testid="zoom-level">
            {Math.round(zoom * 100)}%
          </button>
          <button type="button" className={styles.toolBtn} onClick={() => setZoom((z) => clamp(z * 1.25, 0.2, 2))} aria-label="Zoom in">
            +
          </button>
          <label className={styles.check}>
            <input type="checkbox" checked={showGrid} onChange={(e) => setShowGrid(e.target.checked)} /> Grid
          </label>
          <label className={styles.check}>
            <input type="checkbox" checked={snapOn} onChange={(e) => setSnapOn(e.target.checked)} /> Snap
          </label>
          <p className={styles.scale}>1 square = 1 metre</p>
        </div>

        <div className={styles.main}>
          {editable && selected && (
            <div className={styles.selection} data-testid="selection">
              <strong>Selected {selected.type}</strong>
              {(selected.type === "furniture" || selected.type === "character" || selected.type === "camera" || selected.type === "light" || selected.type === "room" || selected.type === "path") && (
                <label>
                  Name{" "}
                  <input
                    type="text"
                    maxLength={120}
                    value={label}
                    aria-label="Element name"
                    onFocus={() => pushUndo(docRef.current)}
                    onChange={(e) => patch(selected.id, { label: e.target.value } as Partial<Element>, true)}
                  />
                </label>
              )}
              {selected.type === "label" && <input type="text" maxLength={120} value={selected.text} aria-label="Label text" onFocus={() => pushUndo(docRef.current)} onChange={(e) => patch(selected.id, { text: e.target.value } as Partial<Element>, true)} />}
              {selected.type === "light" && (
                <select aria-label="Light kind" value={selected.kind} onChange={(e) => patch(selected.id, { kind: e.target.value as LightKind } as Partial<Element>)}>
                  {LIGHT_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              )}
              {(selected.type === "character" || selected.type === "path") && (
                <span className={styles.colors} role="group" aria-label="Element colour">
                  {COLORS.map((c) => (
                    <button key={c} type="button" className={cn(styles.swatch, selected.color === c && styles.swatchActive)} style={{ background: c }} aria-label={`Element colour ${c}`} onClick={() => patch(selected.id, { color: c } as Partial<Element>)} />
                  ))}
                </span>
              )}
              {hasRotation(selected) && (
                <>
                  <button type="button" onClick={() => replace(selected.id, (e) => rotateElement(e, -15))}>
                    ⟲ 15°
                  </button>
                  <button type="button" onClick={() => replace(selected.id, (e) => rotateElement(e, 15))}>
                    ⟳ 15°
                  </button>
                  <button type="button" onClick={() => replace(selected.id, (e) => rotateElement(e, 90))}>
                    Rotate 90°
                  </button>
                </>
              )}
              {selected.type === "furniture" && (
                <>
                  <button type="button" onClick={() => replace(selected.id, (e) => (e.type === "furniture" ? { ...e, w: clamp(Math.round(e.w * 1.2), 10, 800), h: clamp(Math.round(e.h * 1.2), 10, 800) } : e))}>
                    Larger
                  </button>
                  <button type="button" onClick={() => replace(selected.id, (e) => (e.type === "furniture" ? { ...e, w: clamp(Math.round(e.w / 1.2), 10, 800), h: clamp(Math.round(e.h / 1.2), 10, 800) } : e))}>
                    Smaller
                  </button>
                </>
              )}
              <button type="button" onClick={() => !full() && add(duplicateElement(selected))}>
                Duplicate
              </button>
              <button type="button" onClick={() => commit({ ...docRef.current, elements: [...docRef.current.elements.filter((e) => e.id !== selected.id), selected] })}>
                Bring to front
              </button>
              <button type="button" onClick={() => commit({ ...docRef.current, elements: [selected, ...docRef.current.elements.filter((e) => e.id !== selected.id)] })}>
                Send to back
              </button>
              <button type="button" onClick={deleteSelected}>
                Delete
              </button>
            </div>
          )}
          {editable && draft?.kind === "path" && (
            <div className={styles.selection}>
              <span>Click to add points.</span>
              <button type="button" onClick={() => finishPath(draft.points)} disabled={draft.points.length < 2}>
                Finish path
              </button>
              <button type="button" onClick={() => setDraft(null)}>
                Cancel
              </button>
            </div>
          )}

          <div ref={viewport} className={styles.viewport} data-testid="viewport">
            <svg
              ref={svgRef}
              className={styles.svg}
              width={PLAN_W * zoom}
              height={PLAN_H * zoom}
              viewBox={`0 0 ${PLAN_W} ${PLAN_H}`}
              role="img"
              aria-label="Floor plan"
              data-testid="plan"
              style={{ cursor, touchAction: "none" }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onDoubleClick={() => draft?.kind === "path" && finishPath(draft.points)}
            >
              <rect width={PLAN_W} height={PLAN_H} fill="#ffffff" />
              {showGrid && (
                <g pointerEvents="none">
                  <defs>
                    <pattern id="fp-grid" width={GRID} height={GRID} patternUnits="userSpaceOnUse">
                      <path d={`M ${GRID} 0 L 0 0 0 ${GRID}`} fill="none" stroke="#e3e6e8" strokeWidth={1} />
                    </pattern>
                  </defs>
                  <rect width={PLAN_W} height={PLAN_H} fill="url(#fp-grid)" />
                </g>
              )}
              {doc.elements.map((el) => {
                const b = elementBox(el);
                return (
                  <g key={el.id} data-el={el.type} data-el-id={el.id} onPointerDown={(e) => onElementDown(e, el)} style={{ cursor: tool === "select" && editable ? "move" : undefined }} pointerEvents={tool === "select" ? "all" : "none"}>
                    {/* Thin lines are picked along the line, not by their bounding box, so they never hide what lies under them. */}
                    {el.type === "wall" ? (
                      <line x1={el.x1} y1={el.y1} x2={el.x2} y2={el.y2} stroke="transparent" strokeWidth={26} />
                    ) : el.type === "path" ? (
                      <polyline points={el.points.map((p) => p.join(",")).join(" ")} fill="none" stroke="transparent" strokeWidth={26} />
                    ) : (
                      <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="transparent" />
                    )}
                    <g dangerouslySetInnerHTML={{ __html: elementSvg(el) }} />
                  </g>
                );
              })}
              {selected && (() => {
                const b = elementBox(selected);
                return <rect x={b.x - 6} y={b.y - 6} width={b.w + 12} height={b.h + 12} fill="none" stroke="#0f766e" strokeWidth={3} strokeDasharray="10 6" pointerEvents="none" />;
              })()}
              {draft?.kind === "wall" && <line x1={draft.from[0]} y1={draft.from[1]} x2={draft.to[0]} y2={draft.to[1]} stroke="#3b4148" strokeOpacity={0.6} strokeWidth={10} strokeLinecap="square" pointerEvents="none" />}
              {draft?.kind === "room" && <rect x={Math.min(draft.from[0], draft.to[0])} y={Math.min(draft.from[1], draft.to[1])} width={Math.abs(draft.to[0] - draft.from[0])} height={Math.abs(draft.to[1] - draft.from[1])} fill="#0f766e" fillOpacity={0.08} stroke="#0f766e" strokeDasharray="8 5" strokeWidth={2} pointerEvents="none" />}
              {draft?.kind === "path" && <polyline points={[...draft.points, draft.cursor].map((p) => p.join(",")).join(" ")} fill="none" stroke={pen} strokeWidth={4} strokeDasharray="12 8" pointerEvents="none" />}
            </svg>
          </div>
          <p className={styles.muted}>
            {TOOLS.find((t) => t.key === tool)?.hint}. Snap grid {SNAP} units.
          </p>
        </div>
      </div>
    </div>
  );
}
