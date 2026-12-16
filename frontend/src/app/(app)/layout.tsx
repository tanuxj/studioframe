import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { ToastProvider } from "@/components/feedback/toast";
import { Skeleton } from "@/components/feedback/skeleton";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/backend/session";
import { signOutAction } from "@/modules/auth/actions";
import { OrganizationSwitcher } from "@/modules/organizations/ui/forms";
import { roleHas } from "@/server/permissions/defaults";

/** Every page in the (app) group needs a signed-in user; visitors are sent to /sign-in. */
async function Gate({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const { user, organization: active, organizations: all, unread } = session;
  return (
    <AppShell
      userName={user.name}
      unread={unread}
      canCreate={!!active && roleHas(active.role, "project:create")}
      orgSlot={active && <OrganizationSwitcher organizations={all.map((o) => ({ id: o.id, name: o.name }))} activeId={active.id} />}
      userSlot={
        <form action={signOutAction}>
          <Button type="submit" variant="ghost" role="menuitem" style={{ width: "100%", justifyContent: "flex-start" }}>
            Sign out
          </Button>
        </form>
      }
    >
      <ToastProvider>{children}</ToastProvider>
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
