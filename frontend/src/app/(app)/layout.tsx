import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { Skeleton } from "@/components/feedback/skeleton";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/backend/session";
import { signOutAction } from "@/modules/auth/actions";
import { OrganizationSwitcher } from "@/modules/organizations/ui/forms";

/** Every page in the (app) group needs a signed-in user; visitors are sent to /sign-in. */
async function Gate({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const { user, organization: active, organizations: all, unread } = session;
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
