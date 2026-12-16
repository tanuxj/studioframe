"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Search, Plus, X } from "lucide-react";
import { Dialog } from "@/components/dialogs/dialog";
import { NavIcon } from "@/components/icons/nav-icons";
import { globalNav, projectStages, toolHref } from "./nav-config";
import styles from "./command-menu.module.css";

export function CommandMenu({ canCreate = true }: { canCreate?: boolean }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const pathname = usePathname();
  const projectId = pathname.match(/^\/projects\/([^/]+)/)?.[1];
  const close = () => {
    setOpen(false);
    setQuery("");
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
        setQuery("");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const items = [
    ...(canCreate
      ? [
          {
            key: "new",
            label: "Create a project",
            href: "/projects/new",
            section: "Quick action",
          },
        ]
      : []),
    ...globalNav
      .filter((i) => i.available)
      .map((i) => ({ ...i, section: "Workspace" })),
    ...(projectId && projectId !== "new"
      ? projectStages.flatMap((s) =>
          s.tools
            .filter((t) => t.available)
            .map((t) => ({
              key: s.key,
              label: t.label,
              href: toolHref(projectId, t),
              section: "This project",
            })),
        )
      : []),
  ].filter((i) =>
    `${i.label} ${i.section}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <button
        type="button"
        className={styles.trigger}
        onClick={() => setOpen(true)}
        aria-label="Quick navigation"
      >
        <Search size={15} />
        <span>Jump to…</span>
        <kbd>Ctrl K</kbd>
      </button>
      <Dialog open={open} onClose={close} title="Where would you like to go?">
        <div className={styles.search}>
          <Search size={17} />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a tool or workspace…"
            aria-label="Find a tool or workspace"
          />
          <button
            type="button"
            onClick={close}
            aria-label="Close quick navigation"
          >
            <X size={16} />
          </button>
        </div>
        <nav className={styles.results} aria-label="Quick navigation results">
          {items.map((i) => (
            <Link key={i.href} href={i.href} onClick={close}>
              {i.key === "new" ? <Plus size={18} /> : <NavIcon id={i.key} />}
              <span>
                {i.label}
                <small>{i.section}</small>
              </span>
              <ArrowUpRight size={14} />
            </Link>
          ))}
          {!items.length && (
            <p>No tools found. Try “script”, “schedule”, or “tasks”.</p>
          )}
        </nav>
        <p className={styles.hint}>
          Tab to move · Enter to open · Esc to close
        </p>
      </Dialog>
    </>
  );
}
