import { Suspense } from "react";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Icon } from "@/components/icons/icons";
import { requireActiveOrganization } from "@/lib/backend/session";
import { roleHas } from "@/server/permissions/defaults";
import { listProjects } from "@/lib/backend/projects";
import { projectStatusLabel, projectTypeLabel } from "@/modules/projects/types";
import { cn } from "@/lib/utils/cn";
import { coverGradient, initials } from "@/lib/utils/cover";
import styles from "@/modules/projects/ui/projects.module.css";

export const metadata = { title: "Projects · StudioFrame" };

async function List({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const archived = show === "archived";
  const { org } = await requireActiveOrganization();
  const canCreate = roleHas(org.role, "project:create");
  const items = await listProjects(archived ? "archived" : "active");

  return (
    <>
      <PageHeader
        title="Projects"
        description={`${org.name}`}
        action={
          canCreate && (
            <Link href="/projects/new" style={{ padding: "var(--space-2) var(--space-4)", background: "var(--color-accent)", color: "var(--color-text-on-accent)", borderRadius: "var(--radius-md)", fontWeight: 600, display: "inline-block" }}>
              New project
            </Link>
          )
        }
      />
      <nav aria-label="Project filter" className={styles.tabs}>
        <Link href="/projects" className={cn(styles.tab, !archived && styles.tabActive)} aria-current={!archived ? "page" : undefined}>
          Active
        </Link>
        <Link href="/projects?show=archived" className={cn(styles.tab, archived && styles.tabActive)} aria-current={archived ? "page" : undefined}>
          Archived
        </Link>
      </nav>
      {items.length === 0 ? (
        <EmptyState
          icon={<Icon name="reel" size={24} />}
          title={archived ? "No archived projects" : "No projects yet"}
          description={archived ? "Archived projects stay here until you restore them." : canCreate ? "Create your first project to start writing and planning." : "Ask an owner or producer to add you to a project."}
          action={!archived && canCreate ? <Link href="/projects/new">Create a project</Link> : undefined}
        />
      ) : (
        <ul className={styles.cards}>
          {items.map((p) => (
            <li key={p.id}>
              <Link href={`/projects/${p.id}`} className={styles.card}>
                {p.coverAssetId ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className={styles.cover} src={`/api/media/${p.coverAssetId}/download`} alt="" loading="lazy" />
                ) : (
                  <div className={styles.coverEmpty} aria-hidden="true" style={{ background: coverGradient(p.id) }}>
                    {initials(p.title)}
                  </div>
                )}
                <div className={styles.cardBody}>
                  <span className={styles.cardTitle}>{p.title}</span>
                  <span className={styles.meta}>
                    <span>{projectTypeLabel(p.type)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{projectStatusLabel(p.status)}</span>
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function ProjectsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  return (
    <Suspense>
      <List searchParams={searchParams} />
    </Suspense>
  );
}
