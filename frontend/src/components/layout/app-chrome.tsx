"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark } from "@/components/layout/brand";
import { Icon } from "@/components/icons/icons";
import { globalNav, isActivePath } from "@/components/navigation/nav-config";
import { cn } from "@/lib/utils/cn";
import styles from "./app-shell.module.css";

/** Heading for the header: the label of the section the current path belongs to. */
export function pageTitle(pathname: string): string {
  if (pathname.startsWith("/projects/new")) return "New project";
  if (pathname.startsWith("/projects/")) return "Project";
  return globalNav.find((i) => isActivePath(pathname, i.href))?.label ?? "StudioFrame";
}

/**
 * Fixed slim sidebar plus a minimal header. On narrow screens the sidebar becomes a drawer
 * opened from the header's menu button; it closes on navigation, Escape and outside click.
 */
export function AppChrome({ sidebar, account, children }: { sidebar: ReactNode; account: ReactNode; children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openFor, setOpenFor] = useState(pathname);
  // Navigating closes the drawer (derived during render, no effect needed).
  if (openFor !== pathname) {
    setOpenFor(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className={styles.shell}>
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>
      <aside className={cn(styles.sidebar, open && styles.sidebarOpen)} aria-label="Sidebar" data-chrome="sidebar">
        <Link href="/home" className={styles.logo} aria-label="StudioFrame home">
          <BrandMark size={28} />
        </Link>
        {sidebar}
      </aside>
      {open && <button type="button" className={styles.scrim} aria-label="Close menu" onClick={() => setOpen(false)} />}
      <div className={styles.body} data-chrome-body="">
        <header className={styles.topbar} data-chrome="topbar">
          <button type="button" className={styles.menuButton} aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <p className={styles.title}>
            <span className={styles.titleDefault}>{pageTitle(pathname)}</span>
            <span id="shell-title-slot" className={styles.titleSlot} />
          </p>
          <div className={styles.actions}>{account}</div>
        </header>
        <main id="main" className={styles.main}>
          {children}
        </main>
      </div>
    </div>
  );
}

/** Avatar button with a small dropdown (name, children such as the sign-out form). */
export function UserMenu({ name, children }: { name: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join("") || "?";
  return (
    <div className={styles.menuWrap} ref={ref}>
      <button type="button" className={styles.avatar} aria-haspopup="menu" aria-expanded={open} aria-label={`Account menu for ${name}`} onClick={() => setOpen((o) => !o)}>
        {initials}
      </button>
      {open && (
        <div className={styles.menu} role="menu">
          <p className={styles.menuName}>{name}</p>
          {children}
        </div>
      )}
    </div>
  );
}

/** Bell with an unread count; links to the notifications page. */
export function NotificationsLink({ unread }: { unread: number }) {
  return (
    <Link href="/notifications" className={styles.iconButton} aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}>
      <Icon name="megaphone" size={20} />
      {unread > 0 && (
        <span className={styles.dot} data-testid="nav-badge-notifications">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}

const noopSubscribe = () => () => {};

/** Puts a page's own name (a project's title, say) in the header in place of the generic section name. */
export function PageTitle({ children }: { children: string }) {
  const host = useSyncExternalStore(noopSubscribe, () => document.getElementById("shell-title-slot"), () => null);
  return host ? createPortal(children, host) : null;
}
