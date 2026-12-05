"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Dialog } from "@/components/dialogs/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { uploadFile } from "@/modules/media/ui/upload-client";
import { BOARD_H, BOARD_W, MAX_ITEMS, NOTE_COLORS, SECTIONS, groupMembers, moveItems, newItemId, reorder, topZ, type BoardDoc, type Item } from "@/modules/moodboards/model";
import type { MoodboardView, Visibility } from "@/modules/moodboards/service";
import { ApiError, moodboardApi } from "./moodboard-api";
import styles from "./moodboard.module.css";

export type ShareCandidate = { userId: string; name: string; email: string };
type Props = { projectId: string; initial: MoodboardView; members: ShareCandidate[]; canEdit: boolean; archived: boolean };
type Status = "saved" | "dirty" | "saving" | "offline" | "conflict" | "error";

const SAVE_DELAY_MS = 800;
const mediaHref = (assetId: string) => `/api/media/${encodeURIComponent(assetId)}/download`;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const statusText: Record<Status, string> = { saved: "Saved", dirty: "Unsaved changes", saving: "Saving…", offline: "Offline. Will retry", conflict: "Not saved: conflict", error: "Could not save" };

type Drag = { id: string; mode: "move" | "resize"; x: number; y: number; base: BoardDoc; ids: Set<string>; item: Item };

export function MoodboardEditor({ projectId, initial, members, canEdit, archived }: Props) {
  const editable = canEdit && !archived;
  const api = useMemo(() => moodboardApi(projectId, initial.id), [projectId, initial.id]);
  const [doc, setDoc] = useState<BoardDoc>(initial.doc);
  const [title, setTitle] = useState(initial.title);
  const [status, setStatus] = useState<Status>("saved");
  const [message, setMessage] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0.5);
  const [busy, setBusy] = useState(false);
  const [undoCount, setUndoCount] = useState(0);
  const [redoCount, setRedoCount] = useState(0);
  const [pick, setPick] = useState("#0f766e");
  const [section, setSection] = useState<string>(SECTIONS[0]);
  const [shareOpen, setShareOpen] = useState(false);
  const [visibility, setVisibility] = useState<Visibility>(initial.visibility);
  const [sharedWith, setSharedWith] = useState<string[]>(initial.sharedWith);
  const [shareError, setShareError] = useState<string | null>(null);

  const docRef = useRef<BoardDoc>(initial.doc);
  const version = useRef(initial.version);
  const dirty = useRef(false);
  const saving = useRef(false);
  const conflict = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoStack = useRef<BoardDoc[]>([]);
  const redoStack = useRef<BoardDoc[]>([]);
  const drag = useRef<Drag | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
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
  const setLive = (next: BoardDoc) => {
    docRef.current = next;
    setDoc(next);
  };
  const pushUndo = (base: BoardDoc) => {
    undoStack.current.push(base);
    if (undoStack.current.length > 100) undoStack.current.shift();
    redoStack.current = [];
    setUndoCount(undoStack.current.length);
    setRedoCount(0);
  };
  const commit = (next: BoardDoc) => {
    if (!editable) return;
    pushUndo(docRef.current);
    setLive(next);
    markDirty();
  };
  const patchItem = (id: string, patch: Partial<Item>, live = false) => {
    if (!editable) return;
    const next = { ...docRef.current, items: docRef.current.items.map((i) => (i.id === id ? ({ ...i, ...patch } as Item) : i)) };
    if (live) {
      setLive(next);
      markDirty();
    } else commit(next);
  };
  const undo = () => {
    const prev = undoStack.current.pop();
    if (!prev || !editable) return;
    redoStack.current.push(docRef.current);
    setLive(prev);
    setUndoCount(undoStack.current.length);
    setRedoCount(redoStack.current.length);
    if (selectedId && !prev.items.some((i) => i.id === selectedId)) setSelectedId(null);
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

  const selected = doc.items.find((i) => i.id === selectedId) ?? null;
  const deleteSelected = () => {
    if (!selected) return;
    commit({ ...docRef.current, items: docRef.current.items.filter((i) => i.id !== selected.id) });
    setSelectedId(null);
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
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ---------------------------------------------------------------- adding things
  const centre = (w: number, h: number, n = 0): { x: number; y: number } => {
    const v = viewport.current;
    const cx = v ? (v.scrollLeft + v.clientWidth / 2) / zoom : BOARD_W / 2;
    const cy = v ? (v.scrollTop + v.clientHeight / 2) / zoom : BOARD_H / 2;
    return { x: clamp(cx - w / 2 + n * 36, 0, BOARD_W - w), y: clamp(cy - h / 2 + n * 36, 0, BOARD_H - h) };
  };
  const full = () => docRef.current.items.length >= MAX_ITEMS;
  const addItem = (item: Item) => {
    if (full()) {
      setMessage(`A moodboard can hold up to ${MAX_ITEMS} items.`);
      return;
    }
    commit({ ...docRef.current, items: [...docRef.current.items, item] });
    setSelectedId(item.id);
  };
  const addNote = () => {
    const p = centre(260, 180);
    addItem({ id: newItemId(), type: "note", ...p, w: 260, h: 180, z: topZ(docRef.current) + 1, text: "", color: NOTE_COLORS[0] });
  };
  const addSwatch = () => {
    const p = centre(180, 180);
    addItem({ id: newItemId(), type: "swatch", ...p, w: 180, h: 180, z: topZ(docRef.current) + 1, hex: pick.toLowerCase(), label: "" });
  };
  const addGroup = () => {
    const p = centre(900, 600);
    addItem({ id: newItemId(), type: "group", ...p, w: 900, h: 600, z: 0, title: section });
  };
  const addImages = async (files: File[]) => {
    setBusy(true);
    setMessage(null);
    try {
      let n = 0;
      for (const file of files) {
        if (full()) {
          setMessage(`A moodboard can hold up to ${MAX_ITEMS} items.`);
          break;
        }
        const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
          const url = URL.createObjectURL(file);
          const img = new Image();
          img.onload = () => {
            URL.revokeObjectURL(url);
            resolve({ w: img.naturalWidth, h: img.naturalHeight });
          };
          img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error(`${file.name} is not an image the browser can open.`));
          };
          img.src = url;
        });
        const media = await uploadFile(file, "media");
        const scale = Math.min(360 / dims.w, 360 / dims.h, 1);
        const w = Math.max(80, Math.round(dims.w * scale));
        const h = Math.max(80, Math.round(dims.h * scale));
        addItem({ id: newItemId(), type: "image", assetId: media.id, ...centre(w, h, n++), w, h, z: topZ(docRef.current) + 1, caption: "" });
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not add that image.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  // ---------------------------------------------------------------- dragging and resizing
  const startDrag = (e: React.PointerEvent, item: Item, mode: "move" | "resize") => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setSelectedId(item.id);
    if (!editable) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const ids = new Set([item.id]);
    if (item.type === "group" && mode === "move") for (const m of groupMembers(docRef.current, item.id)) ids.add(m.id);
    drag.current = { id: item.id, mode, x: e.clientX, y: e.clientY, base: docRef.current, ids, item };
  };
  const onDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.x) / zoom;
    const dy = (e.clientY - d.y) / zoom;
    if (d.mode === "move") {
      setLive(moveItems(d.base, d.ids, clamp(dx, -d.item.x, BOARD_W - d.item.w - d.item.x), clamp(dy, -d.item.y, BOARD_H - d.item.h - d.item.y)));
    } else {
      const w = clamp(d.item.w + dx, 60, BOARD_W - d.item.x);
      const h = d.item.type === "image" ? (w * d.item.h) / d.item.w : clamp(d.item.h + dy, 60, BOARD_H - d.item.y);
      setLive({ ...d.base, items: d.base.items.map((i) => (i.id === d.id ? { ...i, w: Math.round(w), h: Math.round(h) } : i)) });
    }
  };
  const endDrag = () => {
    const d = drag.current;
    drag.current = null;
    if (d && docRef.current !== d.base) {
      pushUndo(d.base);
      markDirty();
    }
  };

  // ---------------------------------------------------------------- panel edits (one undo step per focus)
  const beginEdit = () => pushUndo(docRef.current);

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
      await api.rename(next);
      setMessage(null);
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : "Could not rename.");
    }
  };

  const saveShare = async () => {
    setBusy(true);
    setShareError(null);
    try {
      const r = await api.share(visibility, sharedWith);
      setVisibility(r.visibility);
      setSharedWith(r.sharedWith);
      setShareOpen(false);
    } catch (e) {
      setShareError(e instanceof ApiError ? e.message : "Could not change sharing.");
    } finally {
      setBusy(false);
    }
  };

  const fit = () => {
    const v = viewport.current;
    if (v) setZoom(clamp(Math.min(v.clientWidth / BOARD_W, v.clientHeight / BOARD_H), 0.15, 1.5));
  };
  const sortedItems = [...doc.items].sort((a, b) => (a.type === "group" ? -1 : 0) - (b.type === "group" ? -1 : 0) || a.z - b.z);

  return (
    <div className={styles.editor}>
      {archived && <Banner tone="warning">This project is archived, so its moodboards are read-only.</Banner>}
      {!canEdit && !archived && <Banner>You can look at this moodboard but not change it.</Banner>}
      {status === "conflict" && (
        <Banner tone="error">
          Someone else changed this moodboard, so your latest edits were not saved.{" "}
          <button type="button" onClick={() => void reload()} disabled={busy}>
            Load their version
          </button>
        </Banner>
      )}
      {message && <Banner tone="error">{message}</Banner>}

      <div className={styles.topbar}>
        {editable ? (
          <input aria-label="Moodboard title" style={{ font: "inherit", fontWeight: 600, padding: "4px 8px", border: "1px solid var(--color-border)", borderRadius: 6 }} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} onBlur={() => void renameTitle(title)} />
        ) : (
          <strong>{title}</strong>
        )}
        <span className={cn(styles.status, (status === "error" || status === "conflict" || status === "offline") && styles.statusError)} role="status" data-testid="save-status">
          {statusText[status]}
        </span>
        <span className={styles.muted} data-testid="visibility">
          {visibility === "project" ? "Visible to the whole project" : `Shared with ${sharedWith.length} ${sharedWith.length === 1 ? "person" : "people"}`}
        </span>
        {initial.canShare && !archived && (
          <Button onClick={() => setShareOpen(true)} disabled={busy}>
            Share
          </Button>
        )}
      </div>

      <div className={styles.toolbar} role="toolbar" aria-label="Moodboard tools">
        {editable && (
          <>
            <button type="button" className={styles.toolBtn} onClick={() => fileRef.current?.click()} disabled={busy}>
              Add images
            </button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden aria-label="Image files" onChange={(e) => e.target.files?.length && void addImages([...e.target.files])} />
            <button type="button" className={styles.toolBtn} onClick={addNote}>
              Add note
            </button>
            <input type="color" className={styles.colorInput} value={pick} aria-label="Swatch colour" onChange={(e) => setPick(e.target.value)} />
            <button type="button" className={styles.toolBtn} onClick={addSwatch}>
              Add colour
            </button>
            <select aria-label="Group type" value={section} onChange={(e) => setSection(e.target.value)} style={{ font: "inherit", fontSize: "0.8125rem" }}>
              {SECTIONS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button type="button" className={styles.toolBtn} onClick={addGroup}>
              Add group
            </button>
            <span className={styles.sep} />
            <button type="button" className={styles.toolBtn} onClick={undo} disabled={undoCount === 0} aria-label="Undo">
              Undo
            </button>
            <button type="button" className={styles.toolBtn} onClick={redo} disabled={redoCount === 0} aria-label="Redo">
              Redo
            </button>
            <span className={styles.sep} />
          </>
        )}
        <button type="button" className={styles.toolBtn} onClick={() => setZoom((z) => clamp(z / 1.25, 0.15, 1.5))} aria-label="Zoom out">
          −
        </button>
        <button type="button" className={styles.toolBtn} onClick={fit} aria-label="Fit to screen" data-testid="zoom-level">
          {Math.round(zoom * 100)}%
        </button>
        <button type="button" className={styles.toolBtn} onClick={() => setZoom((z) => clamp(z * 1.25, 0.15, 1.5))} aria-label="Zoom in">
          +
        </button>
      </div>

      {editable && selected && (
        <div className={styles.selection} data-testid="selection">
          <strong>Selected {selected.type}</strong>
          {selected.type === "image" && (
            <label>
              Note on image{" "}
              <input type="text" maxLength={1000} value={selected.caption} aria-label="Image annotation" onFocus={beginEdit} onChange={(e) => patchItem(selected.id, { caption: e.target.value }, true)} />
            </label>
          )}
          {selected.type === "note" && (
            <>
              <textarea rows={2} maxLength={1000} value={selected.text} aria-label="Note text" onFocus={beginEdit} onChange={(e) => patchItem(selected.id, { text: e.target.value }, true)} />
              {NOTE_COLORS.map((c) => (
                <button key={c} type="button" className={cn(styles.noteSwatch, selected.color === c && styles.noteSwatchActive)} style={{ background: c }} aria-label={`Note colour ${c}`} onClick={() => patchItem(selected.id, { color: c })} />
              ))}
            </>
          )}
          {selected.type === "swatch" && (
            <>
              <input type="color" className={styles.colorInput} value={selected.hex} aria-label="Colour" onFocus={beginEdit} onChange={(e) => patchItem(selected.id, { hex: e.target.value.toLowerCase() }, true)} />
              <input type="text" maxLength={60} placeholder="Name (optional)" value={selected.label} aria-label="Colour name" onFocus={beginEdit} onChange={(e) => patchItem(selected.id, { label: e.target.value }, true)} />
            </>
          )}
          {selected.type === "group" && <input type="text" maxLength={80} value={selected.title} aria-label="Group title" onFocus={beginEdit} onChange={(e) => patchItem(selected.id, { title: e.target.value }, true)} />}
          {selected.type !== "group" && (
            <>
              <button type="button" onClick={() => commit(reorder(docRef.current, selected.id, true))}>
                Bring to front
              </button>
              <button type="button" onClick={() => commit(reorder(docRef.current, selected.id, false))}>
                Send to back
              </button>
            </>
          )}
          <button type="button" onClick={deleteSelected}>
            Delete
          </button>
        </div>
      )}

      <div ref={viewport} className={styles.viewport} data-testid="viewport">
        <div className={styles.sizer} style={{ width: BOARD_W * zoom, height: BOARD_H * zoom }}>
          <div
            className={styles.board}
            data-testid="board"
            style={{ width: BOARD_W, height: BOARD_H, transform: `scale(${zoom})` }}
            onPointerDown={() => setSelectedId(null)}
          >
            {sortedItems.map((i) => {
              const box = { left: i.x, top: i.y, width: i.w, height: i.h, zIndex: i.type === "group" ? 0 : i.z + 1 };
              const sel = i.id === selectedId;
              const handle = sel && editable && <div className={styles.handle} aria-label="Resize" data-testid="resize" onPointerDown={(e) => startDrag(e, i, "resize")} onPointerMove={onDrag} onPointerUp={endDrag} onPointerCancel={endDrag} />;
              const common = { "data-item": i.type, "data-item-id": i.id, onPointerDown: (e: React.PointerEvent) => startDrag(e, i, "move"), onPointerMove: onDrag, onPointerUp: endDrag, onPointerCancel: endDrag };
              switch (i.type) {
                case "image":
                  return (
                    <div key={i.id} className={cn(styles.item, styles.image, sel && styles.itemSelected)} style={box} {...common}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={mediaHref(i.assetId)} alt={i.caption || "Reference image"} draggable={false} />
                      {i.caption && <div className={styles.caption}>{i.caption}</div>}
                      {handle}
                    </div>
                  );
                case "note":
                  return (
                    <div key={i.id} className={cn(styles.item, styles.note, sel && styles.itemSelected)} style={{ ...box, background: i.color }} {...common}>
                      {i.text || <span className={styles.muted}>Empty note</span>}
                      {handle}
                    </div>
                  );
                case "swatch":
                  return (
                    <div key={i.id} className={cn(styles.item, styles.swatch, sel && styles.itemSelected)} style={box} {...common}>
                      <div className={styles.swatchColor} style={{ background: i.hex }} />
                      <div className={styles.swatchLabel}>
                        <span>{i.label}</span>
                        <span className={styles.muted}>{i.hex}</span>
                      </div>
                      {handle}
                    </div>
                  );
                case "group":
                  return (
                    <div key={i.id} className={cn(styles.item, styles.group, sel && styles.itemSelected)} style={box} data-item="group" data-item-id={i.id}>
                      <div className={styles.groupBar} onPointerDown={(e) => startDrag(e, i, "move")} onPointerMove={onDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
                        {i.title || "Group"}
                      </div>
                      {handle}
                    </div>
                  );
              }
            })}
          </div>
        </div>
      </div>

      <Dialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title="Share this moodboard"
        actions={
          <>
            <Button onClick={() => setShareOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => void saveShare()} loading={busy}>
              Save sharing
            </Button>
          </>
        }
      >
        {shareError && <Banner tone="error">{shareError}</Banner>}
        <label className={styles.radio}>
          <input type="radio" name="visibility" checked={visibility === "project"} onChange={() => setVisibility("project")} /> Everyone on this project
        </label>
        <label className={styles.radio}>
          <input type="radio" name="visibility" checked={visibility === "selected"} onChange={() => setVisibility("selected")} /> Only selected people (owners and administrators always see it)
        </label>
        {visibility === "selected" && (
          <div className={styles.members} role="group" aria-label="People">
            {members.map((m) => (
              <label key={m.userId}>
                <input type="checkbox" checked={sharedWith.includes(m.userId)} onChange={(e) => setSharedWith((s) => (e.target.checked ? [...s, m.userId] : s.filter((x) => x !== m.userId)))} /> {m.name} <span className={styles.muted}>{m.email}</span>
              </label>
            ))}
          </div>
        )}
      </Dialog>
    </div>
  );
}
