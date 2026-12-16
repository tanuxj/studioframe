"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PersonalCharacterNotes } from "@/modules/scripts/private-character-notes";

type RecordValue = { notes: PersonalCharacterNotes; version: number };
type NotebookStatus = "loading" | "saved" | "dirty" | "saving" | "error";
/** Private notes use a user-scoped API and remain mounted when the writer switches views. */
export function useCharacterNotebook(scriptId: string) {
  const [entries, setEntries] = useState<Record<string, RecordValue>>({});
  const [status, setStatus] = useState<NotebookStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const entriesRef = useRef<Record<string, RecordValue>>({}),
    dirtyRef = useRef(new Map<string, number>());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null),
    savingRef = useRef(false),
    conflictRef = useRef(false);
  const flushRef = useRef<(keepalive?: boolean) => Promise<void>>(
    async () => {},
  );
  const path = `/api/scripts/${scriptId}/private-character-notes`;
  useEffect(() => {
    let live = true;
    fetch(path)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok)
          throw Error(
            body.error?.message ?? "Could not load your private notebook.",
          );
        if (!live) return;
        entriesRef.current = body.data ?? {};
        setEntries(entriesRef.current);
        setStatus("saved");
        setError(null);
      })
      .catch((e) => {
        if (live) {
          setError(
            e instanceof Error ? e.message : "Could not load your notebook.",
          );
          setStatus("error");
        }
      });
    return () => {
      live = false;
    };
  }, [path, reloadKey]);
  const flush = useCallback(
    async (keepalive = false) => {
      if (savingRef.current || conflictRef.current || !dirtyRef.current.size)
        return;
      savingRef.current = true;
      setStatus("saving");
      try {
        for (const [characterId, seq] of [...dirtyRef.current]) {
          const current = entriesRef.current[characterId];
          const response = await fetch(path, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            keepalive,
            body: JSON.stringify({
              characterId,
              baseVersion: current.version,
              notes: current.notes,
            }),
          });
          const body = await response.json();
          if (!response.ok) {
            if (response.status === 409) conflictRef.current = true;
            throw Error(
              body.error?.message ??
                "Could not save your notes. Your writing is still here.",
            );
          }
          const latest = entriesRef.current[characterId];
          entriesRef.current = {
            ...entriesRef.current,
            [characterId]: { notes: latest.notes, version: body.data.version },
          };
          if (dirtyRef.current.get(characterId) === seq)
            dirtyRef.current.delete(characterId);
          setEntries(entriesRef.current);
        }
        setError(null);
        setStatus(dirtyRef.current.size ? "dirty" : "saved");
      } catch (e) {
        setStatus("error");
        setError(
          e instanceof Error ? e.message : "Your notes could not be saved.",
        );
      } finally {
        savingRef.current = false;
        if (dirtyRef.current.size && !conflictRef.current)
          timerRef.current = setTimeout(() => void flushRef.current(), 5000);
      }
    },
    [path],
  );
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);
  useEffect(() => {
    const unload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current.size) return;
      void flushRef.current(true);
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", unload);
    return () => {
      window.removeEventListener("beforeunload", unload);
      if (timerRef.current) clearTimeout(timerRef.current);
      void flushRef.current(true);
    };
  }, []);
  const update = useCallback(
    (id: string, key: keyof PersonalCharacterNotes, text: string) => {
      const previous = entriesRef.current[id] ?? { notes: {}, version: 0 };
      entriesRef.current = {
        ...entriesRef.current,
        [id]: { ...previous, notes: { ...previous.notes, [key]: text } },
      };
      dirtyRef.current.set(id, (dirtyRef.current.get(id) ?? 0) + 1);
      setEntries(entriesRef.current);
      setStatus("dirty");
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => void flushRef.current(), 900);
    },
    [],
  );
  const retry = useCallback(() => {
    if (dirtyRef.current.size) void flushRef.current();
    else setReloadKey((value) => value + 1);
  }, []);
  return { entries, status, error, update, retry, flush };
}
export type CharacterNotebook = ReturnType<typeof useCharacterNotebook>;
