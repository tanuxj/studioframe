import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Banner } from "@/components/feedback/banner";
import { Button } from "@/components/ui/button";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { resendVerificationAction } from "@/modules/auth/actions";
import Link from "next/link";
import { listProjects } from "@/modules/projects/service";
import { projectStatusLabel } from "@/modules/projects/types";

export const metadata = { title: "Home · StudioFrame" };

async function HomeContent() {
  // Signed in but no organization yet: send them to create one.
  const { user, org } = await requireActiveOrganization();
  const recent = (await listProjects(user.id, org.id)).slice(0, 5);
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
        <section aria-labelledby="recent">
          <h2 id="recent">Recent projects</h2>
          {recent.length === 0 ? (
            <p style={{ color: "var(--color-text-muted)" }}>
              No projects yet. <Link href="/projects/new">Create your first project</Link>.
            </p>
          ) : (
            <ul style={{ listStyle: "none", padding: 0, display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
              {recent.map((p) => (
                <li key={p.id}>
                  <Link href={`/projects/${p.id}`}>{p.title}</Link> <span style={{ color: "var(--color-text-muted)" }}>· {projectStatusLabel(p.status)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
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
