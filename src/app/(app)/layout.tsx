import { Suspense } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Skeleton } from "@/components/feedback/skeleton";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/server/auth/current-user";
import { getActiveOrganization } from "@/server/auth/active-org";
import { signOutAction } from "@/modules/auth/actions";
import { unreadCount } from "@/modules/notifications/service";
import { OrganizationSwitcher } from "@/modules/organizations/ui/forms";

/** Every page in the (app) group needs a signed-in user; visitors are sent to /sign-in. */
async function Gate({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const { active, all } = await getActiveOrganization(user.id);
  const unread = active ? await unreadCount(user.id, active.id) : 0;
  return (
    <AppShell
      badges={{ notifications: unread }}
      orgSlot={active && <OrganizationSwitcher organizations={all.map((o) => ({ id: o.id, name: o.name }))} activeId={active.id} />}
      userSlot={
        <form action={signOutAction} style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
          <span style={{ color: "var(--color-text-muted)" }}>{user.name}</span>
          <Button type="submit" variant="ghost">
            Sign out
          </Button>
        </form>
      }
    >
      {children}
    </AppShell>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Skeleton height={52} />}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}
