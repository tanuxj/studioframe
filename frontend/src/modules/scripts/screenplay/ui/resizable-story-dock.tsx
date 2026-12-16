"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import styles from "./resizable-story-dock.module.css";

const MIN = 280,
  MAX = 560,
  DEFAULT = 316;
const STORAGE_KEY = "studioframe.screenplay.story-tools-width";
const CHANGE_EVENT = "studioframe:story-tools-width";
const clamp = (value: number, max = MAX) => Math.max(MIN, Math.min(max, value));
const subscribe = (notify: () => void) => {
  window.addEventListener("storage", notify);
  window.addEventListener(CHANGE_EVENT, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(CHANGE_EVENT, notify);
  };
};
const snapshot = () => {
  try {
    const value = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(value) && value >= MIN ? clamp(value) : DEFAULT;
  } catch {
    return DEFAULT;
  }
};
const serverSnapshot = () => DEFAULT;
const remember = (width: number) => {
  try {
    localStorage.setItem(STORAGE_KEY, String(Math.round(width)));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    /* Resizing remains available when browser storage is disabled. */
  }
};

/** A right-hand dock that keeps the screenplay mounted while its width changes. */
export function ResizableStoryDock({ children }: { children: ReactNode }) {
  const id = useId();
  const saved = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const [preferred, setPreferred] = useState<number | null>(null);
  const [limit, setLimit] = useState(MAX),
    [dragging, setDragging] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    pointerId: number;
    startX: number;
    startWidth: number;
    width: number;
  } | null>(null);
  const width = clamp(preferred ?? saved, limit);
  useEffect(() => {
    const parent = root.current?.parentElement;
    if (!parent) return;
    const observer = new ResizeObserver(() => {
      const navigator = parent.querySelector<HTMLElement>(
        "[data-writing-navigator]",
      );
      setLimit(clamp(parent.clientWidth - (navigator?.offsetWidth ?? 0) - 500));
    });
    observer.observe(parent);
    // The navigator can open without changing the parent's width.
    const mutation = new MutationObserver(() => {
      const navigator = parent.querySelector<HTMLElement>(
        "[data-writing-navigator]",
      );
      setLimit(clamp(parent.clientWidth - (navigator?.offsetWidth ?? 0) - 500));
    });
    mutation.observe(parent, { childList: true });
    return () => {
      observer.disconnect();
      mutation.disconnect();
      delete document.documentElement.dataset.resizingStoryTools;
    };
  }, []);
  const finish = (cancel = false) => {
    if (!drag.current) return;
    const next = cancel ? drag.current.startWidth : drag.current.width;
    drag.current = null;
    setPreferred(next);
    setDragging(false);
    delete document.documentElement.dataset.resizingStoryTools;
    if (!cancel) remember(next);
  };
  const reset = () => {
    setPreferred(DEFAULT);
    remember(DEFAULT);
  };
  return (
    <div
      ref={root}
      id={id}
      className={styles.dock}
      style={{ width }}
      data-dragging={dragging}
      data-testid="story-tools-dock"
    >
      <div
        className={styles.handle}
        role="separator"
        tabIndex={0}
        aria-label="Resize story tools"
        aria-orientation="vertical"
        aria-controls={id}
        aria-valuemin={MIN}
        aria-valuemax={limit}
        aria-valuenow={Math.round(width)}
        aria-valuetext={`${Math.round(width)} pixels`}
        title="Drag to resize. Double-click or press Enter to reset."
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startWidth: width,
            width,
          };
          setDragging(true);
          document.documentElement.dataset.resizingStoryTools = "true";
        }}
        onPointerMove={(event) => {
          const current = drag.current;
          if (!current || current.pointerId !== event.pointerId) return;
          current.width = clamp(
            current.startWidth + current.startX - event.clientX,
            limit,
          );
          setPreferred(current.width);
        }}
        onPointerUp={(event) => {
          if (drag.current?.pointerId !== event.pointerId) return;
          finish();
          event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onPointerCancel={() => finish(true)}
        onLostPointerCapture={() => finish()}
        onDoubleClick={reset}
        onKeyDown={(event) => {
          const step = event.shiftKey ? 64 : 16;
          const next =
            event.key === "ArrowLeft"
              ? width + step
              : event.key === "ArrowRight"
                ? width - step
                : event.key === "Home"
                  ? MIN
                  : event.key === "End"
                    ? limit
                    : event.key === "Enter"
                      ? DEFAULT
                      : null;
          if (next === null) return;
          event.preventDefault();
          const value = clamp(next, limit);
          setPreferred(value);
          remember(value);
        }}
      >
        <span />
      </div>
      {children}
    </div>
  );
}
