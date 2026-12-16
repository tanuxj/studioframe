"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ScriptView } from "@/modules/scripts/service";
import { ApiError, scriptApi } from "../screenplay/ui/script-api";

export type SaveStatus =
  | "saved"
  | "dirty"
  | "saving"
  | "offline"
  | "conflict"
  | "error";
const SAVE_DELAY_MS = 1500;
const RETRY_MS = 5000;

type Options<D> = {
  scriptId: string;
  initial: { title: string; version: number; locked: boolean; doc: D };
  /** Reads stored content back into a document (used after a restore or "Load latest"). */
  parse: (
    content: unknown,
  ) => { ok: true; doc: D } | { ok: false; error: string };
  canEdit: boolean;
  archived: boolean;
};

/**
 * Autosave for a whole-document script: debounced saves with optimistic concurrency, retry while offline, a flush on
 * leaving the page, conflict detection (never overwrites someone else's save), named versions, restore and lock.
 */
export function useScriptDocument<D>({
  scriptId,
  initial,
  parse,
  canEdit,
  archived,
}: Options<D>) {
  const [doc, setDocState] = useState<D>(initial.doc);
  const [title, setTitleState] = useState(initial.title);
  const [locked, setLocked] = useState(initial.locked);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  /** Bumps when the document is replaced wholesale, so uncontrolled inputs can remount with fresh values. */
  const [epoch, setEpoch] = useState(0);

  const docRef = useRef(initial.doc);
  const titleRef = useRef(initial.title);
  const versionRef = useRef(initial.version);
  const dirtyRef = useRef(false);
  const dirtySeq = useRef(0);
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  const pendingSaveRef = useRef(false);
  const conflictRef = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef<
    (opts?: {
      manual?: boolean;
      label?: string;
      keepalive?: boolean;
    }) => Promise<boolean>
  >(async () => true);

  const editable = canEdit && !locked && !archived && !conflict;

  const doSave = useCallback(
    async (
      opts: { manual?: boolean; label?: string; keepalive?: boolean } = {},
    ): Promise<boolean> => {
      if (conflictRef.current) return false;
      if (inFlightRef.current) {
        const saved = await inFlightRef.current;
        return saved && !conflictRef.current ? saveRef.current(opts) : false;
      }
      if (!dirtyRef.current && !opts.manual) return true;
      setStatus("saving");
      const seq = dirtySeq.current;
      const job = (async () => {
        let ok = false;
        try {
          const r = await scriptApi.save(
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
          versionRef.current = r.version;
          if (dirtySeq.current === seq) {
            dirtyRef.current = false;
            setStatus("saved");
            setStatusMessage(null);
          } else pendingSaveRef.current = true;
          ok = true;
        } catch (e) {
          if (
            e instanceof ApiError &&
            e.status === 409 &&
            e.code === "conflict" &&
            /someone else/i.test(e.message)
          ) {
            conflictRef.current = true;
            setConflict(true);
            setStatus("conflict");
          } else if (e instanceof ApiError && e.status > 0 && e.status < 500) {
            setStatus("error");
            setStatusMessage(e.message);
          } else {
            setStatus("offline");
            pendingSaveRef.current = true;
          }
        } finally {
          inFlightRef.current = null;
          if (pendingSaveRef.current && !conflictRef.current) {
            pendingSaveRef.current = false;
            if (saveTimer.current) clearTimeout(saveTimer.current);
            saveTimer.current = setTimeout(
              () => void saveRef.current(),
              ok ? 0 : RETRY_MS,
            );
          }
        }
        return ok;
      })();
      inFlightRef.current = job;
      return job;
    },
    [scriptId],
  );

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
      if (dirtyRef.current && !conflictRef.current)
        void doSave({ keepalive: true });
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
    };
  }, [doSave]);

  /** Change the document from its latest value (never from a stale render). */
  const update = useCallback(
    (change: (current: D) => D) => {
      const next = change(docRef.current);
      docRef.current = next;
      setDocState(next);
      markDirty();
    },
    [markDirty],
  );

  const setTitle = useCallback(
    (value: string) => {
      titleRef.current = value;
      setTitleState(value);
      markDirty();
    },
    [markDirty],
  );

  /** Replace everything with a stored version (after a restore or "Load latest"). */
  const adopt = useCallback(
    (v: ScriptView) => {
      const parsed = parse(v.content);
      if (!parsed.ok) {
        setStatus("error");
        setStatusMessage(parsed.error);
        return;
      }
      versionRef.current = v.version;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      pendingSaveRef.current = false;
      titleRef.current = v.title;
      docRef.current = parsed.doc;
      dirtyRef.current = false;
      conflictRef.current = false;
      setConflict(false);
      setTitleState(v.title);
      setLocked(v.locked);
      setDocState(parsed.doc);
      setEpoch((n) => n + 1);
      setStatus("saved");
      setStatusMessage(null);
    },
    [parse],
  );

  const loadLatest = useCallback(async () => {
    try {
      adopt(await scriptApi.get(scriptId));
    } catch (e) {
      setStatus("error");
      setStatusMessage(
        e instanceof ApiError
          ? e.message
          : "Could not load the latest version.",
      );
    }
  }, [adopt, scriptId]);

  const saveVersion = useCallback(
    (label?: string) => doSave({ manual: true, label }),
    [doSave],
  );

  const toggleLock = useCallback(async () => {
    try {
      if (!locked && !(await doSave())) return false;
      await scriptApi.setLocked(scriptId, !locked);
      setLocked(!locked);
      return true;
    } catch (e) {
      setStatus("error");
      setStatusMessage(
        e instanceof ApiError ? e.message : "Could not change the lock.",
      );
      return false;
    }
  }, [doSave, locked, scriptId]);

  const statusText: Record<SaveStatus, string> = {
    saved: "Saved",
    dirty: "Unsaved changes",
    saving: "Saving…",
    offline: "Offline. Will retry",
    conflict: "Not saved: conflict",
    error: statusMessage ?? "Could not save",
  };

  return {
    doc,
    title,
    setTitle,
    locked,
    status,
    statusText: statusText[status],
    statusMessage,
    conflict,
    editable,
    epoch,
    update,
    adopt,
    loadLatest,
    saveVersion,
    toggleLock,
    flushNow: doSave,
  };
}
