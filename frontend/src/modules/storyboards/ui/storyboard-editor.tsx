"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { uploadFile } from "@/modules/media/ui/upload-client";
import { History } from "@/modules/scripts/screenplay/editing";
import { PALETTE, WIDTHS, drawingToSvg, newShapeId, type DrawingDoc, type Shape } from "@/modules/drawing/model";
import { DrawingCanvas, clampView, fitView, zoomAt, type Tool, type View } from "../../drawing/ui/canvas";
import { download, drawingToPng, drawingToStandaloneSvg, mediaHref, safeFileName } from "../../drawing/ui/export";
import type { FrameView, SceneLink, StoryboardView } from "@/modules/storyboards/service";
import { SketchPanel } from "../../sketch/ui/sketch-panel";
import type { Availability } from "@/modules/sketch/provider";
import { ApiError, storyboardApi } from "./storyboard-api";
import styles from "./storyboard.module.css";

export type SceneOption = { scriptId: string; sceneBlockId: string; label: string };
type Props = { projectId: string; initial: StoryboardView; scenes: SceneOption[]; canEdit: boolean; archived: boolean; sketch: Availability };
type Status = "saved" | "dirty" | "saving" | "offline" | "conflict" | "error";

const SAVE_DELAY_MS = 1000;
const TOOLS: { key: Tool; label: string; hotkey: string }[] = [
  { key: "pen", label: "Pencil", hotkey: "p" },
  { key: "brush", label: "Brush", hotkey: "b" },
  { key: "eraser", label: "Eraser", hotkey: "e" },
  { key: "line", label: "Line", hotkey: "l" },
  { key: "arrow", label: "Arrow", hotkey: "a" },
  { key: "rect", label: "Rectangle", hotkey: "r" },
  { key: "ellipse", label: "Ellipse", hotkey: "o" },
  { key: "text", label: "Text", hotkey: "t" },
  { key: "move", label: "Move", hotkey: "v" },
  { key: "hand", label: "Pan", hotkey: "h" },
];

const sceneKey = (l: SceneLink) => (l ? `${l.scriptId}|${l.sceneBlockId}` : "");
const parseScene = (v: string): SceneLink => {
  const [scriptId, sceneBlockId] = v.split("|");
  return scriptId && sceneBlockId ? { scriptId, sceneBlockId } : null;
};

export function FrameThumb({ doc }: { doc: DrawingDoc }) {
  // The SVG comes from our own serializer: validated hex colours and numbers, escaped text, our own image URLs.
  const svg = useMemo(() => drawingToSvg(doc, (id) => mediaHref(id)), [doc]);
  return <div className={styles.thumb} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function StoryboardEditor({ projectId, initial, scenes, canEdit, archived, sketch }: Props) {
  const api = useMemo(() => storyboardApi(projectId, initial.id), [projectId, initial.id]);
  const [board, setBoard] = useState(initial);
  const [currentId, setCurrentId] = useState(initial.frames[0]?.id ?? "");
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState<string>(PALETTE[0]);
  const [width, setWidth] = useState<number>(4);
  const [fill, setFill] = useState(false);
  const [view, setView] = useState<View>(fitView);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("saved");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [conflictFrame, setConflictFrame] = useState<string | null>(null);
  const [undoState, setUndoState] = useState({ undo: false, redo: false });
  const [meta, setMeta] = useState<{ id: string; description: string; shotNote: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const boardRef = useRef(board);
  const versions = useRef(new Map(initial.frames.map((f) => [f.id, f.version])));
  const histories = useRef(new Map<string, History<Shape[]>>());
  const dirty = useRef(new Set<string>());
  const seq = useRef(new Map<string, number>());
  const saving = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const conflictRef = useRef<string | null>(null);
  const runSave = useRef<() => Promise<void>>(async () => {});

  const editable = canEdit && !archived;
  const frame = board.frames.find((f) => f.id === currentId) ?? board.frames[0];
  const seqOf = board.sequences.find((s) => s.id === frame?.sequenceId);
  const orderedFrames = useMemo(() => {
    const out: FrameView[] = [];
    for (const s of board.sequences) out.push(...board.frames.filter((f) => f.sequenceId === s.id).sort((a, b) => a.position - b.position));
    return out;
  }, [board]);
  const frameNumber = frame ? orderedFrames.findIndex((f) => f.id === frame.id) + 1 : 0;

  const history = (id: string, shapes: Shape[]) => {
    let h = histories.current.get(id);
    if (!h) {
      h = new History<Shape[]>(shapes);
      histories.current.set(id, h);
    }
    return h;
  };

  const syncHistory = (id: string) => {
    const hh = histories.current.get(id);
    setUndoState({ undo: !!hh && hh.canUndo, redo: !!hh && hh.canRedo });
  };

  const setBoardNow = useCallback((next: StoryboardView) => {
    boardRef.current = next;
    setBoard(next);
  }, []);

  // ---------------------------------------------------------------- saving drawings
  const save = useCallback(async () => {
    if (saving.current) return;
    const id = [...dirty.current].find((x) => x !== conflictRef.current);
    if (!id) return;
    const f = boardRef.current.frames.find((x) => x.id === id);
    if (!f) {
      dirty.current.delete(id);
      return;
    }
    saving.current = true;
    setStatus("saving");
    const mark = seq.current.get(id) ?? 0;
    try {
      const r = await api.saveDrawing(id, versions.current.get(id) ?? f.version, f.drawing);
      versions.current.set(id, r.version);
      if ((seq.current.get(id) ?? 0) === mark) dirty.current.delete(id);
      setMessage(null);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        conflictRef.current = id;
        setConflictFrame(id);
        setStatus("conflict");
        saving.current = false;
        return;
      }
      if (e instanceof ApiError && e.status > 0 && e.status < 500) {
        dirty.current.delete(id);
        setStatus("error");
        setMessage(e.message);
        saving.current = false;
        return;
      }
      setStatus("offline");
      saving.current = false;
      timer.current = setTimeout(() => void runSave.current(), 5000);
      return;
    }
    saving.current = false;
    const more = [...dirty.current].some((x) => x !== conflictRef.current);
    if (more) timer.current = setTimeout(() => void runSave.current(), 0);
    else setStatus(conflictRef.current ? "conflict" : "saved");
  }, [api]);

  useEffect(() => {
    runSave.current = save;
  }, [save]);

  const schedule = useCallback(() => {
    setStatus((s) => (s === "conflict" ? s : "dirty"));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void runSave.current(), SAVE_DELAY_MS);
  }, []);

  /** Save everything now (before switching frames, changing structure, or leaving the page). */
  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    for (let i = 0; i < 50 && [...dirty.current].some((x) => x !== conflictRef.current); i++) {
      if (saving.current) await new Promise((r) => setTimeout(r, 50));
      else await runSave.current();
    }
  }, []);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if ([...dirty.current].some((x) => x !== conflictRef.current)) {
        for (const id of dirty.current) {
          const f = boardRef.current.frames.find((x) => x.id === id);
          if (f && id !== conflictRef.current) void api.saveDrawing(id, versions.current.get(id) ?? f.version, f.drawing, true).catch(() => {});
        }
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const onHidden = () => document.visibilityState === "hidden" && void flush();
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("visibilitychange", onHidden);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [api, flush]);

  // ---------------------------------------------------------------- drawing changes
  const commit = (shapes: Shape[]) => {
    if (!frame || !editable) return;
    const next: StoryboardView = { ...boardRef.current, frames: boardRef.current.frames.map((f) => (f.id === frame.id ? { ...f, drawing: { ...f.drawing, shapes } } : f)) };
    history(frame.id, frame.drawing.shapes).push(shapes, false);
    seq.current.set(frame.id, (seq.current.get(frame.id) ?? 0) + 1);
    dirty.current.add(frame.id);
    setBoardNow(next);
    schedule();
    syncHistory(frame.id);
  };

  const applyShapes = (shapes: Shape[]) => {
    if (!frame) return;
    seq.current.set(frame.id, (seq.current.get(frame.id) ?? 0) + 1);
    dirty.current.add(frame.id);
    setBoardNow({ ...boardRef.current, frames: boardRef.current.frames.map((f) => (f.id === frame.id ? { ...f, drawing: { ...f.drawing, shapes } } : f)) });
    setSelectedId(null);
    schedule();
  };
  const undo = () => {
    if (!frame || !editable) return;
    const s = history(frame.id, frame.drawing.shapes).undo();
    if (s) applyShapes(s);
    syncHistory(frame.id);
  };
  const redo = () => {
    if (!frame || !editable) return;
    const s = history(frame.id, frame.drawing.shapes).redo();
    if (s) applyShapes(s);
    syncHistory(frame.id);
  };
  const canUndo = undoState.undo;
  const canRedo = undoState.redo;

  const deleteSelected = () => {
    if (!frame || !selectedId) return;
    commit(frame.drawing.shapes.filter((s) => s.id !== selectedId));
    setSelectedId(null);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (t?.closest?.("input, textarea, select, [contenteditable], [role=dialog]")) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    } else if (mod && e.key.toLowerCase() === "y") {
      e.preventDefault();
      redo();
    } else if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
      e.preventDefault();
      deleteSelected();
    } else if (!mod && !e.altKey) {
      const t2 = TOOLS.find((x) => x.hotkey === e.key.toLowerCase());
      if (t2 && (editable || t2.key === "hand")) setTool(t2.key);
    }
  };

  // Document-level so shortcuts keep working after a toolbar button is disabled and drops focus.
  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // ---------------------------------------------------------------- structure
  const run = async (fn: () => Promise<unknown>, after?: (fresh: StoryboardView) => void) => {
    setBusy(true);
    setMessage(null);
    try {
      await flush();
      await fn();
      const fresh = await api.get();
      keepLocalDrawings(fresh);
      setBoardNow(fresh);
      after?.(fresh);
    } catch (e) {
      setStatus("error");
      setMessage(e instanceof ApiError ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  /** After a structural change the server's copy is fresh; adopt its versions. */
  const keepLocalDrawings = (fresh: StoryboardView) => {
    versions.current = new Map(fresh.frames.map((f) => [f.id, f.version]));
    for (const id of [...histories.current.keys()]) if (!fresh.frames.some((f) => f.id === id)) histories.current.delete(id);
  };

  const selectFrame = async (id: string) => {
    if (id === currentId) return;
    await flush();
    setCurrentId(id);
    setSelectedId(null);
    setView(fitView);
    setMeta(null);
    syncHistory(id);
  };

  const addFrame = () => frame && run(() => api.addFrame(frame.sequenceId, frame.id), () => undefined).then(() => selectNewest());
  const selectNewest = () => {
    const f = boardRef.current.frames;
    const cur = f.find((x) => x.id === currentId);
    if (!cur) return;
    const sibs = f.filter((x) => x.sequenceId === cur.sequenceId).sort((a, b) => a.position - b.position);
    const idx = sibs.findIndex((x) => x.id === cur.id);
    if (sibs[idx + 1]) setCurrentId(sibs[idx + 1].id);
  };
  const dupFrame = () => frame && run(() => api.duplicateFrame(frame.id), (fresh) => {
    const sibs = fresh.frames.filter((x) => x.sequenceId === frame.sequenceId).sort((a, b) => a.position - b.position);
    const idx = sibs.findIndex((x) => x.id === frame.id);
    if (sibs[idx + 1]) setCurrentId(sibs[idx + 1].id);
  });
  const delFrame = () => {
    if (!frame || !window.confirm("Delete this frame and its drawing?")) return;
    const i = orderedFrames.findIndex((f) => f.id === frame.id);
    const next = orderedFrames[i + 1] ?? orderedFrames[i - 1];
    dirty.current.delete(frame.id);
    void run(() => api.deleteFrame(frame.id), () => next && setCurrentId(next.id));
  };
  const addSequence = () => run(() => api.addSequence({}), (fresh) => {
    const last = fresh.sequences[fresh.sequences.length - 1];
    const f = fresh.frames.find((x) => x.sequenceId === last.id);
    if (f) setCurrentId(f.id);
  });
  const moveFrame = (dir: -1 | 1) => {
    if (!frame) return;
    const seqs = board.sequences.map((s) => ({ id: s.id, frameIds: board.frames.filter((f) => f.sequenceId === s.id).sort((a, b) => a.position - b.position).map((f) => f.id) }));
    const si = seqs.findIndex((s) => s.id === frame.sequenceId);
    const fi = seqs[si].frameIds.indexOf(frame.id);
    const tfi = fi + dir;
    if (tfi >= 0 && tfi < seqs[si].frameIds.length) {
      const ids = seqs[si].frameIds;
      [ids[fi], ids[tfi]] = [ids[tfi], ids[fi]];
    } else if (seqs[si + dir]) {
      seqs[si].frameIds.splice(fi, 1);
      if (dir === 1) seqs[si + 1].frameIds.unshift(frame.id);
      else seqs[si - 1].frameIds.push(frame.id);
    } else return;
    void run(() => api.reorder(seqs));
  };
  const moveSequence = (id: string, dir: -1 | 1) => {
    const seqs = board.sequences.map((s) => ({ id: s.id, frameIds: board.frames.filter((f) => f.sequenceId === s.id).sort((a, b) => a.position - b.position).map((f) => f.id) }));
    const i = seqs.findIndex((s) => s.id === id);
    if (!seqs[i + dir]) return;
    [seqs[i], seqs[i + dir]] = [seqs[i + dir], seqs[i]];
    void run(() => api.reorder(seqs));
  };

  const saveMeta = (patch: { description?: string | null; shotNote?: string | null }) => frame && run(() => api.updateFrame(frame.id, patch)).then(() => setMeta(null));
  const loadFrame = async (id: string) => {
    setBusy(true);
    try {
      const fresh = await api.get();
      keepLocalDrawings(fresh);
      histories.current.delete(id);
      dirty.current.delete(id);
      conflictRef.current = null;
      setConflictFrame(null);
      setBoardNow(fresh);
      setStatus("saved");
      setMessage(null);
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : "Could not reload.");
    } finally {
      setBusy(false);
    }
  };

  // ---------------------------------------------------------------- images and export
  const addImage = async (file: File) => {
    if (!frame) return;
    setBusy(true);
    setMessage(null);
    try {
      const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(url);
          resolve({ w: img.naturalWidth, h: img.naturalHeight });
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error("That file is not an image the browser can open."));
        };
        img.src = url;
      });
      const media = await uploadFile(file, "media");
      const d = frame.drawing;
      const scale = Math.min((d.width * 0.5) / dims.w, (d.height * 0.5) / dims.h, 1);
      const w = dims.w * scale;
      const hgt = dims.h * scale;
      commit([...d.shapes, { id: newShapeId(), type: "image", assetId: media.id, x: (d.width - w) / 2, y: (d.height - hgt) / 2, w, h: hgt, opacity: 1 }]);
      setTool("move");
    } catch (e) {
      setStatus("error");
      setMessage(e instanceof Error ? e.message : "Could not add that image.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const selectedShape = frame?.drawing.shapes.find((s) => s.id === selectedId);
  const resizeSelected = (factor: number) => {
    if (!frame || !selectedShape || selectedShape.type !== "image") return;
    const s = selectedShape;
    const cx = s.x + s.w / 2;
    const cy = s.y + s.h / 2;
    const w = s.w * factor;
    const hh = s.h * factor;
    commit(frame.drawing.shapes.map((x) => (x.id === s.id ? { ...s, x: cx - w / 2, y: cy - hh / 2, w, h: hh } : x)));
  };
  const setOpacity = (o: number) => {
    if (!frame || !selectedShape || selectedShape.type !== "image") return;
    const s = selectedShape;
    commit(frame.drawing.shapes.map((x) => (x.id === s.id ? { ...s, opacity: o } : x)));
  };
  const reorderSelected = (toFront: boolean) => {
    if (!frame || !selectedShape) return;
    const rest = frame.drawing.shapes.filter((s) => s.id !== selectedShape.id);
    commit(toFront ? [...rest, selectedShape] : [selectedShape, ...rest]);
  };

  const exportPng = async () => {
    if (!frame) return;
    setBusy(true);
    try {
      download(await drawingToPng(frame.drawing), `${safeFileName(board.title)}-frame-${frameNumber}.png`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Export failed.");
    } finally {
      setBusy(false);
    }
  };
  const exportSvg = async () => {
    if (!frame) return;
    setBusy(true);
    try {
      download(new Blob([await drawingToStandaloneSvg(frame.drawing)], { type: "image/svg+xml" }), `${safeFileName(board.title)}-frame-${frameNumber}.svg`);
    } finally {
      setBusy(false);
    }
  };

  const statusText: Record<Status, string> = { saved: "Saved", dirty: "Unsaved changes", saving: "Saving…", offline: "Offline. Will retry", conflict: "Not saved: conflict", error: message ?? "Could not save" };
  if (!frame) return <p>This storyboard has no frames.</p>;

  const metaFor = meta?.id === frame.id ? meta : { id: frame.id, description: frame.description ?? "", shotNote: frame.shotNote ?? "" };

  return (
    <div className={styles.editor}>
      {archived && <Banner tone="warning">This project is archived, so its storyboards are read-only.</Banner>}
      {!canEdit && !archived && <Banner>You can look at this storyboard but not change it.</Banner>}
      {conflictFrame && (
        <Banner tone="error" action={<Button onClick={() => loadFrame(conflictFrame)}>Reload</Button>}>
          Someone else changed a frame you were editing, so your latest changes were not saved. Reload to continue from their version.
        </Banner>
      )}
      {message && status === "error" && !conflictFrame && <Banner tone="error">{message}</Banner>}

      <div className={styles.layout}>
        <nav className={styles.strip} aria-label="Frames">
          {board.sequences.map((s, si) => {
            const frames = board.frames.filter((f) => f.sequenceId === s.id).sort((a, b) => a.position - b.position);
            return (
              <section key={s.id} className={styles.sequence} aria-label={s.title}>
                <header className={styles.seqHead}>
                  <SequenceTitle title={s.title} editable={editable} onRename={(t) => run(() => api.updateSequence(s.id, { title: t }))} />
                  {editable && (
                    <span className={styles.seqActions}>
                      <button type="button" aria-label={`Move ${s.title} up`} disabled={si === 0 || busy} onClick={() => moveSequence(s.id, -1)}>
                        ↑
                      </button>
                      <button type="button" aria-label={`Move ${s.title} down`} disabled={si === board.sequences.length - 1 || busy} onClick={() => moveSequence(s.id, 1)}>
                        ↓
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${s.title}`}
                        disabled={board.sequences.length <= 1 || busy}
                        onClick={() => window.confirm(`Delete "${s.title}" and all its frames?`) && void run(() => api.deleteSequence(s.id), (fresh) => fresh.frames[0] && setCurrentId(fresh.frames.some((f) => f.id === currentId) ? currentId : fresh.frames[0].id))}
                      >
                        ×
                      </button>
                    </span>
                  )}
                </header>
                <ol className={styles.frames}>
                  {frames.map((f) => {
                    const n = orderedFrames.findIndex((x) => x.id === f.id) + 1;
                    return (
                      <li key={f.id}>
                        <button type="button" className={cn(styles.frameBtn, f.id === frame.id && styles.frameActive)} aria-current={f.id === frame.id ? "true" : undefined} aria-label={`Frame ${n}`} onClick={() => void selectFrame(f.id)}>
                          <FrameThumb doc={f.drawing} />
                          <span className={styles.frameNum}>{n}</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}
          {editable && (
            <Button onClick={addSequence} disabled={busy}>
              Add sequence
            </Button>
          )}
        </nav>

        <div className={styles.main}>
          <div className={styles.topbar}>
            <h2 className={styles.frameTitle} data-testid="frame-title">
              Frame {frameNumber} of {orderedFrames.length}
              <span className={styles.muted}> · {seqOf?.title}</span>
            </h2>
            <span className={cn(styles.status, (status === "error" || status === "conflict" || status === "offline") && styles.statusError)} role="status" data-testid="save-status">
              {statusText[status]}
            </span>
            <div className={styles.frameTools}>
              {editable && (
                <>
                  <Button onClick={addFrame} disabled={busy}>
                    Add frame
                  </Button>
                  <Button onClick={dupFrame} disabled={busy}>
                    Duplicate
                  </Button>
                  <Button onClick={() => moveFrame(-1)} disabled={busy} aria-label="Move frame earlier">
                    ← Earlier
                  </Button>
                  <Button onClick={() => moveFrame(1)} disabled={busy} aria-label="Move frame later">
                    Later →
                  </Button>
                  <Button onClick={delFrame} disabled={busy}>
                    Delete frame
                  </Button>
                </>
              )}
              <Button onClick={exportPng} disabled={busy}>
                Export PNG
              </Button>
              <Button onClick={exportSvg} disabled={busy}>
                Export SVG
              </Button>
              <a className={styles.linkBtn} href={`/projects/${projectId}/storyboards/${board.id}/print`} target="_blank" rel="noreferrer">
                Print or save as PDF
              </a>
            </div>
          </div>

          <div className={styles.toolbar} role="toolbar" aria-label="Drawing tools">
            {TOOLS.map((t) => (
              <button key={t.key} type="button" className={cn(styles.toolBtn, tool === t.key && styles.toolActive)} aria-pressed={tool === t.key} disabled={!editable && t.key !== "hand"} title={`${t.label} (${t.hotkey.toUpperCase()})`} onClick={() => setTool(t.key)}>
                {t.label}
              </button>
            ))}
            <span className={styles.sep} />
            <div className={styles.palette} role="group" aria-label="Colour">
              {PALETTE.map((c) => (
                <button key={c} type="button" className={cn(styles.swatch, color === c && styles.swatchActive)} style={{ background: c }} aria-label={`Colour ${c}`} aria-pressed={color === c} disabled={!editable} onClick={() => setColor(c)} />
              ))}
            </div>
            <div role="group" aria-label="Stroke width" className={styles.widths}>
              {WIDTHS.map((w) => (
                <button key={w} type="button" className={cn(styles.toolBtn, width === w && styles.toolActive)} aria-pressed={width === w} aria-label={`Width ${w}`} disabled={!editable} onClick={() => setWidth(w)}>
                  <span className={styles.dot} style={{ width: w + 2, height: w + 2 }} />
                </button>
              ))}
            </div>
            <label className={styles.check}>
              <input type="checkbox" checked={fill} disabled={!editable} onChange={(e) => setFill(e.target.checked)} /> Fill shapes
            </label>
            <span className={styles.sep} />
            <button type="button" className={styles.toolBtn} onClick={undo} disabled={!editable || !canUndo} aria-label="Undo" title="Undo (Ctrl+Z)">
              Undo
            </button>
            <button type="button" className={styles.toolBtn} onClick={redo} disabled={!editable || !canRedo} aria-label="Redo" title="Redo (Ctrl+Y)">
              Redo
            </button>
            <span className={styles.sep} />
            <button type="button" className={styles.toolBtn} onClick={() => setView((v) => zoomAt(v, frame.drawing, 1.4, [v.vx + frame.drawing.width / v.zoom / 2, v.vy + frame.drawing.height / v.zoom / 2]))} aria-label="Zoom in">
              +
            </button>
            <button type="button" className={styles.toolBtn} onClick={() => setView((v) => zoomAt(v, frame.drawing, 1 / 1.4, [v.vx + frame.drawing.width / v.zoom / 2, v.vy + frame.drawing.height / v.zoom / 2]))} aria-label="Zoom out">
              −
            </button>
            <button type="button" className={styles.toolBtn} onClick={() => setView(fitView)} aria-label="Fit to screen" data-testid="zoom-level">
              {Math.round(view.zoom * 100)}%
            </button>
            {editable && (
              <>
                <span className={styles.sep} />
                <button type="button" className={styles.toolBtn} onClick={() => fileRef.current?.click()} disabled={busy}>
                  Add reference image
                </button>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden aria-label="Reference image file" onChange={(e) => e.target.files?.[0] && void addImage(e.target.files[0])} />
              </>
            )}
          </div>

          {editable && selectedShape && (
            <div className={styles.selection} data-testid="selection">
              <strong>Selected {selectedShape.type}</strong>
              {selectedShape.type === "image" && (
                <>
                  <button type="button" onClick={() => resizeSelected(1 / 1.15)}>
                    Smaller
                  </button>
                  <button type="button" onClick={() => resizeSelected(1.15)}>
                    Larger
                  </button>
                  <label>
                    Opacity{" "}
                    <input type="range" min={0.1} max={1} step={0.05} value={selectedShape.opacity} onChange={(e) => setOpacity(Number(e.target.value))} />
                  </label>
                </>
              )}
              <button type="button" onClick={() => reorderSelected(true)}>
                Bring to front
              </button>
              <button type="button" onClick={() => reorderSelected(false)}>
                Send to back
              </button>
              <button type="button" onClick={deleteSelected}>
                Delete
              </button>
            </div>
          )}

          <DrawingCanvas
            doc={frame.drawing}
            editable={editable}
            tool={tool}
            color={color}
            width={width}
            fill={fill}
            view={view}
            onView={(v) => setView(clampView(v, frame.drawing))}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onCommit={commit}
            imageHref={mediaHref}
          />

          <div className={styles.details}>
            <Field label="Shot description">
              <Textarea
                rows={3}
                maxLength={2000}
                disabled={!editable}
                value={metaFor.description}
                onChange={(e) => setMeta({ ...metaFor, description: e.target.value })}
                onBlur={() => meta?.id === frame.id && meta.description.trim() !== (frame.description ?? "") && void saveMeta({ description: meta.description.trim() || null })}
              />
            </Field>
            <Field label="Camera and notes">
              <Textarea
                rows={3}
                maxLength={2000}
                disabled={!editable}
                value={metaFor.shotNote}
                onChange={(e) => setMeta({ ...metaFor, shotNote: e.target.value })}
                onBlur={() => meta?.id === frame.id && meta.shotNote.trim() !== (frame.shotNote ?? "") && void saveMeta({ shotNote: meta.shotNote.trim() || null })}
              />
            </Field>
            <Field label="Linked scene" hint={scenes.length === 0 ? "Write a screenplay with scene headings to link frames to scenes." : undefined}>
              <Select value={sceneKey(frame.scene)} disabled={!editable || scenes.length === 0} onChange={(e) => {
                  const scene = parseScene(e.target.value);
                  void run(() => api.updateFrame(frame.id, { scene }));
                }}>
                <option value="">Not linked</option>
                {scenes.map((s) => (
                  <option key={sceneKey(s)} value={sceneKey(s)}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          {editable && (
            <SketchPanel key={frame.id} projectId={projectId} storyboardId={board.id} frameId={frame.id} availability={sketch} beforeAccept={flush} onAccepted={() => loadFrame(frame.id)} />
          )}
        </div>
      </div>
    </div>
  );
}

function SequenceTitle({ title, editable, onRename }: { title: string; editable: boolean; onRename: (t: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (!editable) return <strong>{title}</strong>;
  return (
    <Input
      aria-label={`Sequence title ${title}`}
      className={styles.seqTitle}
      value={draft ?? title}
      maxLength={120}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null && draft.trim() && draft.trim() !== title) onRename(draft.trim());
        setDraft(null);
      }}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}
