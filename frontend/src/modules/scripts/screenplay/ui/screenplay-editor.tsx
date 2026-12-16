"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  Columns2,
  Download,
  Ellipsis,
  FileText,
  Focus as FocusIcon,
  History as HistoryIcon,
  Keyboard,
  Layers,
  ListTree,
  Lock,
  PanelLeft,
  PanelRight,
  Plus,
  Printer,
  Redo2,
  Save,
  Search,
  Settings2,
  Split,
  Undo2,
  Unlock,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Banner } from "@/components/feedback/banner";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Menu, menuLabel, menuSeparator } from "@/components/ui/menu";
import { useToast } from "@/components/feedback/toast";
import {
  CollabPanel,
  type CollabAccess,
} from "@/modules/collab/ui/collab-panel";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils/cn";
import {
  applyTyping,
  cycleBlockType,
  findAll,
  insertPageBreak,
  mergeWithNext,
  mergeWithPrevious,
  pasteLines,
  replaceAll,
  setBlockType,
  splitBlock,
  type EditResult,
} from "@/modules/scripts/screenplay/editing";
import {
  DRAFT_COLORS,
  DRAFT_STATUSES,
  ELEMENT_LABELS,
  ELEMENT_TYPES,
  TITLE_PAGE_KEYS,
  type Block,
  type DraftStatus,
  type ElementType,
  type ScreenplayDoc,
} from "@/modules/scripts/screenplay/model";
import {
  addScene,
  assignSceneNumbers,
  clearSceneNumbers,
  extractScenes,
  moveScene,
  normalizeCue,
  speakerAt,
  wordCount,
} from "@/modules/scripts/screenplay/outline";
import {
  deleteScene,
  duplicateScene,
  mergeSceneWithPrevious,
  moveSceneBefore,
  sceneSlices,
  setDualDialogue,
  splitSceneAt,
  suggestElements,
} from "@/modules/scripts/screenplay/workspace";
import { paginate } from "@/modules/scripts/screenplay/paginate";
import { renameStudioCharacter } from "@/modules/scripts/screenplay/characters";
import { pageGeometry } from "@/modules/scripts/screenplay/geometry";
import { serializeFountain } from "@/modules/scripts/screenplay/fountain";
import { serializeFdx } from "@/modules/scripts/screenplay/fdx";
import { renderPlainText } from "@/modules/scripts/screenplay/layout";
import {
  caretOnEdgeLine,
  getCaretOffset,
  isSelectionCollapsed,
  setCaretOffset,
} from "./dom";
import { HistoryDialog } from "./history-dialog";
import { ImportIntoDialog } from "./import-into-dialog";
import { Navigator, type SceneAction } from "./navigator";
import { CharacterWorkspace } from "./character-workspace";
import { StoryBoard } from "./story-board";
import { WritingTools, type StoryTool } from "./writing-tools";
import { ResizableStoryDock } from "./resizable-story-dock";
import { ScreenplayBreakdown } from "./screenplay-breakdown";
import {
  PaginatedPages,
  fragmentEnd,
  fragmentFor,
  fragmentStart,
} from "./paginated-pages";
import { TitlePageView } from "./page-view";
import { useScreenplay, type SaveStatus } from "./use-screenplay";
import { useCharacterNotebook } from "./use-character-notebook";
import { useTypewriterSound } from "./use-typewriter-sound";
import { scriptApi } from "./script-api";
import styles from "./writing-workspace.module.css";

type Props = {
  projectId: string;
  scriptId: string;
  initial: {
    title: string;
    version: number;
    locked: boolean;
    doc: ScreenplayDoc;
  };
  canEdit: boolean;
  canEditBreakdown?: boolean;
  canLock: boolean;
  archived: boolean;
  collab: CollabAccess | null;
};
type View = "write" | "outline" | "characters" | "breakdown";
const TYPE_KEYS: Record<string, ElementType> = {
  "1": "scene_heading",
  "2": "action",
  "3": "character",
  "4": "parenthetical",
  "5": "dialogue",
  "6": "transition",
  "7": "shot",
  "8": "general",
};
const TITLE_LABELS: Record<(typeof TITLE_PAGE_KEYS)[number], string> = {
  title: "Title",
  credit: "Credit",
  author: "Written by",
  source: "Based on",
  draftDate: "Draft date",
  contact: "Contact",
};
const DRAFT_LABELS: Record<DraftStatus, string> = {
  writing: "Writing draft",
  revision: "Revision draft",
  production: "Production draft",
  shooting: "Shooting script",
};
const subscribePanels = (callback: () => void) => {
  const q = window.matchMedia("(max-width:1100px)");
  q.addEventListener("change", callback);
  return () => q.removeEventListener("change", callback);
};
const panelsAreNarrow = () => window.matchMedia("(max-width:1100px)").matches;
const serverPanels = () => false;

export function ScreenplayEditor({
  projectId,
  scriptId,
  initial,
  canEdit,
  canEditBreakdown = false,
  canLock,
  archived,
  collab,
}: Props) {
  const controller = useScreenplay(scriptId, initial);
  const characterNotebook = useCharacterNotebook(scriptId);
  const typewriter = useTypewriterSound();
  const {
    doc,
    docRef,
    titleRef,
    title,
    locked,
    status,
    message,
    revision,
    epoch,
    save,
    commit,
    undo,
    redo,
    pendingFocus: pendingFocusRef,
    captureSelection: captureSelectionRef,
    adopt,
    reload,
  } = controller;
  const [view, setView] = useState<View>("write"),
    [activeId, setActiveId] = useState<string | null>(
      initial.doc.blocks[0]?.id ?? null,
    );
  const [navOpen, setNavOpen] = useState(false),
    [navDrawer, setNavDrawer] = useState(false),
    [panelOpen, setPanelOpen] = useState(true),
    [panelDrawer, setPanelDrawer] = useState(false),
    [focusMode, setFocusMode] = useState(false);
  const [inspectorMode, setInspectorMode] = useState<StoryTool>("scene"),
    [selectedCharacter, setSelectedCharacter] = useState<string | null>(null),
    [inspectedScene, setInspectedScene] = useState<string | null>(null);
  const [findOpen, setFindOpen] = useState(false),
    [findText, setFindText] = useState(""),
    [replaceText, setReplaceText] = useState(""),
    [matchCase, setMatchCase] = useState(false),
    [findPos, setFindPos] = useState(0);
  const [suggestions, setSuggestions] = useState<string[]>([]),
    [suggestionIndex, setSuggestionIndex] = useState(-1);
  const [historyOpen, setHistoryOpen] = useState(false),
    [historyKey, setHistoryKey] = useState(0),
    [versionOpen, setVersionOpen] = useState(false),
    [versionLabel, setVersionLabel] = useState(""),
    [versionBusy, setVersionBusy] = useState(false);
  const [importOpen, setImportOpen] = useState(false),
    [titleOpen, setTitleOpen] = useState(false),
    [setupOpen, setSetupOpen] = useState(false),
    [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<{
      id: string;
      action: "delete" | "merge";
    } | null>(null),
    [renaming, setRenaming] = useState<string | null>(null),
    [renameTo, setRenameTo] = useState("");
  const [zoomMode, setZoomMode] = useState("fit"),
    [zoom, setZoom] = useState(1),
    [focusTick, setFocusTick] = useState(0);
  const sheetRef = useRef<HTMLDivElement>(null),
    stageRef = useRef<HTMLDivElement>(null),
    findRef = useRef<HTMLInputElement>(null),
    jumpAfterRender = useRef(false),
    lastOffset = useRef(0);
  const narrow = useSyncExternalStore(
    subscribePanels,
    panelsAreNarrow,
    serverPanels,
  );
  const toast = useToast();
  const router = useRouter();
  const editable = canEdit && !locked && !archived && status !== "conflict";
  const { pag, scenes, pageOf } = useMemo(() => {
    const pag = paginate(doc);
    return {
      pag,
      scenes: extractScenes(doc, pag),
      pageOf: new Map(pag.blocks.map((b) => [b.id, b.startPage])),
    };
  }, [doc]);
  const currentPage = (activeId && pageOf.get(activeId)) || 1;
  const activeBlock = doc.blocks.find((b) => b.id === activeId) ?? null;
  const activeSceneId = useMemo(() => {
    let found: string | null = null;
    for (const b of doc.blocks) {
      if (b.type === "scene_heading") found = b.id;
      if (b.id === activeId) break;
    }
    return found;
  }, [doc.blocks, activeId]);
  const inspectorSceneId = inspectedScene ?? activeSceneId;
  const toolsVisible = narrow ? panelDrawer : panelOpen;
  const draft = doc.settings?.draft;
  const matches = useMemo(
    () => findAll(doc.blocks, findText, matchCase),
    [doc.blocks, findText, matchCase],
  );

  const blockOf = (target: EventTarget | null) =>
    target instanceof HTMLElement
      ? target.closest<HTMLElement>("[data-block-id]")
      : null;
  const caretOf = (el: HTMLElement) =>
    fragmentStart(el) + (getCaretOffset(el) ?? (el.textContent ?? "").length);
  const capture = useCallback(() => {
    const el = blockOf(document.activeElement);
    if (el && sheetRef.current?.contains(el))
      pendingFocusRef.current = {
        id: el.dataset.blockId!,
        offset: fragmentStart(el) + (getCaretOffset(el) ?? 0),
      };
  }, [pendingFocusRef]);
  useLayoutEffect(() => {
    captureSelectionRef.current = capture;
  }, [capture, captureSelectionRef]);
  useLayoutEffect(() => {
    const focus = pendingFocusRef.current;
    if (!focus || view !== "write") return;
    pendingFocusRef.current = null;
    const target = fragmentFor(sheetRef.current, focus.id, focus.offset);
    if (target) {
      setCaretOffset(target, Math.max(0, focus.offset - fragmentStart(target)));
      if (jumpAfterRender.current)
        target.scrollIntoView({ block: "center", inline: "nearest" });
    }
    jumpAfterRender.current = false;
  }, [doc, epoch, focusTick, pendingFocusRef, view]);
  useLayoutEffect(() => {
    if (!("highlights" in CSS) || typeof Highlight === "undefined") return;
    CSS.highlights.delete("studioframe-find");
    CSS.highlights.delete("studioframe-find-current");
    if (!findOpen || !findText || view !== "write") return;
    const rangeFor = (match: { blockId: string; index: number }) => {
      const first = fragmentFor(sheetRef.current, match.blockId, match.index),
        last = fragmentFor(
          sheetRef.current,
          match.blockId,
          match.index + findText.length,
        );
      if (!first?.firstChild || !last?.firstChild) return null;
      const range = document.createRange();
      range.setStart(
        first.firstChild,
        Math.min(
          match.index - fragmentStart(first),
          first.textContent?.length ?? 0,
        ),
      );
      range.setEnd(
        last.firstChild,
        Math.min(
          match.index + findText.length - fragmentStart(last),
          last.textContent?.length ?? 0,
        ),
      );
      return range;
    };
    const ranges = matches
      .slice(0, 1000)
      .map(rangeFor)
      .filter((r): r is Range => r !== null);
    CSS.highlights.set("studioframe-find", new Highlight(...ranges));
    const current = matches[findPos] && rangeFor(matches[findPos]);
    if (current)
      CSS.highlights.set("studioframe-find-current", new Highlight(current));
    return () => {
      CSS.highlights.delete("studioframe-find");
      CSS.highlights.delete("studioframe-find-current");
    };
  }, [doc, findOpen, findText, matches, findPos, view]);
  useEffect(() => {
    if (view !== "write") return;
    const el = stageRef.current;
    if (!el) return;
    const fit = () => {
      const geometry = pageGeometry(docRef.current),
        mobile = el.clientWidth < 600;
      const scale =
        zoomMode === "fit"
          ? Math.min(
              1,
              Math.max(
                mobile ? 0.75 : 0.38,
                (el.clientWidth - 64) / ((geometry.width * 4) / 3),
              ),
            )
          : Number(zoomMode);
      setZoom(scale);
      if (mobile && zoomMode === "fit")
        requestAnimationFrame(() => {
          el.scrollLeft = Math.max(0, ((geometry.left * 4) / 3) * scale - 24);
        });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [view, zoomMode, doc.settings?.paperSize, docRef]);
  useEffect(() => {
    if (!focusMode) return;
    document.documentElement.dataset.focus = "true";
    const exit = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !suggestions.length &&
        !findOpen &&
        !document.querySelector("dialog[open], [role=menu]")
      )
        setFocusMode(false);
    };
    window.addEventListener("keydown", exit);
    return () => {
      delete document.documentElement.dataset.focus;
      window.removeEventListener("keydown", exit);
    };
  }, [focusMode, suggestions.length, findOpen]);

  const changeDoc = useCallback(
    (next: ScreenplayDoc) => {
      if (editable) commit(next);
    },
    [editable, commit],
  );
  const apply = useCallback(
    (result: EditResult | null) => {
      if (!result || !editable) return;
      const blocks = docRef.current.settings?.sceneNumbers
        ? assignSceneNumbers(result.blocks)
        : result.blocks;
      commit({ ...docRef.current, blocks }, { focus: result.focus });
      setActiveId(result.focus.id);
      lastOffset.current = result.focus.offset;
    },
    [editable, commit, docRef],
  );
  const applyBlocks = (
    blocks: Block[],
    focusId?: string,
    nextDoc: ScreenplayDoc = docRef.current,
  ) => {
    if (!editable) return;
    const next = nextDoc.settings?.sceneNumbers
      ? assignSceneNumbers(blocks)
      : blocks;
    commit(
      { ...nextDoc, blocks: next },
      focusId ? { focus: { id: focusId, offset: 0 } } : {},
    );
    if (focusId) {
      setActiveId(focusId);
      setInspectedScene(null);
    }
  };
  const jump = (id: string, offset = 0) => {
    setView("write");
    setActiveId(id);
    setInspectedScene(null);
    lastOffset.current = offset;
    pendingFocusRef.current = { id, offset };
    jumpAfterRender.current = true;
    setFocusTick((n) => n + 1);
    setNavDrawer(false);
  };
  const showCharacter = (name: string) => {
    setSelectedCharacter(name);
    setInspectorMode("character");
    setPanelOpen(true);
    setPanelDrawer(narrow);
    setNavDrawer(false);
  };
  const inspect = (id: string) => {
    setInspectedScene(id);
    setInspectorMode("scene");
    setPanelOpen(true);
    setPanelDrawer(narrow);
  };
  const closeTools = () => {
    setPanelOpen(false);
    setPanelDrawer(false);
  };
  const resumeWriting = () => {
    setView("write");
    setPanelDrawer(false);
    if (activeId) jump(activeId, lastOffset.current);
  };
  const showHistory = () => {
    setHistoryKey((n) => n + 1);
    setHistoryOpen(true);
  };
  const readElement = (element: HTMLElement) => {
    const id = element.dataset.blockId!,
      block = docRef.current.blocks.find((b) => b.id === id);
    if (!block) return null;
    const start = fragmentStart(element),
      end = fragmentEnd(element),
      local = element.textContent ?? "";
    return {
      id,
      block,
      start,
      text: block.text.slice(0, start) + local + block.text.slice(end),
      offset: start + (getCaretOffset(element) ?? local.length),
      local,
    };
  };
  const onInput = (event: React.FormEvent<HTMLDivElement>) => {
    if (!editable) return;
    const element = blockOf(event.target);
    if (!element) return;
    const value = readElement(element);
    if (!value) return;
    if (view === "write") typewriter.input(event.nativeEvent);
    const composing =
      "isComposing" in event.nativeEvent && event.nativeEvent.isComposing;
    const result = composing
      ? {
          blocks: docRef.current.blocks.map((b) =>
            b.id === value.id ? { ...b, text: value.text } : b,
          ),
          focus: { id: value.id, offset: value.offset },
          changed: true,
        }
      : applyTyping(docRef.current.blocks, value.id, value.text, value.offset);
    if (!result) return;
    const updated = result.blocks.find((b) => b.id === value.id)!;
    if (updated.text !== value.text) {
      element.textContent = updated.text.slice(
        value.start,
        value.start + value.local.length,
      );
      setCaretOffset(element, Math.max(0, result.focus.offset - value.start));
    }
    element.dataset.fragmentEnd = String(
      value.start + (element.textContent ?? "").length,
    );
    lastOffset.current = result.focus.offset;
    commit(
      { ...docRef.current, blocks: result.blocks },
      {
        typingKey: value.id,
        ...(updated.type !== value.block.type ? { focus: result.focus } : {}),
      },
    );
    setSuggestions(
      suggestElements({ ...docRef.current, blocks: result.blocks }, value.id),
    );
    setSuggestionIndex(-1);
  };
  const acceptSuggestion = (text: string) => {
    if (!activeId || !editable) return;
    applyBlocks(
      docRef.current.blocks.map((b) =>
        b.id === activeId ? { ...b, text } : b,
      ),
      activeId,
    );
    pendingFocusRef.current = { id: activeId, offset: text.length };
    lastOffset.current = text.length;
    setSuggestions([]);
    setFocusTick((n) => n + 1);
  };
  const moveCaret = (element: HTMLElement, dir: 1 | -1) => {
    const all = Array.from(
      sheetRef.current?.querySelectorAll<HTMLElement>("[data-block-id]") ?? [],
    );
    const target = all[all.indexOf(element) + dir];
    if (!target) return false;
    setCaretOffset(target, dir === 1 ? 0 : (target.textContent ?? "").length);
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
    return true;
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing) return;
    const mod = event.metaKey || event.ctrlKey,
      lower = event.key.toLowerCase(),
      element = blockOf(event.target);
    if ((event.target as HTMLElement).closest("dialog")) return;
    if (
      editable &&
      view === "write" &&
      element &&
      sheetRef.current?.contains(element)
    )
      typewriter.keyDown(event.nativeEvent);
    if (mod && !event.altKey && lower === "s") {
      event.preventDefault();
      if (view === "characters") void characterNotebook.flush();
      if (editable) {
        if (event.shiftKey) setVersionOpen(true);
        else void save();
      }
      return;
    }
    if (
      view === "write" &&
      mod &&
      !event.altKey &&
      (lower === "f" || lower === "h")
    ) {
      event.preventDefault();
      setFindOpen(true);
      requestAnimationFrame(() => findRef.current?.focus());
      return;
    }
    if (event.key === "Escape") {
      if (suggestions.length) setSuggestions([]);
      else if (findOpen) setFindOpen(false);
      else if (focusMode) setFocusMode(false);
      return;
    }
    const formTarget = (event.target as HTMLElement).closest(
      "input,textarea,select",
    );
    if (
      editable &&
      mod &&
      !event.altKey &&
      !formTarget &&
      (lower === "z" || lower === "y")
    ) {
      event.preventDefault();
      if (lower === "y" || event.shiftKey) redo();
      else undo();
      return;
    }
    if (!element || !editable) return;
    const id = element.dataset.blockId!;
    if (event.altKey && !mod && TYPE_KEYS[event.key]) {
      event.preventDefault();
      apply(setBlockType(docRef.current.blocks, id, TYPE_KEYS[event.key]));
      return;
    }
    if (
      suggestions.length &&
      (event.key === "ArrowDown" || event.key === "ArrowUp")
    ) {
      event.preventDefault();
      setSuggestionIndex((i) =>
        event.key === "ArrowDown"
          ? (i + 1) % suggestions.length
          : (i - 1 + suggestions.length) % suggestions.length,
      );
      return;
    }
    if (
      event.key === "Enter" &&
      suggestionIndex >= 0 &&
      suggestions[suggestionIndex]
    ) {
      event.preventDefault();
      acceptSuggestion(suggestions[suggestionIndex]);
      return;
    }
    const offset = caretOf(element);
    lastOffset.current = offset;
    if (mod && event.key === "Enter") {
      event.preventDefault();
      apply(insertPageBreak(docRef.current.blocks, id));
      return;
    }
    if (event.key === "Enter" && !event.shiftKey && !mod) {
      event.preventDefault();
      if (!isSelectionCollapsed()) document.execCommand("delete");
      const value = readElement(element);
      if (!value) return;
      const synced = applyTyping(
        docRef.current.blocks,
        id,
        value.text,
        value.offset,
      );
      apply(
        splitBlock(synced?.blocks ?? docRef.current.blocks, id, value.offset),
      );
      setSuggestions([]);
    } else if (event.key === "Tab") {
      event.preventDefault();
      apply(cycleBlockType(docRef.current.blocks, id, event.shiftKey ? -1 : 1));
      setSuggestions([]);
    } else if (
      event.key === "Backspace" &&
      isSelectionCollapsed() &&
      (getCaretOffset(element) ?? 1) === 0
    ) {
      event.preventDefault();
      if (offset === 0) apply(mergeWithPrevious(docRef.current.blocks, id));
      else
        apply({
          blocks: docRef.current.blocks.map((b) =>
            b.id === id
              ? {
                  ...b,
                  text: b.text.slice(0, offset - 1) + b.text.slice(offset),
                }
              : b,
          ),
          focus: { id, offset: offset - 1 },
        });
    } else if (
      event.key === "Delete" &&
      isSelectionCollapsed() &&
      (getCaretOffset(element) ?? 0) === (element.textContent ?? "").length
    ) {
      event.preventDefault();
      const b = docRef.current.blocks.find((b) => b.id === id)!;
      if (offset === b.text.length)
        apply(mergeWithNext(docRef.current.blocks, id));
      else
        apply({
          blocks: docRef.current.blocks.map((b) =>
            b.id === id
              ? {
                  ...b,
                  text: b.text.slice(0, offset) + b.text.slice(offset + 1),
                }
              : b,
          ),
          focus: { id, offset },
        });
    } else if (
      (event.key === "ArrowDown" || event.key === "ArrowUp") &&
      !event.shiftKey &&
      !mod &&
      isSelectionCollapsed()
    ) {
      const direction = event.key === "ArrowDown" ? 1 : -1;
      if (
        caretOnEdgeLine(element, direction === 1 ? "last" : "first") &&
        moveCaret(element, direction)
      )
        event.preventDefault();
    } else if (
      event.key === "Enter" &&
      event.shiftKey &&
      !["action", "dialogue", "general", "lyric"].includes(
        element.dataset.type ?? "",
      )
    )
      event.preventDefault();
  };
  const onPaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    const element = blockOf(event.target);
    if (!element) return;
    event.preventDefault();
    if (!editable) return;
    const text = event.clipboardData.getData("text/plain");
    if (!text) return;
    if (!isSelectionCollapsed()) document.execCommand("delete");
    const value = readElement(element);
    if (!value) return;
    const synced = docRef.current.blocks.map((b) =>
        b.id === value.id ? { ...b, text: value.text } : b,
      ),
      result = pasteLines(synced, value.id, value.offset, text);
    if (!result) return;
    let blocks = result.blocks;
    for (const b of result.blocks) {
      const typed = applyTyping(blocks, b.id, b.text, b.text.length);
      if (typed?.changed) blocks = typed.blocks;
    }
    apply({ ...result, blocks });
  };
  const onFocus = (event: React.FocusEvent<HTMLDivElement>) => {
    const element = blockOf(event.target);
    if (!element) return;
    const id = element.dataset.blockId!;
    setActiveId(id);
    setInspectedScene(null);
    lastOffset.current = caretOf(element);
    setSuggestions(editable ? suggestElements(docRef.current, id) : []);
    setSuggestionIndex(-1);
    const speaker = speakerAt(docRef.current.blocks, id);
    if (speaker) setSelectedCharacter(speaker);
  };
  const onBlur = (event: React.FocusEvent<HTMLDivElement>) => {
    if (!sheetRef.current?.contains(event.relatedTarget as Node))
      setSuggestions([]);
    const element = blockOf(event.target);
    if (!element || !editable) return;
    lastOffset.current = caretOf(element);
    const id = element.dataset.blockId!,
      b = docRef.current.blocks.find((b) => b.id === id);
    if (b?.type === "parenthetical" && b.text && !b.text.endsWith(")"))
      changeDoc({
        ...docRef.current,
        blocks: docRef.current.blocks.map((b) =>
          b.id === id ? { ...b, text: b.text + ")" } : b,
        ),
      });
  };

  const insertScene = () => {
    const next = addScene(docRef.current.blocks, activeSceneId);
    applyBlocks(next.blocks, next.focusId);
    jump(next.focusId);
  };
  const sceneAction = (id: string, action: SceneAction) => {
    if (action === "inspect") {
      inspect(id);
      return;
    }
    if (!editable) return;
    if (action === "delete" || action === "merge") {
      setConfirmation({ id, action });
      return;
    }
    if (action === "duplicate") {
      const next = duplicateScene(docRef.current.blocks, id);
      if (next) {
        const note = docRef.current.workspace?.scenes?.[id];
        applyBlocks(next.blocks, next.sceneId, {
          ...docRef.current,
          workspace: {
            ...docRef.current.workspace,
            scenes: {
              ...docRef.current.workspace?.scenes,
              ...(note ? { [next.sceneId]: { ...note } } : {}),
            },
          },
        });
        jump(next.sceneId);
      }
      return;
    }
    const next = moveScene(docRef.current.blocks, id, action === "up" ? -1 : 1);
    if (next) applyBlocks(next, id);
  };
  const reorder = (id: string, beforeId: string) => {
    if (!editable || id === beforeId) return;
    const target = docRef.current.workspace?.scenes?.[beforeId];
    const next = {
      ...docRef.current,
      workspace: {
        ...docRef.current.workspace,
        scenes: {
          ...docRef.current.workspace?.scenes,
          [id]: {
            ...docRef.current.workspace?.scenes?.[id],
            actId: target?.actId ?? "",
            sequenceId: target?.sequenceId ?? "",
          },
        },
      },
    };
    applyBlocks(moveSceneBefore(docRef.current.blocks, id, beforeId), id, next);
  };
  const confirmSceneAction = () => {
    if (!confirmation || !editable) return;
    const { id, action } = confirmation,
      current = docRef.current;
    if (action === "delete") {
      const notes = { ...current.workspace?.scenes };
      delete notes[id];
      applyBlocks(deleteScene(current.blocks, id), undefined, {
        ...current,
        workspace: { ...current.workspace, scenes: notes },
      });
    } else {
      const next = mergeSceneWithPrevious(current.blocks, id);
      if (next) {
        const ranges = sceneSlices(current.blocks),
          previous = ranges[ranges.findIndex((r) => r.id === id) - 1]?.id;
        const note = current.workspace?.scenes?.[id],
          old = current.workspace?.scenes?.[previous] ?? {};
        const joined = [
          old.notes,
          note?.synopsis,
          note?.notes,
          note?.beat,
          note?.plotPoint,
          note?.arc,
        ]
          .filter(Boolean)
          .join("\n\n");
        if (joined.length > 10000) {
          toast.show(
            "These notes are too long to merge. Shorten them before merging scenes.",
            "error",
          );
          return;
        }
        const notes = {
          ...current.workspace?.scenes,
          [previous]: { ...old, notes: joined },
        };
        delete notes[id];
        applyBlocks(next, previous, {
          ...current,
          workspace: { ...current.workspace, scenes: notes },
        });
      }
    }
    setConfirmation(null);
  };
  const splitCurrentScene = () => {
    if (!activeId || !editable) return;
    let blocks = docRef.current.blocks,
      id = activeId;
    const b = blocks.find((b) => b.id === id);
    if (!b || b.type === "scene_heading") return;
    if (lastOffset.current > 0 && lastOffset.current < b.text.length) {
      const split = splitBlock(blocks, id, lastOffset.current);
      if (split) {
        blocks = split.blocks.map((x) =>
          x.id === split.focus.id ? { ...x, type: b.type } : x,
        );
        id = split.focus.id;
      }
    }
    const next = splitSceneAt(blocks, id);
    if (next) {
      applyBlocks(next.blocks, next.sceneId);
      jump(next.sceneId);
    }
  };
  const dualDialogue = () => {
    if (!activeId) return;
    const next = setDualDialogue(docRef.current.blocks, activeId);
    if (!next) {
      toast.show(
        "Choose the second of two adjacent character and dialogue groups.",
        "error",
      );
      return;
    }
    applyBlocks(next.blocks, activeId);
    toast.show(
      next.enabled
        ? "Dual dialogue enabled."
        : "Returned to single-column dialogue.",
    );
  };
  const toggleNumbers = () => {
    if (!editable) return;
    const enabled = !docRef.current.settings?.sceneNumbers;
    applyBlocks(
      enabled
        ? assignSceneNumbers(docRef.current.blocks)
        : clearSceneNumbers(docRef.current.blocks),
      undefined,
      {
        ...docRef.current,
        settings: { ...docRef.current.settings, sceneNumbers: enabled },
      },
    );
  };
  const renameEverywhere = () => {
    if (!renaming || !editable || !renameTo.trim()) return;
    const name = normalizeCue(renameTo),
      result = renameStudioCharacter(docRef.current, renaming, name);
    if (!result) {
      toast.show(
        "Choose a unique character name, up to 60 characters.",
        "error",
      );
      return;
    }
    changeDoc(result);
    setSelectedCharacter(name);
    setRenaming(null);
    toast.show("Character renamed throughout this draft.");
  };
  const goToMatch = (position: number) => {
    if (!matches.length) return;
    const index =
      ((position % matches.length) + matches.length) % matches.length;
    setFindPos(index);
    jump(matches[index].blockId, matches[index].index);
  };
  const replaceMatches = () => {
    const result = replaceAll(
      docRef.current.blocks,
      findText,
      replaceText,
      matchCase,
    );
    if (result.count) {
      applyBlocks(result.blocks);
      toast.show(`Replaced ${result.count} matches.`);
    }
  };
  const exportDocument = async (format: string) => {
    const anchor = document.createElement("a");
    if (format !== "pdf") {
      const current = {
        ...docRef.current,
        titlePage: {
          title: titleRef.current,
          ...docRef.current.titlePage,
        },
      };
      const text =
        format === "fdx"
          ? serializeFdx(current)
          : format === "fountain"
            ? serializeFountain(current)
            : renderPlainText(current);
      const url = URL.createObjectURL(
        new Blob([text], {
          type:
            format === "fdx"
              ? "application/xml;charset=utf-8"
              : "text/plain;charset=utf-8",
        }),
      );
      anchor.href = url;
      anchor.download =
        (titleRef.current
          .replace(/[^\p{L}\p{N}]+/gu, "-")
          .replace(/^-+|-+$/g, "") || "screenplay") +
        "." +
        format;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    if (!(await save())) {
      toast.show(
        "PDF export needs a saved draft. You can still download the current text, Fountain, or Final Draft file.",
        "error",
      );
      return;
    }
    anchor.href = `/api/scripts/${scriptId}/export?format=pdf`;
    anchor.download = "";
    anchor.click();
  };
  const toggleLock = async () => {
    if (!canLock || archived) return;
    if (!(await save())) return;
    try {
      const result = await scriptApi.setLocked(scriptId, !locked);
      controller.setLocked(result.locked);
    } catch (error) {
      toast.show(
        error instanceof Error
          ? error.message
          : "The lock could not be changed.",
        "error",
      );
    }
  };
  const saveVersion = async () => {
    setVersionBusy(true);
    const ok = await save({
      manual: true,
      label: versionLabel.trim() || undefined,
    });
    setVersionBusy(false);
    if (ok) {
      setVersionOpen(false);
      setVersionLabel("");
      toast.show("Draft checkpoint saved.");
    }
  };
  const statusLabels: Record<SaveStatus, string> = {
    saved: "All changes saved",
    dirty: "Unsaved changes",
    saving: "Saving…",
    offline: "Offline · retrying",
    conflict: "Changes need review",
    error: message ?? "Could not save",
  };
  const nav = (
    <Navigator
      doc={doc}
      activeSceneId={activeSceneId}
      editable={editable}
      onJumpScene={(id) => jump(id)}
      onAddScene={insertScene}
      onAction={sceneAction}
      onReorder={reorder}
      onCharacter={showCharacter}
      onOutline={() => {
        setInspectorMode("outline");
        setPanelOpen(true);
        setPanelDrawer(narrow);
        setNavDrawer(false);
      }}
      onCollapse={() => (narrow ? setNavDrawer(false) : setNavOpen(false))}
    />
  );
  const inspector = (
    <WritingTools
      doc={doc}
      sceneId={inspectorSceneId}
      character={
        selectedCharacter ?? (activeId ? speakerAt(doc.blocks, activeId) : null)
      }
      mode={inspectorMode}
      editable={editable}
      canEditBreakdown={canEditBreakdown && !archived}
      projectId={projectId}
      scriptId={scriptId}
      onMode={setInspectorMode}
      onCharacter={showCharacter}
      onChange={(update) => {
        if (!editable) return false;
        const next = update(docRef.current);
        if (!next) return false;
        commit(next);
        return true;
      }}
      onJump={(id) => {
        jump(id);
        setPanelDrawer(false);
      }}
      onClose={closeTools}
      onInspect={inspect}
      onSelectScene={setInspectedScene}
      onFollow={() => setInspectedScene(null)}
      following={!inspectedScene}
      onMove={sceneAction}
      onReorder={reorder}
      onAddScene={() => {
        insertScene();
        setPanelDrawer(false);
      }}
      onFullView={(next) => {
        setView(next);
        setPanelDrawer(false);
        setSuggestions([]);
      }}
      onResume={resumeWriting}
      saveFirst={save}
      compact={narrow}
    />
  );

  return (
    <div
      className={cn(styles.workspace, focusMode && styles.focusWorkspace)}
      data-revision-color={draft?.color ?? "white"}
      data-screenplay-view={view}
      onKeyDown={onKeyDown}
    >
      <header className={styles.documentHeader}>
        <div className={styles.titleGroup}>
          <FileText size={17} />
          <input
            aria-label="Screenplay title"
            value={title}
            maxLength={120}
            disabled={!editable}
            onChange={(e) =>
              commit(docRef.current, {
                title: e.target.value,
                typingKey: "document-title",
              })
            }
          />
          <button
            type="button"
            className={styles.draftBadge}
            onClick={() => setSetupOpen(true)}
          >
            {draft?.label || DRAFT_LABELS[draft?.status ?? "writing"]}
            <ChevronDown size={10} />
          </button>
        </div>
        <nav className={styles.viewTabs} aria-label="Screenplay views">
          {(
            [
              { key: "write", label: "Write", icon: BookOpen },
              { key: "outline", label: "Outline", icon: Layers },
              { key: "characters", label: "Characters", icon: Users },
              { key: "breakdown", label: "Elements", icon: ListTree },
            ] as const
          ).map((v) => (
            <button
              type="button"
              key={v.key}
              aria-pressed={view === v.key}
              onClick={() => {
                if (v.key === "write") resumeWriting();
                else setView(v.key);
                setPanelDrawer(false);
                setNavDrawer(false);
                setSuggestions([]);
              }}
            >
              <v.icon size={14} />
              <span>{v.label}</span>
            </button>
          ))}
        </nav>
        <div className={styles.documentActions}>
          <span
            className={styles.saveStatus}
            data-status={status}
            role="status"
            data-testid="save-status"
          >
            {status === "saved" && <Check size={12} />}
            <span>{statusLabels[status]}</span>
          </span>
          <Menu
            label="Export screenplay"
            trigger={
              <>
                <Download size={14} />
                <span>Export</span>
                <ChevronDown size={10} />
              </>
            }
            entries={[
              {
                kind: "item",
                label: "PDF document",
                icon: <Download size={14} />,
                onSelect: () => void exportDocument("pdf"),
              },
              {
                kind: "item",
                label: "Final Draft (.fdx)",
                icon: <Download size={14} />,
                onSelect: () => void exportDocument("fdx"),
              },
              {
                kind: "item",
                label: "Fountain (.fountain)",
                icon: <Download size={14} />,
                onSelect: () => void exportDocument("fountain"),
              },
              {
                kind: "item",
                label: "Plain text (.txt)",
                icon: <Download size={14} />,
                onSelect: () => void exportDocument("txt"),
              },
            ]}
          />
        </div>
      </header>
      <div
        className={styles.formatBar}
        style={view === "characters" ? { display: "none" } : undefined}
        role="toolbar"
        aria-label="Screenplay tools"
      >
        <IconButton
          label={navOpen && !narrow ? "Hide navigator" : "Show navigator"}
          active={(navOpen && !narrow) || navDrawer}
          onClick={() =>
            narrow ? setNavDrawer((v) => !v) : setNavOpen((v) => !v)
          }
        >
          <PanelLeft size={16} />
        </IconButton>
        {view === "write" && (
          <button
            type="button"
            className={styles.storyToolsToggle}
            aria-label={toolsVisible ? "Hide story tools" : "Show story tools"}
            aria-expanded={toolsVisible}
            onClick={() => {
              if (narrow) setPanelDrawer((v) => !v);
              else setPanelOpen((v) => !v);
            }}
          >
            <PanelRight size={16} />
            <span>Story tools</span>
          </button>
        )}
        <span className={styles.toolDivider} />
        <IconButton
          label="Undo"
          shortcut="Ctrl+Z"
          disabled={!editable || !controller.canUndo}
          onClick={undo}
        >
          <Undo2 size={15} />
        </IconButton>
        <IconButton
          label="Redo"
          shortcut="Ctrl+Shift+Z"
          disabled={!editable || !controller.canRedo}
          onClick={redo}
        >
          <Redo2 size={15} />
        </IconButton>
        <IconButton
          label="Find and replace"
          shortcut="Ctrl+F"
          active={findOpen}
          onClick={() => {
            setFindOpen((v) => !v);
            requestAnimationFrame(() => findRef.current?.focus());
          }}
        >
          <Search size={15} />
        </IconButton>
        {view === "write" && (
          <>
            <span className={styles.toolDivider} />
            <select
              aria-label="Screenplay element"
              disabled={!editable || !activeBlock}
              value={activeBlock?.type ?? "action"}
              onChange={(e) =>
                activeId &&
                apply(
                  setBlockType(
                    docRef.current.blocks,
                    activeId,
                    e.target.value as ElementType,
                  ),
                )
              }
            >
              {ELEMENT_TYPES.filter((t) => t !== "page_break").map((t) => (
                <option key={t} value={t}>
                  {ELEMENT_LABELS[t]}
                </option>
              ))}
            </select>
            <span className={styles.elementShortcut}>Tab to switch</span>
            <span className={styles.toolDivider} />
            <select
              aria-label="Screenplay zoom"
              value={zoomMode}
              onChange={(e) => setZoomMode(e.target.value)}
            >
              <option value="fit">Fit · {Math.round(zoom * 100)}%</option>
              <option value=".75">75%</option>
              <option value="1">100%</option>
              <option value="1.25">125%</option>
            </select>
          </>
        )}
        <span className={styles.formatSpacer} />
        {view === "write" && (
          <IconButton
            label="Typewriter sound"
            title={
              typewriter.enabled
                ? "Turn off typewriter sound"
                : "Turn on typewriter sound"
            }
            active={typewriter.enabled}
            data-testid="typewriter-toggle"
            onMouseDown={(event) => {
              if (sheetRef.current?.contains(document.activeElement))
                event.preventDefault();
            }}
            onClick={() => {
              if (!typewriter.toggle())
                toast.show(
                  "Typewriter sound is not available in this browser.",
                  "info",
                );
            }}
          >
            {typewriter.enabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </IconButton>
        )}
        <button
          type="button"
          className={styles.setupLink}
          onClick={() => setSetupOpen(true)}
        >
          {doc.settings?.paperSize === "a4" ? "A4" : "US Letter"}
          <ChevronDown size={10} />
        </button>
        {collab && (
          <CollabPanel
            compact
            scriptId={scriptId}
            access={collab}
            archived={archived}
            anchor={
              activeBlock
                ? {
                    id: activeBlock.id,
                    label: `${ELEMENT_LABELS[activeBlock.type]}: ${activeBlock.text.slice(0, 40) || "(empty)"}`,
                  }
                : null
            }
            onJump={(id) => jump(id)}
          />
        )}
        <IconButton
          label={focusMode ? "Leave focus mode" : "Enter focus mode"}
          active={focusMode}
          onClick={() => setFocusMode((v) => !v)}
        >
          <FocusIcon size={16} />
        </IconButton>
        <Menu
          label="Screenplay options"
          trigger={<Ellipsis size={17} />}
          entries={[
            menuLabel("Document"),
            {
              kind: "item",
              label: "Typewriter sound",
              icon: <Volume2 size={15} />,
              checked: typewriter.enabled,
              onSelect: () => {
                if (!typewriter.toggle())
                  toast.show(
                    "Typewriter sound is not available in this browser.",
                    "info",
                  );
              },
            },
            {
              kind: "item",
              label: "Title page",
              icon: <FileText size={15} />,
              onSelect: () => setTitleOpen(true),
            },
            {
              kind: "item",
              label: "Draft and page setup",
              icon: <Settings2 size={15} />,
              onSelect: () => setSetupOpen(true),
            },
            {
              kind: "item",
              label: focusMode ? "Leave focus mode" : "Enter focus mode",
              icon: <FocusIcon size={15} />,
              onSelect: () => setFocusMode((v) => !v),
            },
            {
              kind: "item",
              label: "Version history",
              icon: <HistoryIcon size={15} />,
              onSelect: showHistory,
            },
            ...(editable
              ? [
                  {
                    kind: "item" as const,
                    label: "Save a draft checkpoint",
                    icon: <Save size={15} />,
                    onSelect: () => setVersionOpen(true),
                  },
                  {
                    kind: "item" as const,
                    label: "Import into this screenplay",
                    icon: <Upload size={15} />,
                    onSelect: () => setImportOpen(true),
                  },
                  menuSeparator,
                  menuLabel("Structure"),
                  {
                    kind: "item" as const,
                    label: "Add scene",
                    icon: <Plus size={15} />,
                    onSelect: insertScene,
                  },
                  {
                    kind: "item" as const,
                    label: "Split scene at cursor",
                    icon: <Split size={15} />,
                    disabled:
                      !activeBlock || activeBlock.type === "scene_heading",
                    onSelect: splitCurrentScene,
                  },
                  {
                    kind: "item" as const,
                    label: "Toggle dual dialogue",
                    icon: <Columns2 size={15} />,
                    onSelect: dualDialogue,
                  },
                  {
                    kind: "item" as const,
                    label: "Scene numbers",
                    icon: <ListTree size={15} />,
                    checked: !!doc.settings?.sceneNumbers,
                    onSelect: toggleNumbers,
                  },
                  ...(selectedCharacter
                    ? [
                        {
                          kind: "item" as const,
                          label: `Rename ${selectedCharacter}`,
                          icon: <Users size={15} />,
                          onSelect: () => {
                            setRenaming(selectedCharacter);
                            setRenameTo(selectedCharacter);
                          },
                        },
                      ]
                    : []),
                ]
              : []),
            menuSeparator,
            {
              kind: "item",
              label: "Keyboard shortcuts",
              icon: <Keyboard size={15} />,
              onSelect: () => setShortcutsOpen(true),
            },
            {
              kind: "item",
              label: "Print preview",
              icon: <Printer size={15} />,
              onSelect: () =>
                void save().then((ok) => {
                  if (ok)
                    router.push(
                      `/projects/${projectId}/screenplay/${scriptId}/print`,
                    );
                }),
            },
            ...(canLock && !archived
              ? [
                  {
                    kind: "item" as const,
                    label: locked ? "Unlock screenplay" : "Lock screenplay",
                    icon: locked ? <Unlock size={15} /> : <Lock size={15} />,
                    onSelect: () => void toggleLock(),
                  },
                ]
              : []),
          ]}
        />
      </div>
      {(locked || archived || !canEdit) && (
        <Banner tone="info">
          {archived
            ? "This project is archived."
            : locked
              ? "This screenplay is locked for production."
              : "You have read access to this screenplay."}{" "}
          {locked && canLock && !archived && (
            <button
              type="button"
              className={styles.textLink}
              onClick={() => void toggleLock()}
            >
              Unlock to edit
            </button>
          )}
        </Banner>
      )}
      {status === "conflict" && (
        <Banner
          tone="error"
          action={<Button onClick={reload}>Review latest version</Button>}
        >
          Another writer saved a newer draft. Your changes were preserved in
          version history. Load the latest draft before continuing.
        </Banner>
      )}
      {status === "error" && message && <Banner tone="error">{message}</Banner>}
      {findOpen && (
        <div className={styles.findBar} role="search" data-testid="find-bar">
          <Input
            ref={findRef}
            aria-label="Find"
            placeholder="Find in screenplay…"
            value={findText}
            onChange={(e) => {
              setFindText(e.target.value);
              setFindPos(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                goToMatch(e.shiftKey ? findPos - 1 : findPos + 1);
              }
            }}
          />
          {editable && (
            <Input
              aria-label="Replace with"
              placeholder="Replace with…"
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
            />
          )}
          <label>
            <input
              type="checkbox"
              checked={matchCase}
              onChange={(e) => setMatchCase(e.target.checked)}
            />
            Match case
          </label>
          <span role="status" data-testid="find-count">
            {findText
              ? `${matches.length ? findPos + 1 : 0} / ${matches.length}`
              : ""}
          </span>
          <IconButton
            label="Previous match"
            disabled={!matches.length}
            onClick={() => goToMatch(findPos - 1)}
          >
            <ArrowUp size={14} />
          </IconButton>
          <IconButton
            label="Next match"
            disabled={!matches.length}
            onClick={() => goToMatch(findPos + 1)}
          >
            <ArrowDown size={14} />
          </IconButton>
          {editable && (
            <Button disabled={!matches.length} onClick={replaceMatches}>
              Replace all
            </Button>
          )}
          <IconButton
            label="Close find and replace"
            onClick={() => setFindOpen(false)}
          >
            <X size={14} />
          </IconButton>
        </div>
      )}
      <div
        className={styles.workspaceBody}
        style={
          {
            "--writing-columns": `${view === "write" && navOpen && !narrow ? "230px " : ""}minmax(0,1fr)${panelOpen && !narrow && view === "write" ? " auto" : ""}`,
          } as React.CSSProperties
        }
      >
        {view === "write" && navOpen && !narrow && (
          <div className={styles.navigatorDock} data-writing-navigator="">
            {nav}
          </div>
        )}
        <div className={styles.viewCanvas}>
          {view === "write" ? (
            <div className={styles.canvas} ref={stageRef} data-testid="stage">
              <div className={styles.paperStack} style={{ zoom }}>
                <TitlePageView doc={{ ...doc, blocks: [] }} />
                <div
                  key={epoch}
                  ref={sheetRef}
                  role="document"
                  aria-label="Screenplay"
                  data-testid="sheet"
                  onInput={onInput}
                  onCompositionEnd={onInput}
                  onPaste={onPaste}
                  onFocus={onFocus}
                  onBlur={onBlur}
                  onClick={(e) => {
                    const el = blockOf(e.target);
                    if (el) {
                      lastOffset.current = caretOf(el);
                      const b = docRef.current.blocks.find(
                        (b) => b.id === el.dataset.blockId,
                      );
                      if (b?.type === "character") {
                        setSelectedCharacter(normalizeCue(b.text));
                      }
                    }
                  }}
                >
                  <PaginatedPages doc={doc} editable={editable} />
                </div>
              </div>
            </div>
          ) : view === "outline" ? (
            <StoryBoard
              doc={doc}
              editable={editable}
              onChange={changeDoc}
              onInspect={(id) => {
                jump(id);
                inspect(id);
              }}
              onWrite={(id) => jump(id)}
            />
          ) : view === "characters" ? (
            <CharacterWorkspace
              projectId={projectId}
              doc={doc}
              editable={editable}
              onChange={changeDoc}
              onWrite={(id) => jump(id)}
              selected={selectedCharacter}
              onSelect={setSelectedCharacter}
              status={status}
              onSave={save}
              notebook={characterNotebook}
            />
          ) : (
            <ScreenplayBreakdown
              projectId={projectId}
              scriptId={scriptId}
              editable={canEditBreakdown && !archived}
              archived={archived}
              saveFirst={save}
            />
          )}
        </div>
        {panelOpen && !narrow && view === "write" && (
          <ResizableStoryDock>{inspector}</ResizableStoryDock>
        )}
      </div>
      <footer
        className={styles.statusBar}
        style={view === "characters" ? { display: "none" } : undefined}
      >
        <span>
          <span className={styles.connectionDot} data-status={status} />
          {status === "offline" ? "Reconnecting" : "Connected"}
          <span className={styles.statusSeparator}>/</span>v{revision}
        </span>
        <span>
          {scenes.length} scenes
          <span className={styles.statusSeparator}>·</span>
          {wordCount(doc).toLocaleString()} words
          <span className={styles.statusSeparator}>·</span>
          <span data-testid="runtime">~{pag.runtimeMinutes} min</span>
        </span>
        <span>
          <span data-testid="page-info">
            Page {currentPage} of {pag.pages}
          </span>
          <button
            type="button"
            aria-label="Keyboard shortcuts"
            onClick={() => setShortcutsOpen(true)}
          >
            <Keyboard size={13} />
          </button>
        </span>
      </footer>
      {view === "write" && suggestions.length > 0 && editable && (
        <div
          className={styles.suggestions}
          role="listbox"
          aria-label="Screenplay completions"
          data-testid="suggestions"
        >
          <span>
            {activeBlock?.type === "character"
              ? "CHARACTERS"
              : activeBlock?.type === "transition"
                ? "TRANSITIONS"
                : "SCENE HEADING"}
          </span>
          {suggestions.map((text, index) => (
            <button
              type="button"
              role="option"
              key={text}
              aria-selected={index === suggestionIndex}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => acceptSuggestion(text)}
            >
              {text}
              <small>↵</small>
            </button>
          ))}
          <p>↑ ↓ to choose · Enter to accept · Esc to dismiss</p>
        </div>
      )}
      <Dialog
        open={narrow && navDrawer}
        title="Screenplay navigator"
        onClose={() => setNavDrawer(false)}
      >
        {nav}
      </Dialog>
      <Dialog
        open={narrow && panelDrawer && view === "write"}
        title="Story tools"
        onClose={() => setPanelDrawer(false)}
      >
        {inspector}
      </Dialog>
      <HistoryDialog
        key={historyKey}
        scriptId={scriptId}
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        canRestore={canEdit && !locked && !archived}
        onRestored={adopt}
      />
      <ImportIntoDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        scriptId={scriptId}
        saveFirst={save}
      />
      <Dialog
        open={versionOpen}
        title="Save a draft checkpoint"
        onClose={() => setVersionOpen(false)}
        actions={
          <>
            <Button onClick={() => setVersionOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              loading={versionBusy}
              onClick={saveVersion}
            >
              Save version
            </Button>
          </>
        }
      >
        <p>
          Your screenplay, outline, character profiles, and draft settings are
          captured together.
        </p>
        <Field label="Version name">
          <Input
            autoFocus
            maxLength={80}
            value={versionLabel}
            onChange={(e) => setVersionLabel(e.target.value)}
            placeholder="Table read · Second draft"
          />
        </Field>
      </Dialog>
      <Dialog
        open={confirmation !== null}
        title={
          confirmation?.action === "delete"
            ? "Delete this scene?"
            : "Merge this scene with the previous one?"
        }
        onClose={() => setConfirmation(null)}
        actions={
          <>
            <Button onClick={() => setConfirmation(null)}>Cancel</Button>
            <Button
              variant={confirmation?.action === "delete" ? "danger" : "primary"}
              onClick={confirmSceneAction}
            >
              {confirmation?.action === "delete"
                ? "Delete scene"
                : "Merge scenes"}
            </Button>
          </>
        }
      >
        <p>
          {confirmation?.action === "delete"
            ? "This removes the scene and its writing notes. You can undo the change or restore a saved version."
            : "The scene's content and notes will join the previous scene. Review its production links after merging."}
        </p>
      </Dialog>
      <Dialog
        open={renaming !== null}
        title={`Rename ${renaming ?? "character"}`}
        onClose={() => setRenaming(null)}
        actions={
          <>
            <Button onClick={() => setRenaming(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!renameTo.trim()}
              onClick={renameEverywhere}
            >
              Rename everywhere
            </Button>
          </>
        }
      >
        <Field
          label="Character name"
          hint="Updates character cues, the profile, and relationships. Spoken dialogue and action stay as written."
        >
          <Input
            autoFocus
            maxLength={60}
            value={renameTo}
            onChange={(e) => setRenameTo(e.target.value)}
          />
        </Field>
      </Dialog>
      <Dialog
        open={titleOpen}
        title="Title page"
        onClose={() => setTitleOpen(false)}
        actions={
          <Button variant="primary" onClick={() => setTitleOpen(false)}>
            Done
          </Button>
        }
      >
        <div className={styles.dialogFields}>
          {TITLE_PAGE_KEYS.map((key) => (
            <Field key={key} label={TITLE_LABELS[key]}>
              {key === "contact" ? (
                <Textarea
                  rows={3}
                  disabled={!editable}
                  maxLength={500}
                  value={doc.titlePage[key] ?? ""}
                  onChange={(e) =>
                    changeDoc({
                      ...doc,
                      titlePage: { ...doc.titlePage, [key]: e.target.value },
                    })
                  }
                />
              ) : (
                <Input
                  disabled={!editable}
                  maxLength={500}
                  value={doc.titlePage[key] ?? ""}
                  onChange={(e) =>
                    changeDoc({
                      ...doc,
                      titlePage: { ...doc.titlePage, [key]: e.target.value },
                    })
                  }
                />
              )}
            </Field>
          ))}
        </div>
      </Dialog>
      <Dialog
        open={setupOpen}
        title="Draft and page setup"
        onClose={() => setSetupOpen(false)}
        actions={
          <>
            <Button
              onClick={() => {
                setSetupOpen(false);
                setVersionLabel(
                  draft?.label || DRAFT_LABELS[draft?.status ?? "writing"],
                );
                setVersionOpen(true);
              }}
              disabled={!editable}
            >
              Save checkpoint
            </Button>
            <Button variant="primary" onClick={() => setSetupOpen(false)}>
              Done
            </Button>
          </>
        }
      >
        <div className={styles.dialogFields}>
          <Field
            label="Paper format"
            hint="Applies to the editor, pagination, print, and PDF."
          >
            <Select
              value={doc.settings?.paperSize ?? "letter"}
              disabled={!editable}
              onChange={(e) =>
                changeDoc({
                  ...doc,
                  settings: {
                    ...doc.settings,
                    paperSize: e.target.value as "letter" | "a4",
                  },
                })
              }
            >
              <option value="letter">US Letter · 8.5 × 11 in</option>
              <option value="a4">A4 · 210 × 297 mm</option>
            </Select>
          </Field>
          <Field label="Draft status">
            <Select
              disabled={!editable}
              value={draft?.status ?? "writing"}
              onChange={(e) =>
                changeDoc({
                  ...doc,
                  settings: {
                    ...doc.settings,
                    draft: {
                      label: draft?.label ?? "",
                      color: draft?.color ?? "white",
                      status: e.target.value as DraftStatus,
                    },
                  },
                })
              }
            >
              {DRAFT_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {DRAFT_LABELS[value]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Draft name">
            <Input
              disabled={!editable}
              maxLength={80}
              value={draft?.label ?? ""}
              placeholder="Production draft · December"
              onChange={(e) =>
                changeDoc({
                  ...doc,
                  settings: {
                    ...doc.settings,
                    draft: {
                      status: draft?.status ?? "writing",
                      color: draft?.color ?? "white",
                      label: e.target.value,
                    },
                  },
                })
              }
            />
          </Field>
          <Field label="Revision color">
            <Select
              disabled={!editable}
              value={draft?.color ?? "white"}
              onChange={(e) =>
                changeDoc({
                  ...doc,
                  settings: {
                    ...doc.settings,
                    draft: {
                      status: draft?.status ?? "writing",
                      label: draft?.label ?? "",
                      color: e.target.value as (typeof DRAFT_COLORS)[number],
                    },
                  },
                })
              }
            >
              {DRAFT_COLORS.map((color) => (
                <option key={color}>{color}</option>
              ))}
            </Select>
          </Field>
          <label className={styles.checkRow}>
            <input
              type="checkbox"
              disabled={!editable}
              checked={!!doc.settings?.sceneNumbers}
              onChange={toggleNumbers}
            />
            Show stable production scene numbers
          </label>
          <p className={styles.muted}>
            New scenes receive lettered numbers after numbering begins. A
            screenplay lock prevents further edits until an authorized producer
            unlocks it.
          </p>
        </div>
      </Dialog>
      <Dialog
        open={shortcutsOpen}
        title="Keep your hands on the story"
        onClose={() => setShortcutsOpen(false)}
        actions={
          <Button onClick={() => setShortcutsOpen(false)}>
            Back to writing
          </Button>
        }
      >
        <dl className={styles.shortcuts}>
          {[
            ["Next logical element", "Enter"],
            ["Cycle element / reverse", "Tab / Shift Tab"],
            ["Save / named version", "Ctrl or ⌘ S / Shift S"],
            ["Undo / redo", "Ctrl or ⌘ Z / Shift Z"],
            ["Find / find and replace", "Ctrl or ⌘ F / H"],
            ["Page break", "Ctrl or ⌘ Enter"],
            ...Object.entries(TYPE_KEYS).map(([key, type]) => [
              ELEMENT_LABELS[type],
              `Alt ${key}`,
            ]),
            ["Dismiss completions or find", "Esc"],
          ].map(([label, key]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <kbd>{key}</kbd>
              </dd>
            </div>
          ))}
        </dl>
      </Dialog>
    </div>
  );
}
