import { Suspense } from "react";
import Link from "next/link";
import { Icon } from "@/components/icons/icons";
import { requireActiveOrganization } from "@/lib/backend/session";
import { roleHas } from "@/server/permissions/defaults";
import { listProjects } from "@/lib/backend/projects";
import { projectStatusLabel, projectTypeLabel } from "@/modules/projects/types";
import { cn } from "@/lib/utils/cn";
import { coverGradient, initials } from "@/lib/utils/cover";
import styles from "@/modules/projects/ui/projects.module.css";
import page from "@/modules/projects/ui/projects-page.module.css";

export const metadata = { title: "Projects · StudioFrame" };

function Plus() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

async function List({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const archived = show === "archived";
  const { org } = await requireActiveOrganization();
  const canCreate = roleHas(org.role, "project:create");
  const [active, archivedItems] = await Promise.all([listProjects("active"), listProjects("archived")]);
  const items = archived ? archivedItems : active;

  return (
    <div className={page.layout}>
      <nav aria-label="Project filter" className={page.panel}>
        <p className={page.panelTitle}>Projects</p>
        <ul>
          <li>
            <Link href="/projects" className={cn(page.filter, !archived && page.filterActive)} aria-current={!archived ? "page" : undefined}>
              <Icon name="reel" size={20} />
              All Projects
              <span className={page.count}>{active.length}</span>
            </Link>
          </li>
          <li>
            <Link href="/projects?show=archived" className={cn(page.filter, archived && page.filterActive)} aria-current={archived ? "page" : undefined}>
              <Icon name="documents" size={20} />
              Archived
              <span className={page.count}>{archivedItems.length}</span>
            </Link>
          </li>
        </ul>
      </nav>

      <section className={page.content} aria-labelledby="projects-heading">
        <div className={page.bar}>
          <div>
            <h1 id="projects-heading">{archived ? "Archived" : "All Projects"}</h1>
            <p>{org.name}</p>
          </div>
          {canCreate && items.length > 0 && (
            <Link href="/projects/new" className={page.newButton}>
              <Plus />
              New Project
            </Link>
          )}
        </div>
        <div className={page.body}>
          {items.length === 0 ? (
            <div className={page.empty}>
              <div className={page.emptyArt}>
                <Icon name="reel" size={24} style={{ width: 56, height: 56 }} />
              </div>
              <h2>{archived ? "Nothing archived" : "Your workspace starts here"}</h2>
              <p>
                {archived
                  ? "Projects you archive are kept here until you restore them."
                  : canCreate
                    ? "Create a project to write your script, plan every shot and run the shoot with your team."
                    : "Ask an owner or producer to add you to a project."}
              </p>
              {!archived && canCreate && (
                <Link href="/projects/new" className={cn(page.newButton, page.newLarge)}>
                  <Plus />
                  Create Project
                </Link>
              )}
            </div>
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
        </div>
      </section>
    </div>
  );
}

export default function ProjectsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  return (
    <Suspense>
      <List searchParams={searchParams} />
    </Suspense>
  );
}
