import { Suspense } from "react";
import { Banner } from "@/components/feedback/banner";
import { Button } from "@/components/ui/button";
import { requireActiveOrganization } from "@/lib/backend/session";
import { resendVerificationAction } from "@/modules/auth/actions";
import Link from "next/link";
import { listProjects } from "@/lib/backend/projects";
import { projectStatusLabel } from "@/modules/projects/types";
import { coverGradient, initials } from "@/lib/utils/cover";
import styles from "@/modules/projects/ui/projects.module.css";
import home from "./home.module.css";

export const metadata = { title: "Home · StudioFrame" };

async function HomeContent() {
  // Signed in but no organization yet: send them to create one.
  const { user, org } = await requireActiveOrganization();
  const recent = (await listProjects()).slice(0, 5);
  return (
    <>
      <section className={home.banner}>
        <h1>Welcome, {user.name.split(" ")[0]}</h1>
        <p>{org.name}: your productions and what needs attention.</p>
        <div className={home.actions}>
          <Link href="/projects/new" className={home.pill}>
            New project
          </Link>
          <Link href="/projects" className={home.pillGhost}>
            All projects
          </Link>
        </div>
      </section>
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
          <div className={home.sectionHead}>
            <h2 id="recent">Recent projects</h2>
          </div>
          {recent.length === 0 ? (
            <p style={{ color: "var(--color-text-muted)" }}>
              No projects yet. <Link href="/projects/new">Create your first project</Link>.
            </p>
          ) : (
            <ul className={styles.cards}>
              {recent.map((p) => (
                <li key={p.id}>
                  <Link href={`/projects/${p.id}`} className={styles.card}>
                    <div className={styles.coverEmpty} aria-hidden="true" style={{ background: coverGradient(p.id) }}>
                      {initials(p.title)}
                    </div>
                    <div className={styles.cardBody}>
                      <span className={styles.cardTitle}>{p.title}</span>
                      <span className={styles.meta}>{projectStatusLabel(p.status)}</span>
                    </div>
                  </Link>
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
