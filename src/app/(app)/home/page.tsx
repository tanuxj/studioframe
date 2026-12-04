import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Banner } from "@/components/feedback/banner";
import { Button } from "@/components/ui/button";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { resendVerificationAction } from "@/modules/auth/actions";

export const metadata = { title: "Home · StudioFrame" };

async function HomeContent() {
  // Signed in but no organization yet: send them to create one.
  const { user, org } = await requireActiveOrganization();
  return (
    <>
      <PageHeader title={`Welcome, ${user.name.split(" ")[0]}`} description={`${org.name}: your productions and what needs attention.`} />
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
        {!user.emailVerified && (
          <Banner
            tone="warning"
            action={
              <form action={resendVerificationAction}>
                <Button type="submit">Resend email</Button>
              </form>
            }
          >
            Confirm your email address. We sent a link to {user.email}.
          </Banner>
        )}
        <Banner>Projects are coming soon.</Banner>
      </div>
    </>
  );
}

export default function HomePage() {
  return (
    <Suspense>
      <HomeContent />
    </Suspense>
  );
}
