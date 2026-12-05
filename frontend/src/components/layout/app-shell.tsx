import type { ReactNode } from "react";
import Link from "next/link";
import { GlobalNav } from "@/components/navigation/global-nav";
import styles from "./app-shell.module.css";

/** Application shell: a slim light top bar (brand + global navigation) over a calm work area. */
export function AppShell({ children, userSlot, orgSlot, badges }: { children: ReactNode; userSlot?: ReactNode; orgSlot?: ReactNode; badges?: Record<string, number> }) {
  return (
    <div className={styles.shell}>
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>
      <header className={styles.topbar}>
        <Link href="/home" className={styles.brand}>
          StudioFrame
        </Link>
        <GlobalNav badges={badges} />
        {orgSlot && <div className={styles.user}>{orgSlot}</div>}
        <div className={styles.user}>{userSlot}</div>
      </header>
      <main id="main" className={styles.main}>
        {children}
      </main>
    </div>
  );
}

/** Project workspace layout: stage rail on the left, one focused work area on the right. */
export function ProjectLayout({ rail, children }: { rail: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.project}>
      {rail}
      <div className={styles.work}>{children}</div>
    </div>
  );
}
