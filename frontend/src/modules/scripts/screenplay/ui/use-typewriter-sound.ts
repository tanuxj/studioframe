"use client";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { TypewriterAudio, type TypewriterKey } from "./typewriter-audio";

const PREFERENCE = "studioframe:typewriter-sound";
const CHANGE = "studioframe:typewriter-sound-change";
let sessionPreference = false;
const snapshot = () => {
  try {
    return window.localStorage.getItem(PREFERENCE) === "on";
  } catch {
    return sessionPreference;
  }
};
const serverSnapshot = () => false;
const subscribe = (listener: () => void) => {
  const storage = (event: StorageEvent) => {
    if (event.key === PREFERENCE || event.key === null) listener();
  };
  window.addEventListener("storage", storage);
  window.addEventListener(CHANGE, listener);
  return () => {
    window.removeEventListener("storage", storage);
    window.removeEventListener(CHANGE, listener);
  };
};
const preference = (enabled: boolean) => {
  sessionPreference = enabled;
  try {
    window.localStorage.setItem(PREFERENCE, enabled ? "on" : "off");
  } catch {
    /* Keep the preference for this session. */
  }
  window.dispatchEvent(new Event(CHANGE));
};

export function useTypewriterSound() {
  const enabled = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const audioRef = useRef<TypewriterAudio | null>(null);
  const keyRef = useRef<{
    kind: TypewriterKey;
    time: number;
    consumed: boolean;
  } | null>(null);
  const compositionRef = useRef<{ data: string; time: number } | null>(null);
  const play = useCallback((kind: TypewriterKey) => {
    if (!audioRef.current) audioRef.current = new TypewriterAudio();
    audioRef.current.play(kind);
  }, []);
  useEffect(() => {
    if (!enabled) {
      audioRef.current?.mute();
      keyRef.current = null;
      compositionRef.current = null;
    }
  }, [enabled]);
  useEffect(
    () => () => {
      audioRef.current?.dispose();
      audioRef.current = null;
    },
    [],
  );

  const toggle = useCallback(() => {
    const next = !snapshot();
    if (next) {
      if (!audioRef.current) audioRef.current = new TypewriterAudio();
      if (!audioRef.current.unlock()) return false;
    } else audioRef.current?.mute();
    preference(next);
    return true;
  }, []);

  const keyDown = useCallback(
    (event: KeyboardEvent) => {
      if (
        !snapshot() ||
        event.isComposing ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      const kind: TypewriterKey | null =
        event.key === "Enter"
          ? "return"
          : ["Backspace", "Delete"].includes(event.key)
            ? "erase"
            : event.key === " "
              ? "space"
              : [...event.key].length === 1
                ? "letter"
                : null;
      if (!kind) return;
      keyRef.current = { kind, time: event.timeStamp, consumed: false };
      play(kind);
    },
    [play],
  );

  const input = useCallback(
    (event: Event) => {
      if (!snapshot()) return;
      if (event.type === "compositionend") {
        const data = (event as CompositionEvent).data;
        if (data) {
          compositionRef.current = { data, time: event.timeStamp };
          const key = keyRef.current;
          if (
            key &&
            !key.consumed &&
            key.kind === "letter" &&
            event.timeStamp - key.time >= 0 &&
            event.timeStamp - key.time < 180
          )
            key.consumed = true;
          else play("letter");
        }
        return;
      }
      const edit = event as InputEvent;
      if (edit.isComposing || edit.inputType === "insertCompositionText")
        return;
      const kind: TypewriterKey | null = [
        "insertParagraph",
        "insertLineBreak",
      ].includes(edit.inputType)
        ? "return"
        : ["deleteContentBackward", "deleteContentForward"].includes(
              edit.inputType,
            )
          ? "erase"
          : edit.inputType === "insertText"
            ? edit.data === " "
              ? "space"
              : "letter"
            : null;
      if (!kind) return;
      const composition = compositionRef.current;
      if (
        composition &&
        edit.data === composition.data &&
        event.timeStamp - composition.time >= 0 &&
        event.timeStamp - composition.time < 180
      ) {
        compositionRef.current = null;
        return;
      }
      const key = keyRef.current;
      if (
        key &&
        !key.consumed &&
        key.kind === kind &&
        event.timeStamp - key.time >= 0 &&
        event.timeStamp - key.time < 180
      ) {
        key.consumed = true;
        return;
      }
      play(kind);
    },
    [play],
  );
  return { enabled, toggle, keyDown, input };
}
