"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Ellipsis } from "lucide-react";
import styles from "./overview.module.css";

export type MenuLink = { label: string; href: string; icon?: ReactNode };

/** The project's "more" menu: plain links to real pages. Closes on Escape, outside click and choosing an item. */
export function ActionMenu({ items }: { items: MenuLink[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div className={styles.menuWrap} ref={ref}>
      <button type="button" className={styles.iconBtn} aria-label="Project actions" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Ellipsis size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
      {open && (
        <ul className={styles.menu} role="menu">
          {items.map((i) => (
            <li key={i.href} role="none">
              <Link href={i.href} role="menuitem" onClick={() => setOpen(false)}>
                {i.icon}
                {i.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
