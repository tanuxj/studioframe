"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils/cn";
import styles from "./menu.module.css";

export type MenuEntry =
  | { kind: "label"; text: string }
  | { kind: "separator" }
  | {
      kind: "item";
      label: string;
      icon?: ReactNode;
      hint?: string;
      onSelect?: () => void;
      href?: string;
      download?: boolean;
      disabled?: boolean;
      checked?: boolean;
    };

export const menuLabel = (text: string): MenuEntry => ({ kind: "label", text });
export const menuSeparator: MenuEntry = { kind: "separator" };

/**
 * One dropdown for the whole app: a trigger button, grouped items (actions or plain links, downloads included),
 * keyboard support (Escape closes, arrow keys move) and the same look everywhere.
 */
export function Menu({
  trigger,
  label,
  entries,
  align = "right",
  triggerClassName,
}: {
  trigger: ReactNode;
  label: string;
  entries: MenuEntry[];
  align?: "left" | "right";
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const focusOnOpen = useRef<"first" | "last" | null>(null);
  const id = useId();
  const show = (
    button: HTMLButtonElement,
    focus: "first" | "last" | null = null,
  ) => {
    // A portal escapes scrolling/clipped panels. Keep modal menus inside their dialog's top layer.
    setHost(button.closest("dialog") ?? document.body);
    focusOnOpen.current = focus;
    setOpen(true);
  };
  useLayoutEffect(() => {
    if (!open) return;
    const popup = menu.current,
      button = root.current?.querySelector<HTMLButtonElement>(
        "button[aria-haspopup]",
      );
    if (!popup || !button) return;
    const position = () => {
      const viewport = window.visualViewport,
        gap = 5,
        padding = 8;
      const width = Math.min(
        document.documentElement.clientWidth || window.innerWidth,
        viewport?.width ?? window.innerWidth,
      );
      const height = viewport?.height ?? window.innerHeight;
      const leftEdge = (viewport?.offsetLeft ?? 0) + padding,
        topEdge = (viewport?.offsetTop ?? 0) + padding;
      const rightEdge = leftEdge + Math.max(0, width - padding * 2),
        bottomEdge = topEdge + Math.max(0, height - padding * 2);
      popup.style.maxWidth = `${Math.min(360, Math.max(0, rightEdge - leftEdge))}px`;
      popup.style.minWidth = `${Math.min(248, Math.max(0, rightEdge - leftEdge))}px`;
      const anchor = button.getBoundingClientRect();
      const availableHeight = bottomEdge - topEdge;
      const below = Math.min(
          availableHeight,
          Math.max(0, bottomEdge - anchor.bottom - gap),
        ),
        above = Math.min(
          availableHeight,
          Math.max(0, anchor.top - gap - topEdge),
        );
      const naturalHeight = popup.scrollHeight + 2;
      const downward = naturalHeight <= below || below >= above;
      popup.style.maxHeight = `${Math.max(0, downward ? below : above)}px`;
      const rect = popup.getBoundingClientRect();
      const preferredLeft =
        align === "left" ? anchor.left : anchor.right - rect.width;
      popup.style.left = `${Math.max(leftEdge, Math.min(preferredLeft, rightEdge - rect.width))}px`;
      const preferredTop = downward
        ? anchor.bottom + gap
        : anchor.top - gap - rect.height;
      popup.style.top = `${Math.max(topEdge, Math.min(preferredTop, bottomEdge - rect.height))}px`;
      popup.style.visibility = "visible";
    };
    position();
    if (focusOnOpen.current) {
      const items = popup.querySelectorAll<HTMLElement>(
        "[role=menuitem]:not([aria-disabled=true])",
      );
      (focusOnOpen.current === "first"
        ? items[0]
        : items[items.length - 1]
      )?.focus();
      focusOnOpen.current = null;
    }
    const observer = new ResizeObserver(position);
    observer.observe(button);
    observer.observe(popup);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    window.visualViewport?.addEventListener("resize", position);
    window.visualViewport?.addEventListener("scroll", position);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      window.visualViewport?.removeEventListener("resize", position);
      window.visualViewport?.removeEventListener("scroll", position);
    };
  }, [open, align]);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (
        !root.current?.contains(e.target as Node) &&
        !menu.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Tab") {
        setOpen(false);
        root.current
          ?.querySelector<HTMLElement>("button[aria-haspopup]")
          ?.focus();
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        root.current
          ?.querySelector<HTMLElement>("button[aria-haspopup]")
          ?.focus();
      }
      if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
        const items = [
          ...(menu.current?.querySelectorAll<HTMLElement>(
            "[role=menuitem]:not([aria-disabled=true])",
          ) ?? []),
        ];
        if (!items.length) return;
        e.preventDefault();
        const i = items.indexOf(document.activeElement as HTMLElement);
        const next =
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? items.length - 1
              : i < 0
                ? e.key === "ArrowUp"
                  ? items.length - 1
                  : 0
                : (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) %
                  items.length;
        items[next].focus();
      }
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <div className={styles.root} ref={root}>
      <button
        type="button"
        className={cn(styles.trigger, triggerClassName)}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={(e) =>
          open
            ? setOpen(false)
            : show(e.currentTarget, e.detail === 0 ? "first" : null)
        }
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            show(e.currentTarget, e.key === "ArrowUp" ? "last" : "first");
          }
        }}
      >
        {trigger}
      </button>
      {open &&
        host &&
        createPortal(
          <div
            ref={menu}
            id={id}
            role="menu"
            aria-label={label}
            className={styles.menu}
          >
            {entries.map((e, i) => {
              if (e.kind === "separator")
                return <hr key={i} className={styles.sep} />;
              if (e.kind === "label")
                return (
                  <p key={i} className={styles.group}>
                    {e.text}
                  </p>
                );
              const body = (
                <>
                  {e.icon && <span className={styles.icon}>{e.icon}</span>}
                  <span className={styles.text}>
                    <span>{e.label}</span>
                    {e.hint && <span className={styles.hint}>{e.hint}</span>}
                  </span>
                  {e.checked && <span className={styles.check}>✓</span>}
                </>
              );
              return e.href ? (
                <a
                  key={i}
                  role="menuitem"
                  tabIndex={-1}
                  className={styles.item}
                  href={e.href}
                  {...(e.download ? { download: "" } : {})}
                  onClick={() => setOpen(false)}
                >
                  {body}
                </a>
              ) : (
                <button
                  key={i}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className={styles.item}
                  aria-disabled={e.disabled || undefined}
                  disabled={e.disabled}
                  onClick={() => {
                    setOpen(false);
                    e.onSelect?.();
                  }}
                >
                  {body}
                </button>
              );
            })}
          </div>,
          host,
        )}
    </div>
  );
}
