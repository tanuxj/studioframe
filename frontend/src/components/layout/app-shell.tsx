import type { ReactNode } from "react";
import { Brand } from "@/components/layout/brand";
import { GlobalNav } from "@/components/navigation/global-nav";
import styles from "./app-shell.module.css";

/** Application shell: a white top bar (brand, navigation, organization, account) over a grey work area. */
export function AppShell({ children, userSlot, orgSlot, badges }: { children: ReactNode; userSlot?: ReactNode; orgSlot?: ReactNode; badges?: Record<string, number> }) {
  return (
    <div className={styles.shell}>
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>
      <header className={styles.topbar}>
        <Brand href="/home" />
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
export function ProjectLayout({ rail, tabs, children }: { rail: ReactNode; tabs?: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.project}>
      {rail}
      <div className={styles.work}>
        {tabs}
        {children}
      </div>
    </div>
  );
}
