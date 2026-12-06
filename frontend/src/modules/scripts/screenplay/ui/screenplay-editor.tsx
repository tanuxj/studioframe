"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Ellipsis, FileText, Hash, History as HistoryIcon, Maximize2, Minimize2, Lock, PanelLeftOpen, PanelRight, Printer, Redo2, Save, Search, Undo2, Unlock, Upload } from "lucide-react";
import { Banner } from "@/components/feedback/banner";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import type { ScriptView } from "@/modules/scripts/service";
import {
  applyTyping, cycleBlockType, findAll, History, replaceAll, insertPageBreak, mergeWithNext, mergeWithPrevious, pasteLines, setBlockType, splitBlock, type EditResult, type Focus,
} from "@/modules/scripts/screenplay/editing";
import { ELEMENT_LABELS, ELEMENT_TYPES, TITLE_PAGE_KEYS, validateScreenplay, type Block, type ElementType, type ScreenplayDoc, type TitlePage } from "@/modules/scripts/screenplay/model";
import { addCharacterCue, addScene, assignSceneNumbers, characterScenes, clearSceneNumbers, extractCharacters, extractScenes, moveScene, normalizeCue, renameCharacter, sceneCharacters, speakerAt, suggestCharacters } from "@/modules/scripts/screenplay/outline";
import { paginate } from "@/modules/scripts/screenplay/paginate";
import { caretOnEdgeLine, getCaretOffset, isSelectionCollapsed, setCaretOffset } from "./dom";
import { HistoryDialog } from "./history-dialog";
import { Navigator } from "./navigator";
import { useToast } from "@/components/feedback/toast";
import { ImportIntoDialog } from "./import-into-dialog";
import { ContextPanel } from "./context-panel";
import { Menu, menuLabel, menuSeparator } from "@/components/ui/menu";
import { IconButton } from "@/components/ui/icon-button";
import { CollabPanel, type CollabAccess } from "@/modules/collab/ui/collab-panel";
import { BlockView, PageMark, pageMarks, TitlePageView } from "./page-view";
import { ApiError, scriptApi } from "./script-api";
import styles from "./screenplay.module.css";

type Status = "saved" | "dirty" | "saving" | "offline" | "conflict" | "error";
const SAVE_DELAY_MS = 1500;
const RETRY_MS = 5000;
const COALESCE_MS = 1000;

const TITLE_LABELS: Record<(typeof TITLE_PAGE_KEYS)[number], string> = { title: "Title", credit: "Credit", author: "Written by", source: "Based on", draftDate: "Draft date", contact: "Contact" };
const SHORTCUT_TYPES: Record<string, ElementType> = { "1": "scene_heading", "2": "action", "3": "character", "4": "parenthetical", "5": "dialogue", "6": "transition" };

function computeDerived(doc: ScreenplayDoc) {
  const pag = paginate(doc);
  return { pag, scenes: extractScenes(doc), characters: extractCharacters(doc), pageOf: new Map(pag.blocks.map((b) => [b.id, b.startPage])) };
}

type Props = {
  projectId: string;
  scriptId: string;
  initial: { title: string; version: number; locked: boolean; doc: ScreenplayDoc };
  canEdit: boolean;
  canLock: boolean;
  archived: boolean;
  collab: CollabAccess | null;
};

export function ScreenplayEditor({ projectId, scriptId, initial, canEdit, canLock, archived, collab }: Props) {
  const [blocks, setBlocks] = useState<Block[]>(initial.doc.blocks);
  const [titlePage, setTitlePage] = useState<TitlePage>(initial.doc.titlePage);
  const [title, setTitle] = useState(initial.title);
  const [locked, setLocked] = useState(initial.locked);
  const [status, setStatus] = useState<Status>("saved");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [epoch, setEpoch] = useState(0); // bumping remounts the page (undo, redo, restore, reload)
  const [focusTick, setFocusTick] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [versionOpen, setVersionOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [versionLabel, setVersionLabel] = useState("");
  const [versionBusy, setVersionBusy] = useState(false);
  const [derived, setDerived] = useState(() => computeDerived(initial.doc));
  const [historyKey, setHistoryKey] = useState(0);
  const [sceneNumbers, setSceneNumbers] = useState(!!initial.doc.settings?.sceneNumbers);
  const [navTab, setNavTab] = useState<"scenes" | "characters">("scenes");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [findOpen, setFindOpen] = useState(false);
  const [findText, setFindText] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [findPos, setFindPos] = useState(0);
  const [findNote, setFindNote] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameTo, setRenameTo] = useState("");
  const [navOpen, setNavOpen] = useState(true);
  const [focusMode, setFocusMode] = useState(false);
  const toast = useToast();
  const [charNotes, setCharNotes] = useState<Record<string, string> | null>(null);
  const loadCharNotes = async () => {
    try {
      const res = await fetch(`/api/projects/${projectId}/character-notes`, { headers: { accept: "application/json" } });
      const body = (await res.json().catch(() => null)) as { data?: Record<string, string> } | null;
      setCharNotes(res.ok && body?.data ? body.data : {});
    } catch {
      setCharNotes({});
    }
  };
  const saveCharNote = async (name: string, notes: string) => {
    try {
      const res = await fetch(`/api/projects/${projectId}/character-notes`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, notes }) });
      const body = (await res.json().catch(() => null)) as { data?: { name: string; notes: string }; error?: { message?: string } } | null;
      if (!res.ok || !body?.data) throw new Error(body?.error?.message ?? "The note could not be saved.");
      const saved = body.data;
      setCharNotes((all) => {
        const next = { ...(all ?? {}) };
        if (saved.notes) next[saved.name] = saved.notes;
        else delete next[saved.name];
        return next;
      });
      toast.show(saved.notes ? "Note saved." : "Note removed.");
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "The note could not be saved.", "error");
    }
  };
  const [sceneQuery, setSceneQuery] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const [titleOpen, setTitleOpen] = useState(false);

  const blocksRef = useRef(blocks);
  const sceneNumbersRef = useRef(sceneNumbers);
  const titlePageRef = useRef(titlePage);
  const titleRef = useRef(title);
  const versionRef = useRef(initial.version);
  const dirtyRef = useRef(false);
  const dirtySeq = useRef(0);
  const savingRef = useRef(false);
  const pendingSaveRef = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const derivedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingFocus = useRef<Focus | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const history = useRef(new History<Block[]>(initial.doc.blocks));
  const lastEdit = useRef<{ id: string; at: number } | null>(null);
  const conflictRef = useRef(false);
  const saveRef = useRef<(opts?: { manual?: boolean; label?: string; keepalive?: boolean }) => Promise<boolean>>(async () => true);

  const editable = canEdit && !locked && !archived && !conflict;

  // ---------------------------------------------------------------- derived layout (pages, scenes), debounced
  const scheduleDerived = useCallback(() => {
    if (derivedTimer.current) clearTimeout(derivedTimer.current);
    derivedTimer.current = setTimeout(() => {
      setBlocks(blocksRef.current); // let React catch up with what was typed
      const d = computeDerived({ titlePage: titlePageRef.current, blocks: blocksRef.current });
      setDerived(d);
    }, 250);
  }, []);

  // ---------------------------------------------------------------- saving
  const doSave = useCallback(
    async (opts: { manual?: boolean; label?: string; keepalive?: boolean } = {}): Promise<boolean> => {
      if (conflictRef.current) return false;
      if (savingRef.current) {
        pendingSaveRef.current = true;
        return false;
      }
      if (!dirtyRef.current && !opts.manual) return true;
      savingRef.current = true;
      setStatus("saving");
      const seq = dirtySeq.current;
      const content = { titlePage: titlePageRef.current, blocks: blocksRef.current, settings: sceneNumbersRef.current ? { sceneNumbers: true } : undefined };
      let ok = false;
      try {
        const r = await scriptApi.save(scriptId, { baseVersion: versionRef.current, title: titleRef.current, content, manual: opts.manual, label: opts.label }, opts.keepalive);
        versionRef.current = r.version;
        if (dirtySeq.current === seq) {
          dirtyRef.current = false;
          setStatus("saved");
          setStatusMessage(null);
        } else pendingSaveRef.current = true;
        ok = true;
      } catch (e) {
        if (e instanceof ApiError && e.status === 409 && e.code === "conflict" && /someone else/i.test(e.message)) {
          conflictRef.current = true;
          setConflict(true);
          setStatus("conflict");
        } else if (e instanceof ApiError && e.status === 409) {
          setStatus("error");
          setStatusMessage(e.message);
        } else if (e instanceof ApiError && e.status > 0 && e.status < 500) {
          setStatus("error");
          setStatusMessage(e.message);
        } else {
          setStatus("offline");
          pendingSaveRef.current = true;
        }
      } finally {
        savingRef.current = false;
        if (pendingSaveRef.current && !conflictRef.current) {
          pendingSaveRef.current = false;
          if (saveTimer.current) clearTimeout(saveTimer.current);
          saveTimer.current = setTimeout(() => void saveRef.current(), dirtySeq.current !== seq || !ok ? (ok ? 0 : RETRY_MS) : SAVE_DELAY_MS);
        }
      }
      return ok;
    },
    [scriptId],
  );

  // Focus mode: the app sidebar, header and project navigation step aside (see globals.css). Escape or the button brings them back.
  useEffect(() => {
    if (!focusMode) return;
    document.documentElement.dataset.focus = "true";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open], [role=menu]")) setFocusMode(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      delete document.documentElement.dataset.focus;
      window.removeEventListener("keydown", onKey);
    };
  }, [focusMode]);

  useEffect(() => {
    saveRef.current = doSave;
  }, [doSave]);

  const markDirty = useCallback(() => {
    dirtyRef.current = true;
    dirtySeq.current++;
    setStatus((s) => (s === "conflict" || s === "saving" ? s : "dirty"));
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void doSave(), SAVE_DELAY_MS);
  }, [doSave]);

  useEffect(() => {
    const flush = () => {
      if (dirtyRef.current && !conflictRef.current) void doSave({ keepalive: true });
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current && !conflictRef.current) {
        flush();
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const onHidden = () => document.visibilityState === "hidden" && flush();
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("visibilitychange", onHidden);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (derivedTimer.current) clearTimeout(derivedTimer.current);
    };
  }, [doSave]);

  // Fit the page to the work area by scaling it uniformly (page geometry and line breaks stay exact).
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const fit = () => setZoom(Math.min(1, Math.max(0.4, (el.clientWidth - 4) / 816)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ---------------------------------------------------------------- applying edits
  const apply = useCallback(
    (res: EditResult, coalesce = false) => {
      blocksRef.current = res.blocks;
      history.current.push(res.blocks, coalesce);
      pendingFocus.current = res.focus;
      setBlocks(res.blocks);
      setFocusTick((t) => t + 1);
      markDirty();
      scheduleDerived();
    },
    [markDirty, scheduleDerived],
  );

  useLayoutEffect(() => {
    const f = pendingFocus.current;
    if (!f) return;
    pendingFocus.current = null;
    const el = sheetRef.current?.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(f.id)}"]`);
    if (el) setCaretOffset(el, f.offset);
  }, [blocks, focusTick, epoch]);

  const replaceWhole = useCallback(
    (nextBlocks: Block[], focusId?: string) => {
      blocksRef.current = nextBlocks;
      pendingFocus.current = nextBlocks.length ? { id: focusId && nextBlocks.some((b) => b.id === focusId) ? focusId : nextBlocks[0].id, offset: 0 } : null;
      setBlocks(nextBlocks);
      setEpoch((n) => n + 1);
      markDirty();
      scheduleDerived();
    },
    [markDirty, scheduleDerived],
  );

  const undo = useCallback(() => {
    const snap = history.current.undo();
    if (snap) replaceWhole(snap, activeId ?? undefined);
  }, [replaceWhole, activeId]);
  const redo = useCallback(() => {
    const snap = history.current.redo();
    if (snap) replaceWhole(snap, activeId ?? undefined);
  }, [replaceWhole, activeId]);

  /** Known characters matching what is typed in cue block `id`, read live from the model (not the debounced list). */
  const suggestFor = (id: string): string[] => {
    const cur = blocksRef.current.find((b) => b.id === id);
    if (cur?.type !== "character") return [];
    const others = blocksRef.current.filter((b) => b.id !== id);
    return suggestCharacters(extractCharacters({ titlePage: {}, blocks: others }), cur.text);
  };

  // ---------------------------------------------------------------- DOM events
  const blockOf = (t: EventTarget | null): HTMLElement | null => (t instanceof HTMLElement ? t.closest<HTMLElement>("[data-block-id]") : null);

  const onInput = (e: React.FormEvent<HTMLDivElement>) => {
    if (!editable) return;
    const el = blockOf(e.target);
    if (!el) return;
    const id = el.dataset.blockId as string;
    const text = el.textContent ?? "";
    const caret = getCaretOffset(el) ?? text.length;
    const before = blocksRef.current.find((b) => b.id === id);
    const r = applyTyping(blocksRef.current, id, text, caret);
    if (!r || !before) return;
    const now = Date.now();
    const coalesce = lastEdit.current?.id === id && now - lastEdit.current.at < COALESCE_MS;
    lastEdit.current = { id, at: now };
    if (r.changed) {
      const after = r.blocks.find((b) => b.id === id) as Block;
      blocksRef.current = r.blocks;
      if (after.text !== text) {
        el.textContent = after.text;
        setCaretOffset(el, r.focus.offset);
      }
      if (after.type !== before.type) {
        pendingFocus.current = { id, offset: r.focus.offset };
        setBlocks(r.blocks);
        setFocusTick((t) => t + 1);
      }
    }
    history.current.push(blocksRef.current, coalesce);
    markDirty();
    scheduleDerived();
    setSuggestions(suggestFor(id));
  };

  const moveCaret = (from: HTMLElement, dir: 1 | -1, x: number | null) => {
    let sibling = (dir === 1 ? from.nextElementSibling : from.previousElementSibling) as HTMLElement | null;
    while (sibling && !sibling.dataset.blockId) sibling = (dir === 1 ? sibling.nextElementSibling : sibling.previousElementSibling) as HTMLElement | null;
    while (sibling && sibling.dataset.type === "page_break") sibling = (dir === 1 ? sibling.nextElementSibling : sibling.previousElementSibling) as HTMLElement | null;
    if (!sibling) return false;
    sibling.focus();
    const rect = sibling.getBoundingClientRect();
    const y = dir === 1 ? rect.top + 6 : rect.bottom - 6;
    const doc = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null; caretRangeFromPoint?: (x: number, y: number) => Range | null };
    let range: Range | null = null;
    if (x !== null && doc.caretRangeFromPoint) range = doc.caretRangeFromPoint(x, y);
    else if (x !== null && doc.caretPositionFromPoint) {
      const p = doc.caretPositionFromPoint(x, y);
      if (p) {
        range = document.createRange();
        range.setStart(p.offsetNode, p.offset);
      }
    }
    if (range && sibling.contains(range.startContainer)) {
      range.collapse(true);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    } else setCaretOffset(sibling, dir === 1 ? 0 : (sibling.textContent ?? "").length);
    return true;
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const el = blockOf(e.target);
    if (!el) return;
    const id = el.dataset.blockId as string;
    const mod = e.ctrlKey || e.metaKey;

    if (mod && !e.altKey && e.key.toLowerCase() === "s") {
      e.preventDefault();
      // Ctrl/Cmd+S saves now; Ctrl/Cmd+Shift+S names a version.
      if (editable) {
        if (e.shiftKey) setVersionOpen(true);
        else void doSave();
      }
      return;
    }
    if (mod && !e.altKey && e.key.toLowerCase() === "f") {
      e.preventDefault();
      setFindOpen(true);
      return;
    }
    if (!editable) return;
    if (mod && !e.altKey && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && !e.altKey && e.key.toLowerCase() === "y") {
      e.preventDefault();
      redo();
      return;
    }
    if (e.altKey && !mod && SHORTCUT_TYPES[e.key]) {
      e.preventDefault();
      const r = setBlockType(blocksRef.current, id, SHORTCUT_TYPES[e.key]);
      if (r) apply(r);
      return;
    }
    if (mod && e.key === "Enter") {
      e.preventDefault();
      const r = insertPageBreak(blocksRef.current, id);
      if (r) apply(r);
      return;
    }
    if (e.nativeEvent.isComposing) return;

    if (e.key === "Enter" && !e.shiftKey && !mod) {
      e.preventDefault();
      if (!isSelectionCollapsed()) document.execCommand("delete");
      const offset = getCaretOffset(el) ?? (el.textContent ?? "").length;
      const synced = applyTyping(blocksRef.current, id, el.textContent ?? "", offset);
      if (synced?.changed) blocksRef.current = synced.blocks;
      const r = splitBlock(blocksRef.current, id, offset);
      if (r) apply(r);
    } else if (e.key === "Enter" && e.shiftKey) {
      const type = el.dataset.type;
      if (type !== "action" && type !== "dialogue" && type !== "lyric") e.preventDefault(); // soft line breaks only where they make sense
    } else if (e.key === "Tab") {
      e.preventDefault();
      const r = cycleBlockType(blocksRef.current, id, e.shiftKey ? -1 : 1);
      if (r) apply(r);
    } else if (e.key === "Backspace" && isSelectionCollapsed() && (getCaretOffset(el) ?? 1) === 0) {
      e.preventDefault();
      const r = mergeWithPrevious(blocksRef.current, id);
      if (r) apply(r);
    } else if (e.key === "Delete" && isSelectionCollapsed() && (getCaretOffset(el) ?? 0) === (el.textContent ?? "").length) {
      e.preventDefault();
      const r = mergeWithNext(blocksRef.current, id);
      if (r) apply(r);
    } else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.shiftKey && !mod && !e.altKey && isSelectionCollapsed()) {
      const dir = e.key === "ArrowDown" ? 1 : -1;
      if (caretOnEdgeLine(el, dir === 1 ? "last" : "first")) {
        const sel = window.getSelection();
        const rect = sel && sel.rangeCount ? sel.getRangeAt(0).getClientRects()[0] : undefined;
        if (moveCaret(el, dir, rect ? rect.left : null)) e.preventDefault();
      }
    }
  };

  const onPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const el = blockOf(e.target);
    if (!el) return;
    e.preventDefault();
    if (!editable) return;
    const text = e.clipboardData.getData("text/plain");
    if (!text) return;
    if (!isSelectionCollapsed()) document.execCommand("delete");
    const id = el.dataset.blockId as string;
    const offset = getCaretOffset(el) ?? (el.textContent ?? "").length;
    const r = pasteLines(blocksRef.current, id, offset, text);
    if (r) {
      // Re-run the typing rules over pasted blocks so INT. lines become scene headings.
      let out = r.blocks;
      for (const b of out) {
        const t = applyTyping(out, b.id, b.text, b.text.length);
        if (t?.changed) out = t.blocks;
      }
      replaceWhole(out, r.focus.id);
      pendingFocus.current = r.focus;
    }
  };

  const onFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    const el = blockOf(e.target);
    if (!el) return;
    setActiveId(el.dataset.blockId ?? null);
    setSuggestions(editable ? suggestFor(el.dataset.blockId as string) : []);
  };

  const onBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    // A finished parenthetical always carries its brackets.
    const el = blockOf(e.target);
    if (!el || !editable) return;
    const id = el.dataset.blockId as string;
    const b = blocksRef.current.find((x) => x.id === id);
    if (b?.type === "parenthetical" && b.text && !b.text.endsWith(")")) {
      const next = blocksRef.current.map((x) => (x.id === id ? { ...x, text: x.text + ")" } : x));
      blocksRef.current = next;
      el.textContent = b.text + ")";
      setBlocks(next);
      markDirty();
    }
  };

  // ---------------------------------------------------------------- toolbar actions
  const activeBlock = blocks.find((b) => b.id === activeId) ?? null;
  const onElementChange = (type: ElementType) => {
    if (!activeId) return;
    const r = setBlockType(blocksRef.current, activeId, type);
    if (r) apply(r);
  };

  const acceptSuggestion = (name: string) => {
    if (!activeId || !editable) return;
    const next = blocksRef.current.map((b) => (b.id === activeId ? { ...b, text: name } : b));
    blocksRef.current = next;
    history.current.push(next, false);
    pendingFocus.current = { id: activeId, offset: name.length };
    setBlocks(next);
    setFocusTick((t) => t + 1);
    setSuggestions([]);
    markDirty();
    scheduleDerived();
  };

  const toggleSceneNumbers = () => {
    const on = !sceneNumbersRef.current;
    sceneNumbersRef.current = on;
    setSceneNumbers(on);
    const next = on ? assignSceneNumbers(blocksRef.current) : clearSceneNumbers(blocksRef.current);
    history.current.push(next, false);
    replaceWhole(next, activeId ?? undefined);
  };

  const matches = useMemo(() => findAll(blocks, findText, matchCase), [blocks, findText, matchCase]);
  const goToMatch = (pos: number) => {
    if (matches.length === 0) return;
    const i = ((pos % matches.length) + matches.length) % matches.length;
    setFindPos(i);
    const m = matches[i];
    const el = sheetRef.current?.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(m.blockId)}"]`);
    if (!el) return;
    el.scrollIntoView({ block: "center" });
    const node = el.firstChild;
    if (node && node.nodeType === Node.TEXT_NODE) {
      const range = document.createRange();
      range.setStart(node, m.index);
      range.setEnd(node, Math.min(m.index + findText.length, (node.textContent ?? "").length));
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
  };
  const doReplaceAll = () => {
    const r = replaceAll(blocksRef.current, findText, replaceText, matchCase);
    if (r.count === 0) return setFindNote("Nothing to replace.");
    history.current.push(r.blocks, false);
    replaceWhole(r.blocks, activeId ?? undefined);
    setFindNote(`Replaced ${r.count}.`);
  };

  const confirmRename = () => {
    if (!renaming || !renameTo.trim()) return;
    const r = renameCharacter(blocksRef.current, renaming, renameTo);
    if (r.count > 0) {
      history.current.push(r.blocks, false);
      replaceWhole(r.blocks, activeId ?? undefined);
    }
    setRenaming(null);
  };

  const manualSave = async () => {
    setVersionBusy(true);
    const ok = await doSave({ manual: true, label: versionLabel.trim() || undefined });
    setVersionBusy(false);
    if (ok) {
      setVersionOpen(false);
      setVersionLabel("");
      toast.show("Version saved. Find it in Version history.");
    }
  };

  const toggleLock = async () => {
    try {
      if (!locked && dirtyRef.current) await doSave();
      await scriptApi.setLocked(scriptId, !locked);
      setLocked(!locked);
    } catch (e) {
      setStatus("error");
      setStatusMessage(e instanceof ApiError ? e.message : "Could not change the lock.");
    }
  };

  const loadLatest = async () => {
    try {
      const fresh = await scriptApi.get(scriptId);
      adoptRemote(fresh);
    } catch (e) {
      setStatus("error");
      setStatusMessage(e instanceof ApiError ? e.message : "Could not load the latest version.");
    }
  };

  /** Replace local state with a version from the server (reload after a conflict, or after a restore). */
  const adoptRemote = (v: ScriptView) => {
    const parsed = validateScreenplay(v.content);
    if (!parsed.ok) {
      setStatus("error");
      setStatusMessage(parsed.error);
      return;
    }
    versionRef.current = v.version;
    titleRef.current = v.title;
    titlePageRef.current = parsed.doc.titlePage;
    blocksRef.current = parsed.doc.blocks;
    history.current = new History<Block[]>(parsed.doc.blocks);
    dirtyRef.current = false;
    conflictRef.current = false;
    setConflict(false);
    setTitle(v.title);
    setTitlePage(parsed.doc.titlePage);
    setLocked(v.locked);
    setBlocks(parsed.doc.blocks);
    setEpoch((n) => n + 1);
    setStatus("saved");
    setStatusMessage(null);
    sceneNumbersRef.current = !!parsed.doc.settings?.sceneNumbers;
    setSceneNumbers(sceneNumbersRef.current);
    const d = computeDerived(parsed.doc);
    setDerived(d);
  };

  const jumpToScene = (blockId: string) => {
    const el = sheetRef.current?.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(blockId)}"]`);
    if (!el) return;
    el.scrollIntoView({ block: "center" });
    if (editable) setCaretOffset(el, (el.textContent ?? "").length);
    setActiveId(blockId);
  };

  /** Move a whole scene up or down. One undo step; the caret returns to the scene heading. */
  const reorderScene = (sceneId: string, direction: 1 | -1) => {
    const next = moveScene(blocksRef.current, sceneId, direction);
    if (!next) return;
    history.current.push(next, false);
    replaceWhole(next, sceneId);
  };

  const activeIndex = activeId ? blocks.findIndex((b) => b.id === activeId) : -1;
  const activeSceneId = useMemo(() => {
    if (activeIndex < 0) return null;
    let found: string | null = null;
    for (const s of derived.scenes) {
      const i = blocks.findIndex((b) => b.id === s.blockId);
      if (i !== -1 && i <= activeIndex) found = s.blockId;
    }
    return found;
  }, [derived.scenes, blocks, activeIndex]);
  const currentPage = (activeId && derived.pageOf.get(activeId)) || 1;

  /** Add an empty scene after the scene the caret is in (or at the end) and put the caret in its heading. */
  const insertScene = () => {
    const { blocks: next, focusId } = addScene(blocksRef.current, activeSceneId);
    history.current.push(next, false);
    replaceWhole(next, focusId);
    setSceneQuery("");
    requestAnimationFrame(() => jumpToScene(focusId));
  };

  /** Go to the next line this character speaks (after the caret, wrapping around). */
  const jumpToCharacter = (name: string) => {
    const cues = blocksRef.current.map((b, i) => (b.type === "character" && normalizeCue(b.text) === name ? i : -1)).filter((i) => i >= 0);
    if (cues.length === 0) return;
    const here = activeId ? blocksRef.current.findIndex((b) => b.id === activeId) : -1;
    const next = cues.find((i) => i > here) ?? cues[0];
    jumpToScene(blocksRef.current[next].id);
  };

  /** Add an empty character cue after the caret's block and put the caret in it; Enter then starts the dialogue. */
  const insertCharacter = () => {
    const { blocks: next, focusId } = addCharacterCue(blocksRef.current, activeId);
    history.current.push(next, false);
    replaceWhole(next, focusId);
    requestAnimationFrame(() => jumpToScene(focusId));
  };

  const sceneWords = (bs: Block[], sceneId: string) => {
    const start = bs.findIndex((b) => b.id === sceneId);
    if (start < 0) return 0;
    let end = start + 1;
    while (end < bs.length && bs[end].type !== "scene_heading") end++;
    return bs.slice(start + 1, end).reduce((n, b) => n + (b.text.trim() ? b.text.trim().split(/\s+/).length : 0), 0);
  };
  const sceneEntry = panelOpen ? (derived.scenes.find((s) => s.blockId === activeSceneId) ?? null) : null;
  const sceneContext = sceneEntry ? { entry: sceneEntry, characters: sceneCharacters(blocks, sceneEntry.blockId), words: sceneWords(blocks, sceneEntry.blockId) } : null;
  const speaker = panelOpen && activeId ? speakerAt(blocks, activeId) : null;
  const characterContext = speaker ? { name: speaker, lines: derived.characters.find((c) => c.name === speaker)?.lines ?? 0, scenes: characterScenes(blocks, speaker) } : null;


  const statusText: Record<Status, string> = { saved: "Saved", dirty: "Unsaved changes", saving: "Saving…", offline: "Offline. Will retry", conflict: "Not saved: conflict", error: statusMessage ?? "Could not save" };

  // ---------------------------------------------------------------- render
  const marks = pageMarks(blocks, derived.pageOf);
  return (
    <div className={styles.workspace} style={{ "--cols": `${navOpen ? "240px " : ""}minmax(0, 1fr)${panelOpen ? " 280px" : ""}` } as React.CSSProperties}>
      {navOpen && (
        <Navigator
          tab={navTab}
          onTab={setNavTab}
          scenes={derived.scenes}
          characters={derived.characters}
          activeSceneId={activeSceneId}
          query={sceneQuery}
          onQuery={setSceneQuery}
          editable={editable}
          onJumpScene={jumpToScene}
          onAddScene={insertScene}
          onMoveScene={reorderScene}
          onJumpCharacter={jumpToCharacter}
          onAddCharacter={insertCharacter}
          onRenameCharacter={(name) => {
            setRenaming(name);
            setRenameTo(name);
          }}
          onCollapse={() => setNavOpen(false)}
        />
      )}

      <div className={styles.center}>
        <div className={styles.topbar}>
          <div className={styles.headRow}>
            <Link href={`/projects/${projectId}`} className={styles.back}>
              <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Project
            </Link>
            <input
              className={styles.titleInput}
              aria-label="Screenplay title"
              value={title}
              disabled={!editable}
              maxLength={120}
              onChange={(e) => {
                setTitle(e.target.value);
                titleRef.current = e.target.value;
                markDirty();
              }}
            />
            <span className={cn(styles.status, (status === "error" || status === "conflict" || status === "offline") && styles.statusError)} role="status" data-testid="save-status" title="Your work saves automatically. Ctrl+S saves right now.">
              {statusText[status]}
            </span>
            <Menu
              label="More actions"
              trigger={<Ellipsis size={18} strokeWidth={1.75} aria-hidden="true" />}
              entries={[
                menuLabel("Document"),
                { kind: "item", label: "Version history", hint: "Look back and restore an earlier version", icon: <HistoryIcon size={16} strokeWidth={1.75} />, onSelect: () => { setHistoryKey((k) => k + 1); setHistoryOpen(true); } },
                ...(editable ? [{ kind: "item" as const, label: "Save a named version", hint: "Mark a point you may want to return to", icon: <Save size={16} strokeWidth={1.75} />, onSelect: () => setVersionOpen(true) }] : []),
                { kind: "item", label: "Title page", hint: "Title, author, draft date, contact", icon: <FileText size={16} strokeWidth={1.75} />, onSelect: () => setTitleOpen(true) },
                { kind: "item" as const, label: focusMode ? "Leave focus mode" : "Focus mode", hint: "Hide the app and project menus so only the page remains", icon: focusMode ? <Minimize2 size={16} strokeWidth={1.75} /> : <Maximize2 size={16} strokeWidth={1.75} />, onSelect: () => setFocusMode((f) => !f) },
                ...(editable ? [{ kind: "item" as const, label: "Import into this script", hint: "Add a Fountain or Final Draft file, or replace the script", icon: <Upload size={16} strokeWidth={1.75} />, onSelect: () => setImportOpen(true) }] : []),
                menuSeparator,
                menuLabel("Export"),
                { kind: "item", label: "PDF", hint: "Courier 12pt, US Letter, print-ready", icon: <Download size={16} strokeWidth={1.75} />, href: `/api/scripts/${scriptId}/export?format=pdf`, download: true },
                { kind: "item", label: "Fountain", hint: "Plain text other screenwriting apps open", icon: <Download size={16} strokeWidth={1.75} />, href: `/api/scripts/${scriptId}/export?format=fountain`, download: true },
                { kind: "item", label: "Final Draft", hint: "Opens in Final Draft and most tools", icon: <Download size={16} strokeWidth={1.75} />, href: `/api/scripts/${scriptId}/export?format=fdx`, download: true },
                { kind: "item", label: "Plain text", hint: "Typed pages, readable anywhere", icon: <Download size={16} strokeWidth={1.75} />, href: `/api/scripts/${scriptId}/export?format=txt`, download: true },
                { kind: "item", label: "Print from the browser", hint: "Courier Prime 12pt on US Letter", icon: <Printer size={16} strokeWidth={1.75} />, href: `/projects/${projectId}/screenplay/${scriptId}/print` },
                ...(editable || (canLock && !archived) ? [menuSeparator, menuLabel("Screenplay settings")] : []),
                ...(editable ? [{ kind: "item" as const, label: "Scene numbers", hint: sceneNumbers ? "Shown in both margins. Choose to remove." : "Number every scene for a shooting script", icon: <Hash size={16} strokeWidth={1.75} />, checked: sceneNumbers, onSelect: toggleSceneNumbers }] : []),
                ...(canLock && !archived ? [{ kind: "item" as const, label: locked ? "Unlock script" : "Lock script", hint: locked ? "Allow edits again" : "Stop all edits until unlocked", icon: locked ? <Unlock size={16} strokeWidth={1.75} /> : <Lock size={16} strokeWidth={1.75} />, onSelect: () => void toggleLock() }] : []),
              ]}
            />
          </div>
          <div className={styles.toolRow} role="toolbar" aria-label="Screenplay tools">
            {!navOpen && (
              <IconButton label="Show navigator" onClick={() => setNavOpen(true)}>
                <PanelLeftOpen size={18} strokeWidth={1.75} aria-hidden="true" />
              </IconButton>
            )}
            {editable && (
              <>
                <IconButton label="Undo" shortcut="Ctrl+Z" onClick={undo}>
                  <Undo2 size={18} strokeWidth={1.75} aria-hidden="true" />
                </IconButton>
                <IconButton label="Redo" shortcut="Ctrl+Shift+Z" onClick={redo}>
                  <Redo2 size={18} strokeWidth={1.75} aria-hidden="true" />
                </IconButton>
              </>
            )}
            <IconButton label="Find and replace" shortcut="Ctrl+F" active={findOpen} onClick={() => setFindOpen((o) => !o)}>
              <Search size={18} strokeWidth={1.75} aria-hidden="true" />
            </IconButton>
            <span className={styles.divider} aria-hidden="true" />
            <label className="sr-only" htmlFor="element-select">
              Element
            </label>
            <Select id="element-select" className={styles.elementSelect} value={activeBlock?.type ?? "action"} disabled={!editable || !activeBlock || activeBlock.type === "page_break"} onChange={(e) => onElementChange(e.target.value as ElementType)}>
              {ELEMENT_TYPES.filter((t) => t !== "page_break").map((t) => (
                <option key={t} value={t}>
                  {ELEMENT_LABELS[t]}
                </option>
              ))}
            </Select>
            <span className={styles.meta} aria-live="polite">
              <span data-testid="page-info">
                Page {currentPage} of {derived.pag.pages}
              </span>
              <span data-testid="runtime">~{derived.pag.runtimeMinutes} min</span>
            </span>
            <span className={styles.spacer} />
            {collab && (
              <CollabPanel
                scriptId={scriptId}
                access={collab}
                archived={archived}
                anchor={activeBlock ? { id: activeBlock.id, label: `${ELEMENT_LABELS[activeBlock.type]}: ${activeBlock.text.slice(0, 40) || "(empty)"}` } : null}
                onJump={jumpToScene}
              />
            )}
            <IconButton label={panelOpen ? "Hide details" : "Show details"} active={panelOpen} onClick={() => {
                if (!panelOpen && charNotes === null) void loadCharNotes();
                setPanelOpen((o) => !o);
              }}>
              <PanelRight size={18} strokeWidth={1.75} aria-hidden="true" />
            </IconButton>
          </div>
        </div>

        {archived && <Banner tone="warning">This project is archived, so its scripts are read-only.</Banner>}
        {locked && !archived && <Banner tone="info">This script is locked. {canLock ? "Unlock it to make changes." : "Ask a producer or director to unlock it."}</Banner>}
        {!canEdit && !locked && !archived && <Banner>You can read this script but not change it.</Banner>}
        {conflict && (
          <div className={styles.banner}>
            <Banner tone="error" action={<Button onClick={loadLatest}>Load latest</Button>}>
              Someone else saved this script first. Your changes were kept in the version history. Load the latest version to keep working.
            </Banner>
          </div>
        )}
        {status === "error" && statusMessage && !conflict && (
          <div className={styles.banner}>
            <Banner tone="error">{statusMessage}</Banner>
          </div>
        )}

        {findOpen && (
          <div className={styles.findBar} role="search" data-testid="find-bar">
            <Input
              type="text"
              aria-label="Find"
              placeholder="Find"
              value={findText}
              onChange={(e) => {
                setFindText(e.target.value);
                setFindPos(0);
                setFindNote(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  goToMatch(e.shiftKey ? findPos - 1 : findPos + 1);
                }
              }}
            />
            {editable && <Input type="text" aria-label="Replace with" placeholder="Replace with" value={replaceText} onChange={(e) => setReplaceText(e.target.value)} />}
            <label>
              <input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} /> Match case
            </label>
            <span data-testid="find-count" aria-live="polite">
              {findText ? (matches.length ? `${Math.min(findPos, matches.length - 1) + 1} of ${matches.length}` : "No matches") : ""}
            </span>
            <Button onClick={() => goToMatch(findPos - 1)} disabled={matches.length === 0}>
              Previous
            </Button>
            <Button onClick={() => goToMatch(findPos + 1)} disabled={matches.length === 0}>
              Next
            </Button>
            {editable && (
              <Button onClick={doReplaceAll} disabled={matches.length === 0}>
                Replace all
              </Button>
            )}
            {findNote && <span role="status">{findNote}</span>}
          </div>
        )}

        {suggestions.length > 0 && editable && (
          <div className={styles.suggest} data-testid="suggestions">
            <span>Characters:</span>
            {suggestions.map((n) => (
              <button key={n} type="button" className={styles.chip} onMouseDown={(e) => e.preventDefault()} onClick={() => acceptSuggestion(n)}>
                {n}
              </button>
            ))}
          </div>
        )}

        <details className={styles.banner} open={titleOpen} onToggle={(e) => setTitleOpen(e.currentTarget.open)}>
          <summary>Title page</summary>
          <div className={styles.panel}>
            {TITLE_PAGE_KEYS.map((k) => (
              <div key={k} className={k === "contact" ? styles.panelWide : undefined}>
                <Field label={TITLE_LABELS[k]}>
                  {k === "contact" ? (
                    <Textarea
                      rows={3}
                      value={titlePage[k] ?? ""}
                      disabled={!editable}
                      maxLength={500}
                      onChange={(e) => {
                        const next = { ...titlePageRef.current, [k]: e.target.value };
                        titlePageRef.current = next;
                        setTitlePage(next);
                        markDirty();
                        scheduleDerived();
                      }}
                    />
                  ) : (
                    <Input
                      value={titlePage[k] ?? ""}
                      disabled={!editable}
                      maxLength={500}
                      onChange={(e) => {
                        const next = { ...titlePageRef.current, [k]: e.target.value };
                        titlePageRef.current = next;
                        setTitlePage(next);
                        markDirty();
                        scheduleDerived();
                      }}
                    />
                  )}
                </Field>
              </div>
            ))}
          </div>
        </details>

        <div className={styles.stage} ref={stageRef} data-testid="stage">
          <div style={{ zoom }}>
          <TitlePageView doc={{ titlePage, blocks: [] }} />
          <div
            key={epoch}
            ref={sheetRef}
            className={styles.sheet}
            role="document"
            aria-label="Screenplay"
            onInput={onInput}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            onFocus={onFocus}
            onBlur={onBlur}
            data-testid="sheet"
          >
            {blocks.map((b) => (
              <Fragment key={b.id}>
                {marks.has(b.id) && <PageMark page={marks.get(b.id) as number} />}
                <BlockView block={b} editable={editable} />
              </Fragment>
            ))}
          </div>
          </div>
        </div>
      </div>
      {panelOpen && (
        <ContextPanel scene={sceneContext} character={characterContext} breakdownHref={`/projects/${projectId}/breakdown/${scriptId}`} note={characterContext ? (charNotes?.[characterContext.name.toUpperCase()] ?? "") : ""} canEditNote={editable} onSaveNote={(n, t) => void saveCharNote(n, t)} onJumpScene={jumpToScene} onJumpCharacter={jumpToCharacter} onClose={() => setPanelOpen(false)} />
      )}

      <HistoryDialog key={historyKey} scriptId={scriptId} open={historyOpen} onClose={() => setHistoryOpen(false)} canRestore={canEdit && !locked && !archived} onRestored={adoptRemote} />
      <Dialog
        open={renaming !== null}
        onClose={() => setRenaming(null)}
        title={`Rename ${renaming ?? "character"}`}
        actions={
          <>
            <Button onClick={() => setRenaming(null)}>Cancel</Button>
            <Button variant="primary" onClick={confirmRename} disabled={!renameTo.trim()}>
              Rename everywhere
            </Button>
          </>
        }
      >
        <p>Changes every character cue for this character. Dialogue and action text are not touched.</p>
        <Field label="New name">
          <Input value={renameTo} maxLength={60} onChange={(e) => setRenameTo(e.target.value)} />
        </Field>
      </Dialog>
      {focusMode && (
        <button type="button" className={styles.exitFocus} onClick={() => setFocusMode(false)}>
          <Minimize2 size={14} strokeWidth={1.75} aria-hidden="true" /> Leave focus mode
        </button>
      )}
      <ImportIntoDialog open={importOpen} onClose={() => setImportOpen(false)} scriptId={scriptId} saveFirst={() => doSave()} />
      <Dialog
        open={versionOpen}
        onClose={() => setVersionOpen(false)}
        title="Save a version"
        actions={
          <>
            <Button onClick={() => setVersionOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={versionBusy} onClick={manualSave}>
              Save version
            </Button>
          </>
        }
      >
        <p>Your work is saved automatically. Save a named version to mark a point you may want to return to.</p>
        <Field label="Name (optional)">
          <Input value={versionLabel} maxLength={80} placeholder="Table read draft" onChange={(e) => setVersionLabel(e.target.value)} />
        </Field>
      </Dialog>
    </div>
  );
}
