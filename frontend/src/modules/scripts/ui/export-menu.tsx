"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import styles from "./export-menu.module.css";

export type ExportItem = { label: string; href: string; /** A file download from the API; otherwise it opens a page (a print sheet). */ download?: boolean; hint?: string };

/** A small "Export" dropdown of plain links: downloads come from /api/scripts/:id/export, print sheets are pages. */
export function ExportMenu({ items, label = "Export" }: { items: ExportItem[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div className={styles.root} ref={root}>
      <Button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="true" data-testid="export-toggle">
        {label} ▾
      </Button>
      {open && (
        <ul className={styles.menu} data-testid="export-menu">
          {items.map((i) => (
            <li key={i.href}>
              {/* Downloads are real file responses, so a plain anchor (not client navigation) is right. */}
              <a href={i.href} {...(i.download ? { download: "" } : {})} onClick={() => setOpen(false)}>
                <span>{i.label}</span>
                {i.hint && <span className={styles.hint}>{i.hint}</span>}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
