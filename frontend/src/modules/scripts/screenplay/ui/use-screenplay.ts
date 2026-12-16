"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { History, type Focus } from "@/modules/scripts/screenplay/editing";
import {
  validateScreenplay,
  type ScreenplayDoc,
} from "@/modules/scripts/screenplay/model";
import type { ScriptView } from "@/modules/scripts/service";
import { assignSceneNumbers } from "@/modules/scripts/screenplay/outline";
import { ApiError, scriptApi } from "./script-api";

export type SaveStatus =
  | "saved"
  | "dirty"
  | "saving"
  | "offline"
  | "conflict"
  | "error";
type Snapshot = { doc: ScreenplayDoc; title: string };
type SaveOptions = { manual?: boolean; label?: string; keepalive?: boolean };

/** A single versioned document owns writing, outline, character profiles and draft settings. */
export function useScreenplay(
  scriptId: string,
  initial: {
    title: string;
    version: number;
    locked: boolean;
    doc: ScreenplayDoc;
  },
) {
  const [doc, setDoc] = useState(initial.doc),
    [title, setTitle] = useState(initial.title),
    [locked, setLocked] = useState(initial.locked);
  const [status, setStatus] = useState<SaveStatus>("saved"),
    [message, setMessage] = useState<string | null>(null),
    [epoch, setEpoch] = useState(0);
  const [revision, setRevision] = useState(initial.version);
  const [historyAvailability, setHistoryAvailability] = useState({
    canUndo: false,
    canRedo: false,
  });
  const docRef = useRef(doc),
    titleRef = useRef(title),
    versionRef = useRef(initial.version);
  const dirty = useRef(false),
    sequence = useRef(0),
    conflict = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    renderTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const saveRef = useRef<(opts?: SaveOptions) => Promise<boolean>>(
    async () => true,
  );
  const history = useRef(new History<Snapshot>({ doc, title }));
  const pendingFocus = useRef<Focus | null>(null);
  const captureSelection = useRef<() => void>(() => {});
  const lastEdit = useRef<{ key: string; at: number } | null>(null);

  const save = useCallback(
    async (opts: SaveOptions = {}): Promise<boolean> => {
      if (conflict.current) return false;
      if (inFlight.current) {
        await inFlight.current;
        return conflict.current ? false : saveRef.current(opts);
      }
      if (!dirty.current && !opts.manual) return true;
      const seq = sequence.current;
      setStatus("saving");
      const job = (async () => {
        try {
          const result = await scriptApi.save(
            scriptId,
            {
              baseVersion: versionRef.current,
              title: titleRef.current,
              content: docRef.current,
              manual: opts.manual,
              label: opts.label,
            },
            opts.keepalive,
          );
          versionRef.current = result.version;
          setRevision(result.version);
          if (sequence.current === seq) {
            dirty.current = false;
            setStatus("saved");
            setMessage(null);
          } else {
            setStatus("dirty");
            timer.current = setTimeout(() => void saveRef.current(), 0);
          }
          return true;
        } catch (error) {
          if (
            error instanceof ApiError &&
            error.status === 409 &&
            /someone else/i.test(error.message)
          ) {
            conflict.current = true;
            setStatus("conflict");
            setMessage(error.message);
          } else if (
            error instanceof ApiError &&
            error.status > 0 &&
            error.status < 500
          ) {
            setStatus("error");
            setMessage(error.message);
          } else {
            setStatus("offline");
            timer.current = setTimeout(() => void saveRef.current(), 5000);
          }
          return false;
        } finally {
          inFlight.current = null;
        }
      })();
      inFlight.current = job;
      return job;
    },
    [scriptId],
  );
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const markDirty = useCallback(() => {
    dirty.current = true;
    sequence.current++;
    setStatus((s) => (s === "conflict" || s === "saving" ? s : "dirty"));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void saveRef.current(), 1000);
  }, []);
  const commit = useCallback(
    (
      next: ScreenplayDoc,
      options: { focus?: Focus; typingKey?: string; title?: string } = {},
    ) => {
      if (conflict.current) return;
      const nextTitle = options.title ?? titleRef.current;
      const now = Date.now();
      const coalesce =
        !!options.typingKey &&
        lastEdit.current?.key === options.typingKey &&
        now - lastEdit.current.at < 1000;
      lastEdit.current = options.typingKey
        ? { key: options.typingKey, at: now }
        : null;
      const document = next.settings?.sceneNumbers
        ? { ...next, blocks: assignSceneNumbers(next.blocks) }
        : next;
      history.current.push({ doc: document, title: nextTitle }, coalesce);
      setHistoryAvailability({
        canUndo: history.current.canUndo,
        canRedo: history.current.canRedo,
      });
      docRef.current = document;
      titleRef.current = nextTitle;
      setTitle(nextTitle);
      if (renderTimer.current) clearTimeout(renderTimer.current);
      if (options.focus) pendingFocus.current = options.focus;
      if (options.typingKey && !options.focus)
        renderTimer.current = setTimeout(() => {
          captureSelection.current();
          setDoc(docRef.current);
        }, 160);
      else setDoc(document);
      markDirty();
    },
    [markDirty],
  );
  const restoreLocal = useCallback(
    (snapshot: Snapshot | null) => {
      if (!snapshot) return;
      captureSelection.current();
      docRef.current = snapshot.doc;
      titleRef.current = snapshot.title;
      setHistoryAvailability({
        canUndo: history.current.canUndo,
        canRedo: history.current.canRedo,
      });
      setDoc(snapshot.doc);
      setTitle(snapshot.title);
      setEpoch((n) => n + 1);
      markDirty();
    },
    [markDirty],
  );
  const undo = useCallback(
    () => restoreLocal(history.current.undo()),
    [restoreLocal],
  );
  const redo = useCallback(
    () => restoreLocal(history.current.redo()),
    [restoreLocal],
  );
  const adopt = useCallback((remote: ScriptView) => {
    const parsed = validateScreenplay(remote.content);
    if (!parsed.ok) {
      setStatus("error");
      setMessage(parsed.error);
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    if (renderTimer.current) clearTimeout(renderTimer.current);
    docRef.current = parsed.doc;
    titleRef.current = remote.title;
    versionRef.current = remote.version;
    dirty.current = false;
    conflict.current = false;
    history.current = new History({ doc: parsed.doc, title: remote.title });
    setHistoryAvailability({ canUndo: false, canRedo: false });
    setDoc(parsed.doc);
    setTitle(remote.title);
    setRevision(remote.version);
    setLocked(remote.locked);
    setEpoch((n) => n + 1);
    setStatus("saved");
    setMessage(null);
  }, []);
  const reload = useCallback(async () => {
    try {
      adopt(await scriptApi.get(scriptId));
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "The latest version could not be loaded.",
      );
    }
  }, [adopt, scriptId]);

  useEffect(() => {
    const flush = () => {
      if (dirty.current && !conflict.current)
        void saveRef.current({ keepalive: true });
    };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (dirty.current) {
        flush();
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const hidden = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("visibilitychange", hidden);
      if (timer.current) clearTimeout(timer.current);
      if (renderTimer.current) clearTimeout(renderTimer.current);
      flush();
    };
  }, [scriptId]);
  return {
    doc,
    docRef,
    title,
    titleRef,
    locked,
    setLocked,
    status,
    message,
    revision,
    epoch,
    save,
    commit,
    undo,
    redo,
    ...historyAvailability,
    pendingFocus,
    captureSelection,
    adopt,
    reload,
  };
}
