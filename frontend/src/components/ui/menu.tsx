"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import styles from "./menu.module.css";

export type MenuEntry =
  | { kind: "label"; text: string }
  | { kind: "separator" }
  | { kind: "item"; label: string; icon?: ReactNode; hint?: string; onSelect?: () => void; href?: string; download?: boolean; disabled?: boolean; checked?: boolean };

export const menuLabel = (text: string): MenuEntry => ({ kind: "label", text });
export const menuSeparator: MenuEntry = { kind: "separator" };

/**
 * One dropdown for the whole app: a trigger button, grouped items (actions or plain links, downloads included),
 * keyboard support (Escape closes, arrow keys move) and the same look everywhere.
 */
export function Menu({ trigger, label, entries, align = "right", triggerClassName }: { trigger: ReactNode; label: string; entries: MenuEntry[]; align?: "left" | "right"; triggerClassName?: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => root.current && !root.current.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        root.current?.querySelector<HTMLElement>("button[aria-haspopup]")?.focus();
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const items = [...(root.current?.querySelectorAll<HTMLElement>("[role=menuitem]:not([aria-disabled=true])") ?? [])];
        if (!items.length) return;
        e.preventDefault();
        const i = items.indexOf(document.activeElement as HTMLElement);
        items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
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
      <button type="button" className={cn(styles.trigger, triggerClassName)} aria-label={label} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen((o) => !o)}>
        {trigger}
      </button>
      {open && (
        <div id={id} role="menu" aria-label={label} className={cn(styles.menu, align === "left" ? styles.left : styles.right)}>
          {entries.map((e, i) => {
            if (e.kind === "separator") return <hr key={i} className={styles.sep} />;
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
              <a key={i} role="menuitem" className={styles.item} href={e.href} {...(e.download ? { download: "" } : {})} onClick={() => setOpen(false)}>
                {body}
              </a>
            ) : (
              <button
                key={i}
                type="button"
                role="menuitem"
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
        </div>
      )}
    </div>
  );
}
