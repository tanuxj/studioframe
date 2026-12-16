"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand, BrandMark } from "@/components/layout/brand";
import {
  Bell,
  ChevronRight,
  Menu,
  Plus,
  ArrowUpRight,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { CommandMenu } from "@/components/navigation/command-menu";
import { globalNav, isActivePath } from "@/components/navigation/nav-config";
import { cn } from "@/lib/utils/cn";
import styles from "./app-shell.module.css";

/** Heading for the header: the label of the section the current path belongs to. */
export function pageTitle(pathname: string): string {
  if (pathname.startsWith("/projects/new")) return "New project";
  if (pathname.startsWith("/projects/")) return "Project";
  return (
    globalNav.find((i) => isActivePath(pathname, i.href))?.label ??
    "StudioFrame"
  );
}

const subscribeToViewport = (callback: () => void) => {
  const query = window.matchMedia("(max-width: 800px)");
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
};
const isNarrowViewport = () => window.matchMedia("(max-width: 800px)").matches;
const serverViewport = () => false;

/**
 * Fixed slim sidebar plus a minimal header. On narrow screens the sidebar becomes a drawer
 * opened from the header's menu button; it closes on navigation, Escape and outside click.
 */
export function AppChrome({
  sidebar,
  account,
  children,
  canCreate = true,
}: {
  sidebar: ReactNode;
  account: ReactNode;
  children: ReactNode;
  canCreate?: boolean;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [headerPinned, setHeaderPinned] = useState(false);
  const [headerHovered, setHeaderHovered] = useState(false);
  const [openFor, setOpenFor] = useState(pathname);
  const [projectNavigationExpanded, setProjectNavigationExpanded] =
    useState(false);
  const inProject = /^\/projects\/(?!new(?:\/|$))[^/]+/.test(pathname);
  const compact = inProject && !projectNavigationExpanded;
  const sidebarRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const narrow = useSyncExternalStore(
    subscribeToViewport,
    isNarrowViewport,
    serverViewport,
  );
  const drawerOpen = open && narrow;
  // Navigating closes the drawer (derived during render, no effect needed).
  if (openFor !== pathname) {
    setOpenFor(pathname);
    setOpen(false);
    setHeaderPinned(false);
    setHeaderHovered(false);
  }
  useEffect(() => {
    if (!drawerOpen) return;
    const menuButton = menuButtonRef.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusable = () =>
      Array.from(
        sidebarRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input, select, [tabindex="0"]',
        ) ?? [],
      );
    focusable()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key !== "Tab") return;
      const items = focusable();
      const first = items[0],
        last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      menuButton?.focus();
    };
  }, [drawerOpen]);

  return (
    <div
      className={cn(
        styles.shell,
        inProject && styles.projectMode,
        compact && styles.compact,
      )}
    >
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>
      <aside
        ref={sidebarRef}
        className={cn(styles.sidebar, drawerOpen && styles.sidebarOpen)}
        aria-label="Sidebar"
        data-chrome="sidebar"
        inert={narrow && !drawerOpen}
      >
        <div className={styles.logo}>
          {compact && !narrow ? (
            <Link href="/home" aria-label="StudioFrame home">
              <BrandMark size={30} />
            </Link>
          ) : (
            <Brand href="/home" />
          )}
        </div>
        {inProject && (
          <button
            type="button"
            className={styles.collapseNavigation}
            aria-label={
              compact
                ? "Expand workspace navigation"
                : "Collapse workspace navigation"
            }
            title={
              compact
                ? "Expand workspace navigation"
                : "Collapse workspace navigation"
            }
            onClick={() => setProjectNavigationExpanded((value) => !value)}
          >
            {compact ? (
              <PanelLeftOpen size={18} />
            ) : (
              <PanelLeftClose size={18} />
            )}
            {!compact && <span>Collapse navigation</span>}
          </button>
        )}
        {canCreate && (
          <Link href="/projects/new" className={styles.create}>
            <Plus size={16} />
            <span className={styles.createLabel}>Create a project</span>{" "}
            <span aria-hidden="true">↗</span>
          </Link>
        )}
        <p className={styles.navHeading}>WORKSPACE</p>
        {sidebar}
        <div className={styles.sidebarBottom}>
          <Link href="/settings/members" className={styles.invite}>
            <span className={styles.inviteIcon}>
              <Plus size={17} />
            </span>
            <span>
              Better with your crew<small>Invite your team</small>
            </span>
            <ArrowUpRight size={14} />
          </Link>
          <p className={styles.sidebarNote}>
            <span /> A little less admin. More cinema.
          </p>
        </div>
      </aside>
      {drawerOpen && (
        <button
          type="button"
          className={styles.scrim}
          aria-label="Close menu"
          tabIndex={-1}
          onClick={() => setOpen(false)}
        />
      )}
      <div
        className={styles.body}
        data-chrome-body=""
        inert={drawerOpen}
        onPointerMove={(event) => {
          if (!headerHovered) return;
          const target = event.target;
          if (
            target instanceof Element &&
            target.closest(
              '[data-chrome="workspace-header"], [data-chrome="project-navigation"], [role="menu"]',
            )
          )
            return;
          setHeaderHovered(false);
        }}
        onPointerLeave={() => setHeaderHovered(false)}
      >
        <div
          className={styles.headerArea}
          data-pinned={headerPinned}
          data-hovered={headerHovered}
          data-chrome="workspace-header"
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") setHeaderHovered(true);
          }}
        >
          <button
            type="button"
            className={styles.headerReveal}
            aria-label={
              headerPinned ? "Unpin workspace header" : "Pin workspace header"
            }
            aria-pressed={headerPinned}
            aria-controls="workspace-topbar"
            title={
              headerPinned
                ? "Let the workspace header hide while writing"
                : "Show workspace navigation · click to keep it visible"
            }
            onClick={() => setHeaderPinned((value) => !value)}
          >
            <span />
          </button>
          <header
            id="workspace-topbar"
            className={styles.topbar}
            data-chrome="topbar"
          >
            <button
              ref={menuButtonRef}
              type="button"
              className={styles.menuButton}
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              onClick={() => setOpen(true)}
            >
              <Menu size={20} />
            </button>
            <span className={styles.breadcrumb}>Workspace</span>
            <ChevronRight size={13} className={styles.breadcrumbArrow} />
            <p className={styles.title}>
              <span className={styles.titleDefault}>{pageTitle(pathname)}</span>
              <span id="shell-title-slot" className={styles.titleSlot} />
            </p>
            <div className={styles.actions}>
              <CommandMenu canCreate={canCreate} />
              {account}
            </div>
          </header>
        </div>
        <main id="main" className={styles.main}>
          {children}
        </main>
      </div>
    </div>
  );
}

/** Avatar button with a small dropdown (name, children such as the sign-out form). */
export function UserMenu({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) =>
      ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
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
      <button
        type="button"
        className={styles.avatar}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${name}`}
        onClick={() => setOpen((o) => !o)}
      >
        {initials}
      </button>
      {open && (
        <div className={styles.menu} role="menu">
          <p className={styles.menuName}>{name}</p>
          <Link
            href="/settings/account"
            role="menuitem"
            className={styles.accountLink}
          >
            <Settings size={15} /> Account settings
          </Link>
          {children}
        </div>
      )}
    </div>
  );
}

/** Bell with an unread count; links to the notifications page. */
export function NotificationsLink({ unread }: { unread: number }) {
  return (
    <Link
      href="/notifications"
      className={styles.iconButton}
      aria-label={
        unread > 0 ? `Notifications, ${unread} unread` : "Notifications"
      }
    >
      <Bell size={18} strokeWidth={1.7} />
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
  const host = useSyncExternalStore(
    noopSubscribe,
    () => document.getElementById("shell-title-slot"),
    () => null,
  );
  return host ? createPortal(children, host) : null;
}
