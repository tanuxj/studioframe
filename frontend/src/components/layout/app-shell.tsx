import type { ReactNode } from "react";
import {
  AppChrome,
  NotificationsLink,
  UserMenu,
} from "@/components/layout/app-chrome";
import { GlobalNav } from "@/components/navigation/global-nav";
import { globalNav } from "@/components/navigation/nav-config";
import { ProjectFrame } from "./project-frame";

/** Application shell: slim sidebar (Home, Projects, Tasks, ...), minimal header, and the work area. */
export function AppShell({
  children,
  userSlot,
  orgSlot,
  userName,
  unread = 0,
  canCreate = true,
}: {
  children: ReactNode;
  userSlot?: ReactNode;
  orgSlot?: ReactNode;
  userName: string;
  unread?: number;
  canCreate?: boolean;
}) {
  return (
    <AppChrome
      canCreate={canCreate}
      sidebar={
        <GlobalNav items={globalNav.filter((i) => i.key !== "notifications")} />
      }
      account={
        <>
          {orgSlot}
          <NotificationsLink unread={unread} />
          <UserMenu name={userName}>{userSlot}</UserMenu>
        </>
      }
    >
      {children}
    </AppChrome>
  );
}

/** Project workspace layout: stage rail on the left, one focused work area on the right. */
export function ProjectLayout({
  rail,
  tabs,
  children,
}: {
  rail: ReactNode;
  tabs?: ReactNode;
  children: ReactNode;
}) {
  return (
    <ProjectFrame rail={rail} tabs={tabs}>
      {children}
    </ProjectFrame>
  );
}
