import { Suspense } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Skeleton } from "@/components/feedback/skeleton";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/server/auth/current-user";
import { signOutAction } from "@/modules/auth/actions";

/** Every page in the (app) group needs a signed-in user; visitors are sent to /sign-in. */
async function Gate({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <AppShell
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
